import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice } from '../drive/noise'
import { BANK, HALF, landNet, MEETS, NET, roads, SEA, TOWN, TRACK } from './land'
import { PATH, shoreLine } from './lake'

/** The colour of the meadows, the same for the ground and for the grass that stands on it. */
export const MEADOW = 'mix(vec3(0.22, 0.55, 0.16), vec3(0.58, 0.82, 0.28), smoothstep(0.25, 0.85, fb(vP * 0.021) * 0.7 + 0.3 * fb(vP * 0.13)))'
const REACH = 27

/** Where grass may stand, drawn as a picture of the land: white is open ground. */
function map() {
  const wide = (NET.nx - 1) * NET.step, long = (NET.nz - 1) * NET.step, c = Object.assign(document.createElement('canvas'), { width: wide, height: long }), g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'; g.fillRect(0, 0, wide, long)
  g.translate(-NET.x0, -NET.z0)
  g.fillStyle = g.strokeStyle = '#000'; g.lineJoin = 'round'
  for (const { marks } of roads) for (const [extra, pick] of [[0, () => 0], [9, (m: (typeof marks)[0]) => (m.l - m.r) / 2]] as [number, (m: (typeof marks)[0]) => number][]) {
    g.lineWidth = HALF * 2 + 2.6 + extra; g.beginPath()
    let on = false
    for (const m of marks) { const o = pick(m); if (extra && Math.abs(o) < 0.5) { on = false; continue } const x = m.x + m.dz * o, z = m.z - m.dx * o; if (on) g.lineTo(x, z); else g.moveTo(x, z); on = true }
    g.stroke()
  }
  for (const m of MEETS) { g.beginPath(); g.arc(m.x, m.z, m.r + 0.8, 0, 7); g.fill() }
  g.fillRect(TOWN.x0 - 1, TOWN.z0 - 1, TOWN.x1 - TOWN.x0 + 2, TOWN.z1 - TOWN.z0 + 2); g.fillRect(TRACK.x0 - 6, TRACK.z0 - 6, TRACK.x1 - TRACK.x0 + 12, TRACK.z1 - TRACK.z0 + 12); g.fillRect(TOWN.x1, TRACK.gate - TRACK.half - 2.5, TRACK.x0 - TOWN.x1, TRACK.half * 2 + 5)
  g.beginPath(); g.moveTo(-100, TOWN.z0); g.lineTo(-96, TOWN.z0 - 24); g.lineTo(-84, TOWN.z0 - 24); g.lineTo(-80, TOWN.z0); g.fill()
  const loop = (d: number) => { g.beginPath(); for (const [x, z] of shoreLine(d)) g.lineTo(x, z); g.closePath() }
  loop(1.2); g.fill()
  loop((PATH[0] + PATH[1]) / 2); g.lineWidth = PATH[1] - PATH[0] + 0.6; g.stroke()
  const from = g.getImageData(0, 0, wide, long).data, to = new Uint8Array(wide * long)
  for (let i = 0; i < to.length; i++) to[i] = from[i * 4]
  const t = new THREE.DataTexture(to, wide, long, THREE.RedFormat)
  t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return { t, wide, long }
}

/** Tufts of grass around the camera. They stay where they are in the world, and only the nearest are ever drawn. */
export function buildTurf(most: number, placed: (m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void) => void) {
  const r = dice(8), blade = () => {
    const g = new THREE.PlaneGeometry(0.03 + r() * 0.02, 1, 1, 2), p = g.getAttribute('position'), n = g.getAttribute('normal'), high = 0.12 + r() * 0.17, lean = 0.05 + r() * 0.16, turn = r() * 6.28, c = Math.cos(turn), s = Math.sin(turn), ox = (r() - 0.5) * 0.34, oz = (r() - 0.5) * 0.34
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, w = p.getX(i) * (1 - t * 0.9), b = lean * t * t; p.setXYZ(i, ox + c * w - s * b, t * high, oz + s * w + c * b); n.setXYZ(i, -s * 0.25, 1, c * 0.25) }
    return g
  }
  const tuft = mergeGeometries(Array.from({ length: 11 }, blade))!, m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), where = map()
  tuft.computeBoundingSphere()
  const heights = new THREE.DataTexture(landNet(), NET.nx, NET.nz, THREE.RedFormat, THREE.FloatType)
  heights.minFilter = heights.magFilter = THREE.NearestFilter; heights.needsUpdate = true
  const near = { uMid: { value: new THREE.Vector2() }, tHigh: { value: heights }, tOpen: { value: where.t } }
  const vert = `
    vec2 cell = aAt.xy * ${(REACH * 2).toFixed(1)}, root = cell + floor((uMid - cell) / ${(REACH * 2).toFixed(1)} + 0.5) * ${(REACH * 2).toFixed(1)};
    vec2 g = (root - vec2(${NET.x0}.0, ${NET.z0}.0)) / ${NET.step}.0, f = fract(g); ivec2 i = ivec2(floor(g));
    float a = texelFetch(tHigh, i, 0).r, b = texelFetch(tHigh, i + ivec2(1, 0), 0).r, c = texelFetch(tHigh, i + ivec2(0, 1), 0).r, d = texelFetch(tHigh, i + 1, 0).r;
    float y = f.x + f.y < 1.0 ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y);
    vec3 up = normalize(vec3(a - b + c - d, ${NET.step * 2}.0, a - c + b - d));
    float open = texture2D(tOpen, g * ${NET.step}.0 / vec2(${where.wide}.0, ${where.long}.0)).r, far = distance(root, uMid);
    float size = smoothstep(0.72, 0.95, open) * smoothstep(${REACH}.0, ${(REACH * 0.45).toFixed(1)}, far) * smoothstep(0.80, 0.90, up.y) * step(${(SEA + 3).toFixed(1)}, y) * (1.0 - smoothstep(110.0, 170.0, y)) * (0.65 + 0.7 * aAt.z);
    float cs = cos(aAt.w * 6.28), sn = sin(aAt.w * 6.28);
    y = max(y, open > 0.5 && y > ${(BANK - 0.05).toFixed(2)} && y < ${BANK.toFixed(2)} ? ${BANK.toFixed(2)} : -99.0);`
  placed(m, 'turf', (s) => {
    Object.assign(s.uniforms, near)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAt; uniform vec2 uMid; uniform highp sampler2D tHigh; uniform sampler2D tOpen; uniform float uTime; varying float vUp;')
      .replace('#include <beginnormal_vertex>', `${vert}\nvec3 objectNormal = normalize(up + vec3(normal.x * cs - normal.z * sn, 0.0, normal.x * sn + normal.z * cs));`)
      .replace('#include <begin_vertex>', `vUp = position.y * 3.0;
        vec3 transformed = vec3(position.x * cs - position.z * sn, position.y, position.x * sn + position.z * cs) * size;
        transformed.x += position.y * position.y * size * (0.5 * sin(uTime * 1.6 + root.x * 0.35 + root.y * 0.2) + 0.25 * sin(uTime * 4.1 + root.x * 1.7));
        transformed += vec3(root.x, y - 0.02, root.y); if (size < 0.05) transformed = vec3(root.x, -60.0, root.y);
        vP = root;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;')
      .replace('#include <map_fragment>', `diffuseColor.rgb = ${MEADOW} * mix(0.12, 0.46, clamp(vUp, 0.0, 1.0)) * mix(0.8, 1.2, fb(vP * 3.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.79, 0.85), uSnow * smoothstep(0.2, 0.9, vUp));`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.15; material.specularF90 = 0.1;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  })
  const g = new THREE.InstancedBufferGeometry()
  g.index = tuft.index
  for (const k of ['position', 'normal', 'uv'] as const) g.setAttribute(k, tuft.getAttribute(k))
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(most * 4).map(() => r()), 4))
  const o = new THREE.Mesh(g, m)
  g.instanceCount = 0
  o.frustumCulled = false; o.receiveShadow = true; o.name = 'turf'
  return {
    mesh: o,
    /** How much of the grass is drawn, from 0 to 1. */
    much(k: number) { g.instanceCount = Math.round(most * k); o.visible = k > 0 },
    update(cam: THREE.Vector3) { near.uMid.value.set(cam.x, cam.z) },
  }
}
