import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice } from '../drive/noise'
import { mood } from './kit'
import { BANK, bed, LAKE, shore } from './land'
import { MEADOW } from './turf'
import type { P, Post } from './plan'

/** The path round the lake, in metres from the shore. */
export const PATH = [9.5, 13]
const L = LAKE, cache = new Map<number, P[]>()
/** The closed line that keeps the same distance from the shore, without the island. It runs like the kerbs do. */
export function shoreLine(d: number, n = 260): P[] {
  const key = d * 1000 + n, had = cache.get(key)
  if (had) return had
  const out = Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    let lo = 0, hi = 330
    // measured from well outside, so the island does not disturb it
    for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; if (edge(L.x + c * m, L.z + s * m) < d) lo = m; else hi = m }
    return [L.x + c * lo, L.z + s * lo]
  })
  cache.set(key, out)
  return out
}
const edge = (x: number, z: number) => { const i = Math.hypot(x - L.island.x, z - L.island.z) - L.island.r; return i < 26 ? -30 : shore(x, z) }

const RIPPLE = /* glsl */ `
  float wh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.0); }
  vec2 slopeAt(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); float a = wh(i), b = wh(i + vec2(1, 0)), c = wh(i + vec2(0, 1)), d = wh(i + 1.0), k = a - b - c + d; return du * vec2(b - a + k * u.y, c - a + k * u.x); }`

/** The lake with its shore, the path round it, benches, a jetty and boats. */
export function buildLake(tex: { grass_d: THREE.Texture; grass_n: THREE.Texture; rock_d: THREE.Texture; rock_n: THREE.Texture; concrete_d: THREE.Texture; concrete_n: THREE.Texture }, placed: (m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void) => void, lay: (shapes: THREE.Shape[], y: number, m: THREE.Material) => THREE.Mesh, onLawn: (x: number, z: number) => boolean, posts: Post[], light: boolean) {
  const group = new THREE.Group(), r = dice(77), shape = (pts: P[], holes: P[][] = []) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))); s.holes = holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, z)))); return s }

  // ---- the ground under the water and the bank
  const soil = new THREE.MeshStandardMaterial({ map: tex.grass_d, normalMap: tex.grass_n, roughness: 1 })
  placed(soil, 'bank', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = position.y;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <map_fragment>', `#include <map_fragment>
      float gn = fb(vP * 9.0) * 0.6 + fb(vP * 41.0) * 0.4, line = vDeep + (fb(vP * 0.8) - 0.5) * 0.16;
      vec3 turf = diffuseColor.rgb * ${MEADOW};
      vec3 stones = mix(vec3(0.20, 0.17, 0.13), vec3(0.44, 0.40, 0.33), n2(vP * 11.0) * 0.6 + 0.4 * n2(vP * 27.0));
      diffuseColor.rgb = mix(stones, turf, smoothstep(-0.10, 0.03, line)) * mix(0.5, 1.0, smoothstep(${L.level.toFixed(2)}, ${(L.level + 0.14).toFixed(2)}, line));`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.35, 1.0, smoothstep(${L.level.toFixed(2)}, ${(L.level + 0.2).toFixed(2)}, vDeep));`)
  })
  /** Rings of points around a middle, from the outside in. */
  const bowl = (rings: P[][], high: (x: number, z: number) => number, m: THREE.Material) => {
    const pos: number[] = [], uv: number[] = [], ix: number[] = [], n = rings[0].length
    rings.forEach((ring, j) => ring.forEach(([x, z], i) => { pos.push(x, high(x, z), z); uv.push(x / 2.2, z / 2.2); if (j) { const a = (j - 1) * n + i, b = (j - 1) * n + ((i + 1) % n), c = j * n + i, d = j * n + ((i + 1) % n); ix.push(a, c, b, b, c, d) } }))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals()
    const o = new THREE.Mesh(g, m)
    o.receiveShadow = true
    group.add(o)
    return o
  }
  const dip = [18, 15.5, 13, 10, 7, 6, 5, 4, 3, 2, 1, 0, -1.5, -3.5, -6, -10, -15, -18], island = (k: number): P[] => Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, d = (L.island.r + k) * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5)); return [L.island.x + Math.cos(a) * d, L.island.z + Math.sin(a) * d] })
  const wide = dip.map((d) => shoreLine(d)), centre = wide.at(-1)!
  bowl([...wide, ...[0.6, 0.25, 0.01].map((k) => centre.map(([x, z]): P => [L.x + (x - L.x) * k, L.z + (z - L.z) * k]))], (x, z) => bed(edge(x, z)), soil)
  bowl([12, 7, 4, 2, 0, -2, -4, -6, -7.95].map(island), islandY, soil)

  // ---- the water
  const water = new THREE.ShaderMaterial({
    transparent: true, premultipliedAlpha: true,
    uniforms: { ...mood, tSky: { value: null }, tMirror: { value: null }, uMirror: { value: new THREE.Matrix4() }, uUse: { value: 0 }, uGain: { value: 1 }, uTurn: { value: 0 }, uFlat: { value: 0 }, uFog: { value: new THREE.Color() }, uThick: { value: 0.002 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColour: { value: new THREE.Color() } },
    vertexShader: 'attribute float aDeep; varying vec3 vW; varying float vDeep; void main() { vW = position; vDeep = aDeep; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${RIPPLE}
      varying vec3 vW; varying float vDeep; uniform sampler2D tSky, tMirror; uniform mat4 uMirror; uniform vec3 uFog, uSun, uSunColour; uniform float uTime, uWet, uSnow, uUse, uGain, uTurn, uFlat, uThick, uNight;
      vec3 skyAt(vec3 d) { if (uFlat > 0.5) return uFog; float a = atan(d.z, d.x) - uTurn; return texture2D(tSky, vec2(a / 6.28318 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5)).rgb * uGain; }
      void main() {
        vec3 to = cameraPosition - vW; float far = length(to); vec3 v = to / far;
        vec2 p = vW.xz, w = vec2(uTime * 0.32, uTime * 0.21), s = vec2(0.0);
        float calm = 0.55 + 0.45 * smoothstep(0.0, 1.2, vDeep), size = 0.55, tall = 0.085;
        for (int i = 0; i < 5; i++) { s += slopeAt(p * size + w * (1.0 + float(i) * 0.45)) * tall * smoothstep(420.0, 20.0, far * size); size *= 2.07; tall *= 0.62; p = mat2(0.8, -0.6, 0.6, 0.8) * p; }
        s *= calm * (1.0 + 0.6 * uWet) * (1.0 - 0.5 * uSnow);
        // rings where the rain falls
        if (uWet > 0.4) { vec2 q = vW.xz * 1.6, c = floor(q); float t = fract(uTime * 0.9 + wh(c)), d = length(fract(q) - 0.5 - (vec2(wh(c + 5.0), wh(c + 9.0)) - 0.5) * 0.4); s += normalize(fract(q) - 0.5 + 0.001) * sin((d - t * 0.5) * 50.0) * exp(-30.0 * abs(d - t * 0.5)) * (1.0 - t) * 0.35 * smoothstep(60.0, 10.0, far); }
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
        float look = max(dot(n, v), 0.0), mirror = 0.02 + 0.98 * pow(1.0 - look, 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.01;
        vec3 back = skyAt(normalize(r));
        if (uUse > 0.5) { vec4 m = uMirror * vec4(vW, 1.0); vec2 at = m.xy / m.w + s * vec2(0.55, 0.9) * min(1.0, 9.0 / far + 0.12); back = texture2D(tMirror, clamp(at, 0.001, 0.999)).rgb; }
        // light goes in, is scattered below the surface and comes back green, most where it shines through a wave
        float lit = max(uSun.y, 0.0), through = pow(max(dot(-v, normalize(uSun + n * 0.35)), 0.0), 3.0), slope = clamp(length(s) * 5.0, 0.0, 1.0);
        vec3 sky = skyAt(vec3(0.05, 0.95, 0.05)), glow = vec3(0.030, 0.105, 0.085) * (uSunColour * lit * 0.32 + sky * 0.9) + vec3(0.06, 0.21, 0.13) * uSunColour * (through * 0.5 + slope * 0.14 * lit);
        vec3 h = normalize(uSun + v); float spark = pow(max(dot(n, h), 0.0), 900.0) * 14.0 + pow(max(dot(n, h), 0.0), 90.0) * 0.12;
        float depth = max(vDeep, 0.0) / max(0.25, look), thick = 1.0 - exp(-depth * 1.25);
        vec3 c = glow * thick * (1.0 - mirror) + back * mirror * 0.86 + uSunColour * spark * (1.0 - uWet);
        float a = max(max(thick, mirror), clamp(spark, 0.0, 1.0)) * smoothstep(0.0, 0.05, vDeep);
        // a thin line of foam and wet stones at the edge
        float foam = smoothstep(0.09, 0.02, vDeep + 0.03 * sin(uTime * 0.9 + vW.x * 0.7 + vW.z * 0.5)) * smoothstep(0.0, 0.02, vDeep) * 0.22; c += foam * (sky + uSunColour * lit * 0.2); a = max(a, foam);
        // thin ice along the shore in winter
        float ice = uSnow * smoothstep(1.7, 0.5, vDeep + wh(floor(vW.xz * 0.7)) * 0.25); c = mix(c, (sky * 1.1 + uSunColour * lit * 0.25) * vec3(0.62, 0.70, 0.76), ice * 0.75); a = max(a, ice);
        float fog = 1.0 - exp(-uThick * uThick * far * far);
        gl_FragColor = vec4(mix(c, uFog, fog), mix(a, 1.0, fog));
      }`,
  })
  const rim = rings2(light ? 5 : 9), wg = new THREE.BufferGeometry()
  wg.setAttribute('position', new THREE.Float32BufferAttribute(rim.pos, 3)); wg.setAttribute('aDeep', new THREE.Float32BufferAttribute(rim.deep, 1)); wg.setIndex(rim.ix); wg.computeBoundingSphere()
  const surface = new THREE.Mesh(wg, water)
  surface.renderOrder = 5; surface.name = 'lake'; surface.userData.treatAsOpaque = true
  let turn = 0
  group.add(surface)

  // ---- a path of fine gravel
  const gravel = new THREE.MeshStandardMaterial({ map: tex.concrete_d, normalMap: tex.concrete_n, color: '#b7a383', roughness: 0.95 })
  placed(gravel, 'gravel', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(0.40, 0.32, 0.22), diffuseColor.rgb, 0.35) * mix(0.7, 1.25, n2(vP * 23.0) * 0.5 + n2(vP * 61.0) * 0.5) * mix(0.85, 1.1, fb(vP * 0.3)) * (1.0 - 0.35 * uWet);') })
  // four ways from the green strip by the avenue
  const spokes = [-0.75, -0.12, 0.45, 0.85].map((a): P[] => {
    const c = Math.cos(a), s = Math.sin(a), w = 1.4
    let from = 40, to
    while (shore(L.x + c * from, L.z + s * from) < PATH[1] - 0.6) from += 0.5
    to = from
    while (to < 400 && onLawn(L.x + c * to, L.z + s * to)) to += 0.5
    return [[L.x + c * from - s * w, L.z + s * from + c * w], [L.x + c * from + s * w, L.z + s * from - c * w], [L.x + c * (to + 0.6) + s * w, L.z + s * (to + 0.6) - c * w], [L.x + c * (to + 0.6) - s * w, L.z + s * (to + 0.6) + c * w]]
  })
  const way = [shape(shoreLine(PATH[1]), [shoreLine(PATH[0])]), ...spokes.map((p) => shape(p))]
  lay(way, BANK + 0.03, gravel)

  // ---- things of wood and stone
  const wood = new THREE.MeshStandardMaterial({ color: '#6d5139', roughness: 0.85 }), iron = new THREE.MeshStandardMaterial({ color: '#1f2322', roughness: 0.55, metalness: 0.4 })
  placed(wood, 'wood', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(0.62, 1.25, fb(vec2(vP.x * 2.3 + vP.y * 1.9, vP.y * 2.1 - vP.x * 1.7) * vec2(9.0, 1.2))) * (1.0 - 0.4 * uWet);') })
  const many = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], cast = true) => { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((a, i) => o.setMatrixAt(i, a)); o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); return o }
  const up = new THREE.Vector3(0, 1, 0), at = (x: number, y: number, z: number, yaw: number, size = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), new THREE.Vector3(size, size, size))
  // the jetty on the north-east side
  const ang = -0.62, cx = Math.cos(ang), cz = Math.sin(ang)
  let from = 60
  while (edge(L.x + cx * from, L.z + cz * from) < 6.5) from += 0.5
  const yaw = Math.atan2(-cx, -cz), planks: THREE.Matrix4[] = [], piles: THREE.Matrix4[] = [], long = 24
  for (let i = 0; i < long / 0.2; i++) { const d = from - i * 0.2; planks.push(at(L.x + cx * d, 0.24 + (r() - 0.5) * 0.008, L.z + cz * d, yaw)) }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const d = from - 1 - i * 3.6; piles.push(at(L.x + cx * d - cz * s * 1.15, -1.2, L.z + cz * d + cx * s * 1.15, 0)) }
  many(new THREE.BoxGeometry(2.4, 0.05, 0.185), wood, planks); many(new THREE.CylinderGeometry(0.1, 0.12, 3.4, 8), wood, piles)
  for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, long), wood); o.position.set(L.x + cx * (from - long / 2) - cz * s * 0.95, 0.12, L.z + cz * (from - long / 2) + cx * s * 0.95); o.rotation.y = yaw; o.castShadow = o.receiveShadow = true; group.add(o) }
  posts.push({ x: L.x + cx * (from - 0.5), z: L.z + cz * (from - 0.5), r: 1.3 })
  // rowing boats at the jetty, and two small sailing boats further out
  const hull = (len: number, wide_: number, deep: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 22, 10), p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) + 0.5, a = p.getY(i) * 2, beam = Math.pow(Math.sin(Math.min(1, t * 0.86 + 0.14) * Math.PI), 0.62) * wide_ / 2 * (t > 0.97 ? 0.2 : 1), u = Math.abs(a); p.setXYZ(i, Math.sign(a) * beam * Math.pow(u, 0.7), -deep * (1 - Math.pow(u, 2.6)) + 0.1 * Math.pow(Math.abs(t - 0.45) * 2, 3), (t - 0.5) * len) }
    g.computeVertexNormals()
    return g
  }
  const paint = (c: string, side: THREE.Side = THREE.DoubleSide) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, side }), boats: { o: THREE.Group; x: number; z: number; yaw: number; k: number }[] = []
  const boat = (x: number, z: number, turn: number, colour: string, sail: boolean) => {
    const o = new THREE.Group(), len = sail ? 6.2 : 3.6, w = sail ? 2 : 1.35, body = new THREE.Mesh(hull(len, w, sail ? 0.75 : 0.5), paint(colour))
    body.position.y = 0.38; o.add(body)
    if (sail) {
      const deck = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(w * 0.46, 1, len * 0.45), wood); deck.position.y = 0.3
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 7.4, 8).translate(0, 3.9, 0.5), new THREE.MeshStandardMaterial({ color: '#d8d9d6', metalness: 0.5, roughness: 0.35 })), boom = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3, 8).rotateX(Math.PI / 2).translate(0, 1.15, -1), mast.material), roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 2.5, 4, 10).rotateX(Math.PI / 2).translate(0, 1.3, -1), paint('#e9e6dc')), cabin = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.1, 4, 12).rotateX(Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.42, 0.9), paint('#efece4'))
      o.add(deck, mast, boom, roll, cabin)
    } else for (const z0 of [-0.75, 0.35]) { const seat = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.26), wood); seat.position.set(0, 0.24, z0); o.add(seat) }
    o.traverse((m) => { m.castShadow = m.receiveShadow = true })
    group.add(o); boats.push({ o, x, z, yaw: turn, k: r() * 6 })
  }
  for (const [i, c] of ['#8c2f22', '#e4e0d4', '#23465a'].entries()) { const d = from - 9 - i * 4.6, s = i % 2 ? 1 : -1; boat(L.x + cx * d - cz * s * 2.15, L.z + cz * d + cx * s * 2.15, yaw + (r() - 0.5) * 0.12, c, false) }
  boat(L.x + 42, L.z + 64, 0.7, '#f1eee6', true); boat(L.x - 44, L.z + 32, 2.4, '#1e3c50', true); boat(L.x + 30, L.z - 92, 4.1, '#e9e4d6', true)

  // benches that look over the water, stones and reeds at the edge
  const slat = (y: number, z: number, tilt: number) => new THREE.BoxGeometry(1.7, 0.035, 0.09).rotateX(tilt).translate(0, y, z), side = (x: number) => mergeGeometries([new THREE.BoxGeometry(0.05, 0.44, 0.06).translate(x, 0.22, 0.2), new THREE.BoxGeometry(0.05, 0.86, 0.06).rotateX(-0.12).translate(x, 0.43, -0.22), new THREE.BoxGeometry(0.05, 0.05, 0.5).translate(x, 0.42, 0)])!
  const bench = { slats: mergeGeometries([slat(0.45, 0.19, 0), slat(0.45, 0.07, 0), slat(0.45, -0.05, 0), slat(0.45, -0.17, 0), slat(0.62, -0.255, 1.45), slat(0.74, -0.27, 1.45), slat(0.86, -0.285, 1.45)])!, legs: mergeGeometries([side(-0.68), side(0.68)])! }
  const seats: THREE.Matrix4[] = [], lampSpots: { x: number; z: number }[] = [], ring = shoreLine(8.4, 720), outer = shoreLine(14.2, 720)
  const along = (line: P[], every: number, f: (x: number, z: number, a: number, i: number) => void, first = 0) => { let run = first; line.forEach((p, i) => { const q = line[(i + 1) % line.length]; run += Math.hypot(q[0] - p[0], q[1] - p[1]); if (run >= every) { run = 0; f(p[0], p[1], Math.atan2(L.x - p[0], L.z - p[1]), i) } }) }
  const clear = (x: number, z: number) => Math.hypot(x - L.x - cx * from, z - L.z - cz * from) > 5
  along(ring, 21, (x, z, a) => { if (!clear(x, z)) return; seats.push(at(x, BANK, z, a)); posts.push({ x, z, r: 0.55 }) })
  along(outer, 26, (x, z) => { lampSpots.push({ x, z }) }, 13)
  const rock = new THREE.IcosahedronGeometry(0.5, 2), rp = rock.getAttribute('position')
  for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = 0.8 + 0.28 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6 - y * 4) + 0.1 * Math.sin(x * 17 + z * 13); rp.setXYZ(i, x * k, y * k * 0.62, z * k) }
  rock.computeVertexNormals()
  const stones: THREE.Matrix4[] = [], reeds: THREE.Matrix4[] = [], N = 2600, line = shoreLine(1.1, N)
  for (let i = 0; i < N; i++) {
    const [x, z] = line[i], patchy = Math.sin(i * 0.021) + Math.sin(i * 0.0083 + 2), q = (k: number) => (r() - 0.5) * k
    if (!clear(x, z) && Math.hypot(x - L.x - cx * from, z - L.z - cz * from) < 9) continue
    if (r() < (patchy > 0.4 ? 0.3 : 0.05)) { const k = 0.4 + r() * r() * 1.8, sx = x + q(1.6), sz = z + q(1.6); stones.push(at(sx, bed(edge(sx, sz)) + 0.02, sz, r() * 6, k)); }
    if (patchy < -0.35 && r() < 0.75) for (let j = 0; j < 2; j++) { const [ax, az] = [x + q(2.6), z + q(2.6)]; reeds.push(at(ax, bed(edge(ax, az)) - 0.05, az, r() * 6, 0.7 + r() * 0.7)) }
  }
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = L.island.r + r() * 1.5 - 0.5, x = L.island.x + Math.cos(a) * d, z = L.island.z + Math.sin(a) * d; stones.push(at(x, islandY(x, z), z, r() * 6, 0.5 + r() * 1.3)) }
  const rockM = new THREE.MeshStandardMaterial({ map: tex.rock_d, normalMap: tex.rock_n, color: '#b9b4ab', roughness: 0.92 })
  many(rock, rockM, stones); many(bench.slats, wood, seats); many(bench.legs, iron, seats)
  const blade = (x: number, z: number, turn: number, high: number, lean: number) => { const g = new THREE.PlaneGeometry(0.035, high, 1, 4), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const t = p.getY(i) / high + 0.5; p.setXYZ(i, p.getX(i) * (1 - t * 0.85), t * high, lean * t * t) } return g.rotateY(turn).translate(x, 0, z) }
  const tuft = mergeGeometries(Array.from({ length: 15 }, () => blade((r() - 0.5) * 0.7, (r() - 0.5) * 0.7, r() * 6.28, 1 + r() * 0.75, 0.15 + r() * 0.4)))!, reedM = new THREE.MeshStandardMaterial({ color: '#66773a', roughness: 0.8, side: THREE.DoubleSide })
  tuft.computeVertexNormals()
  placed(reedM, 'reed', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y; { vec2 g = instanceMatrix[3].xz; transformed.x += position.y * position.y * 0.05 * sin(uTime * 1.3 + g.x * 0.4 + g.y * 0.3); }')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <map_fragment>', 'diffuseColor.rgb = mix(vec3(0.09, 0.13, 0.03), mix(vec3(0.34, 0.33, 0.10), vec3(0.75, 0.78, 0.84), uSnow * 0.6), smoothstep(0.1, 1.5, vHigh));')
  })
  many(tuft, reedM, reeds, !light)

  // ---- the picture in the water
  const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 }), eye = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), look = new THREE.Vector3(), upv = new THREE.Vector3(), seen = new THREE.Frustum(), mix = new THREE.Matrix4()
  water.uniforms.tMirror.value = target.texture
  let quality = light ? 0 : 0.5
  return {
    group, surface, lampSpots, spokes,
    /** How fine the reflection is, compared to the screen. 0 only shows the sky. */
    fine(k: number) { quality = k; if (!k) water.uniforms.uUse.value = 0 },
    relight(sky: THREE.Texture, turn: number, gain: number, flat_: boolean, fog: THREE.Color, thick: number, sun: THREE.Vector3, colour: THREE.Color, power: number) {
      const u = water.uniforms
      sky.wrapS = THREE.RepeatWrapping
      u.tSky.value = sky; u.uTurn.value = turn; u.uGain.value = gain; u.uFlat.value = flat_ ? 1 : 0; u.uFog.value.copy(fog); u.uThick.value = thick; u.uSun.value.copy(sun); u.uSunColour.value.copy(colour).multiplyScalar(power)
    },
    update(t: number) { for (const b of boats) { b.o.position.set(b.x + Math.sin(t * 0.3 + b.k) * 0.12, L.level - 0.12 + Math.sin(t * 0.9 + b.k) * 0.025, b.z + Math.cos(t * 0.26 + b.k) * 0.12); b.o.rotation.set(Math.sin(t * 0.8 + b.k) * 0.018, b.yaw + Math.sin(t * 0.17 + b.k) * 0.05, Math.sin(t * 1.1 + b.k * 2) * 0.03) } },
    /** Draws the world upside down for the water, when the lake can be seen. */
    reflect(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
      const on = quality > 0 && Math.hypot(cam.position.x - L.x, cam.position.z - L.z) < 520 && cam.position.y > L.level + 0.05 && seen.setFromProjectionMatrix(mix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsObject(surface)
      water.uniforms.uUse.value = on ? 1 : 0
      // a new picture every second frame is enough: the water knows from where the last one was drawn
      if (!on) { turn = 0; return }
      if (turn++ % 2) return
      gl.getDrawingBufferSize(size)
      const w = Math.round(size.x * quality), h = Math.round(size.y * quality)
      if (target.width !== w || target.height !== h) target.setSize(w, h)
      // the camera below the water, looking up at the same things
      eye.position.set(cam.position.x, 2 * L.level - cam.position.y, cam.position.z)
      cam.getWorldDirection(look); upv.set(0, 1, 0).applyQuaternion(cam.quaternion)
      look.y = -look.y; upv.y = -upv.y
      eye.up.copy(upv).negate()
      eye.lookAt(look.add(eye.position))
      eye.projectionMatrix.copy(cam.projectionMatrix)
      eye.updateMatrixWorld()
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      water.uniforms.uMirror.value.multiplyMatrices(bias, eye.projectionMatrix).multiply(eye.matrixWorldInverse)
      // nothing below the surface may show
      plane.set(up, -(L.level - 0.02)).applyMatrix4(eye.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const m = eye.projectionMatrix.elements
      q4.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14])
      clip.multiplyScalar(2 / clip.dot(q4))
      m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1; m[14] = clip.w
      const auto = gl.shadowMap.autoUpdate, was = gl.getRenderTarget(), shown = hide.map((o) => o.visible)
      const tone = gl.toneMapping
      gl.toneMapping = THREE.NoToneMapping
      gl.shadowMap.autoUpdate = false
      surface.visible = false
      hide.forEach((o) => { o.visible = false })
      gl.setRenderTarget(target)
      gl.clear()
      gl.render(scene, eye)
      gl.setRenderTarget(was)
      hide.forEach((o, i) => { o.visible = shown[i] })
      surface.visible = true
      gl.shadowMap.autoUpdate = auto
      gl.toneMapping = tone
    },
  }
  /** The height of the island, which has an uneven outline. */
  function islandY(x: number, z: number) { const a = Math.atan2(z - L.island.z, x - L.island.x), d = Math.hypot(x - L.island.x, z - L.island.z) / (1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5)) - L.island.r; return bed(7 - Math.max(0, d + 6)) }
  /** The surface as rings, each point knowing how deep the water is below it. */
  function rings2(inner: number) {
    const pos: number[] = [], deep: number[] = [], ix: number[] = [], steps = [3, 2, 1.4, 0.9, 0.4, -0.2, -1, -2, -3.5, -5.5, -8, -11, -15, -18], lines = [...steps.map((d) => shoreLine(d)), ...Array.from({ length: inner }, (_, i) => centre.map(([x, z]): P => { const k = 1 - (i + 1) / inner + 0.002; return [L.x + (x - L.x) * k, L.z + (z - L.z) * k] }))], n = lines[0].length
    lines.forEach((l, j) => l.forEach(([x, z], i) => { pos.push(x, L.level, z); deep.push(L.level - Math.max(bed(edge(x, z)), islandY(x, z))); if (j) { const a = (j - 1) * n + i, b = (j - 1) * n + ((i + 1) % n), c = j * n + i, d = j * n + ((i + 1) % n); ix.push(a, c, b, b, c, d) } }))
    return { pos, deep, ix }
  }
}
const size = new THREE.Vector2()
export type Lake = ReturnType<typeof buildLake>
