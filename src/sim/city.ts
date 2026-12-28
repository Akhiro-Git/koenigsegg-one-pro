import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice } from '../drive/noise'
import { buildBoards } from './boards'
import { buildHouses } from './facades'
import { buildFir } from './fir'
import { buildHalos, mapLamps } from './glow'
import { mood, openKit, patch, type Part } from './kit'
import { AVENUE, blocks, dive, edges, inTown, KERB, KERBSTONE, LANE, nodes, side, STREET, TUNNEL, WALK, WIDE, type P, type Post } from './plan'
import { buildLand, type LandTex } from './coast'
import { buildLake } from './lake'
import { BANK, LAKE, TOWN } from './land'
import { buildTurf } from './turf'
import { buildSignals } from './signals'

export type Tex = Record<'asphalt_d' | 'asphalt_n' | 'asphalt_r' | 'concrete_d' | 'concrete_n' | 'concrete_r', THREE.Texture> & LandTex
/** Things that stand in many places. Only those near the camera are drawn, the closest ones in full detail. */
/** The green of the leaves. */
const LEAF = new THREE.Color().setRGB(0.68, 0.86, 0.42)
export type Crowd = { spots: { m: THREE.Matrix4; x: number; z: number; y?: number }[]; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; close: number; reach: number }
const up = new THREE.Vector3(0, 1, 0)

/** The outline of the kerb of a block, with round corners, `by` metres inside it. */
export function outline(core: P[], r: number, by = 0): P[] {
  const out: P[] = [], n = core.length, R = Math.max(0.01, r - by)
  core.forEach((p, i) => {
    const a = core[(i + n - 1) % n], b = core[(i + 1) % n], from = Math.atan2(-(p[0] - a[0]), p[1] - a[1])
    let to = Math.atan2(-(b[0] - p[0]), b[1] - p[1])
    while (to < from - Math.PI) to += Math.PI * 2
    if (to < from) { const t = (from + to) / 2, k = R / Math.cos((to - from) / 2); out.push([p[0] + Math.cos(t) * k, p[1] + Math.sin(t) * k]); return } // the street bends the other way
    const steps = Math.max(2, Math.ceil((to - from) / 0.2))
    for (let k = 0; k <= steps; k++) { const t = from + ((to - from) * k) / steps; out.push([p[0] + Math.cos(t) * R, p[1] + Math.sin(t) * R]) }
  })
  return out
}
const NOISE = /* glsl */ `
  float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.0); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return n2(p) * 0.52 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.6 + 3.0) * 0.18; }`
/** Gives a flat material its place in the world, for patches, wear and puddles. */
export const placed = (m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void) => patch(m, key, (s) => {
  Object.assign(s.uniforms, mood)
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.0)).xz;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; uniform float uNight, uWet, uSnow, uTime;${NOISE}`)
  f(s)
})

export function buildCity(gl: THREE.WebGLRenderer, model: THREE.Object3D, tex: Tex, light: boolean) {
  const group = new THREE.Group(), r = dice(41), get = openKit(model), posts: Post[] = [], parked: { x: number; z: number; yaw: number }[] = []
  const wrap = (t: THREE.Texture, n: number, colour = false) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(n, n); t.anisotropy = 16; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t }
  for (const [k, n] of [['asphalt', 1 / 2.6], ['concrete', 1 / 2.4]] as const) { wrap(tex[`${k}_d`], n, true); wrap(tex[`${k}_n`], n); wrap(tex[`${k}_r`], n) }

  // ---- the ground. Shapes are drawn with y along z, then laid down
  const lay = (shapes: THREE.Shape[], y: number | ((x: number) => number), m: THREE.Material) => {
    const g = new THREE.ShapeGeometry(shapes, 8), p = g.getAttribute('position'), n = g.getAttribute('normal'), at = g.getIndex()!
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i); p.setXYZ(i, x, typeof y === 'number' ? y : y(x), z); n.setXYZ(i, 0, 1, 0) }
    for (let i = 0; i < at.count; i += 3) { const a = at.getX(i); at.setX(i, at.getX(i + 1)); at.setX(i + 1, a) } // turns the faces up
    const o = new THREE.Mesh(g, m)
    o.receiveShadow = true
    group.add(o)
    return o
  }
  const shape = (pts: P[], holes: P[][] = []) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))); s.holes = holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, z)))); return s }
  const T = TUNNEL, rect = (x0: number, z0: number, x1: number, z1: number): P[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
  const tar = new THREE.MeshStandardMaterial({ map: tex.asphalt_d, normalMap: tex.asphalt_n, roughnessMap: tex.asphalt_r })
  tar.defines = { ...tar.defines, NO_SNOW: '' }
  placed(tar, 'tar', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      #ifdef DRY
      #define WET (uWet * 0.12)
      #define WHITE 0.0
      #else
      #define WET uWet
      #define WHITE uSnow
      #endif`).replace('#include <map_fragment>', `#include <map_fragment>
        float patchy = fb(vP * vec2(0.21, 0.19)), old = fb(vP * 0.043 + 9.0);
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.35)) * 2.1 * mix(0.72, 1.16, patchy) * mix(0.82, 1.12, old);
        float seam = min(abs(fract(vP.x / 23.0 + 0.31) - 0.5), abs(fract(vP.y / 31.0 + 0.17) - 0.5));
        float crack = smoothstep(0.014, 0.0, abs(fb(vP * 0.55 + 3.0) - 0.5)) * smoothstep(0.5, 0.72, old);
        diffuseColor.rgb *= 1.0 - 0.45 * crack - 0.25 * smoothstep(0.0011, 0.0004, seam);
        // water darkens the road, then lies on it in puddles
        float low = fb(vP * 0.16 + 21.0), pool = WET * smoothstep(0.60 - 0.16 * WET, 0.72 - 0.16 * WET, low);
        diffuseColor.rgb *= 1.0 - 0.45 * WET - 0.2 * pool;
        // trodden snow, thin in places, with the road showing through
        float white_ = WHITE * smoothstep(0.24, 0.52, fb(vP * 0.31 + 4.0) * 0.75 + 0.25 * fb(vP * 2.7));
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.35 * WHITE), vec3(0.70, 0.74, 0.81) * mix(0.82, 1.0, fb(vP * 1.9)), white_ * 0.9);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.12, 0.0, 1.0);\nroughnessFactor = mix(roughnessFactor, mix(0.34, 0.03, pool), WET);\nroughnessFactor = mix(roughnessFactor, 0.72, white_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, max(0.55 * WET, pool)));')
  })
  lay([shape(rect(TOWN.x0, TOWN.z0, TOWN.x1, TOWN.z1), [rect(T.from, T.z - T.half, T.down, T.z + T.half), rect(T.up, T.z - T.half, T.to, T.z + T.half)]), shape([[-99.4, TOWN.z0], [-94.7, TOWN.z0 - 24], [-85.3, TOWN.z0 - 24], [-80.6, TOWN.z0]])], 0, tar)

  // ---- pavements
  const slab = new THREE.MeshStandardMaterial({ map: tex.concrete_d, normalMap: tex.concrete_n, roughnessMap: tex.concrete_r, color: '#cfcac2' })
  const edge = new THREE.MeshStandardMaterial({ map: tex.concrete_d, color: '#a9a59e', roughness: 0.85 })
  const damp = (s: THREE.WebGLProgramParametersWithUniforms) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.8, 1.1, fb(vP * 0.3)) * (1.0 - 0.38 * uWet);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22 + 0.3 * fb(vP * 0.7), uWet);')
  }
  placed(slab, 'slab', damp); placed(edge, 'edge', damp)
  const grass = new THREE.MeshStandardMaterial({ color: '#3f5527', roughness: 1 })
  placed(grass, 'grass', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float gn = fb(vP * 9.0) * 0.6 + fb(vP * 41.0) * 0.4;\ndiffuseColor.rgb *= mix(0.45, 1.35, gn) * mix(vec3(0.85, 1.0, 0.8), vec3(1.25, 1.1, 0.75), fb(vP * 0.12));') })
  const tops: THREE.Shape[] = [], rims: THREE.Shape[] = [], lawns: THREE.Shape[] = [], faces: number[] = [], faceUv: number[] = [], faceAt: number[] = []
  for (const b of blocks) {
    const kerb = outline(b.core, b.r), inner = outline(b.core, b.r, KERBSTONE)
    const lawn = b.park ? outline(b.core, b.r, WALK) : undefined
    tops.push(shape(inner, lawn && [lawn]))
    if (lawn) lawns.push(shape(lawn))
    rims.push(shape(kerb, [inner]))
    let run = 0
    kerb.forEach((p, i) => {
      const q = kerb[(i + 1) % kerb.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = faces.length / 3
      faces.push(p[0], 0, p[1], q[0], 0, q[1], p[0], KERB, p[1], q[0], KERB, q[1])
      faceUv.push(run, 0, run + l, 0, run, 0.14, run + l, 0.14)
      faceAt.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      run += l
    })
  }
  lay(tops, KERB, slab); lay(rims, KERB, edge); lay(lawns, KERB + 0.015, grass)
  const face = new THREE.BufferGeometry()
  face.setAttribute('position', new THREE.Float32BufferAttribute(faces, 3)); face.setAttribute('uv', new THREE.Float32BufferAttribute(faceUv, 2)); face.setIndex(faceAt); face.computeVertexNormals()
  const upright = new THREE.Mesh(face, edge)
  upright.receiveShadow = true
  group.add(upright)

  // ---- paint on the road
  const paint: number[] = [], paintAt: number[] = []
  /** A painted bar from a to b, `wide` across. */
  const bar = (ax: number, az: number, bx: number, bz: number, wide: number) => {
    const l = Math.hypot(bx - ax, bz - az), nx = (-(bz - az) / l) * wide / 2, nz = ((bx - ax) / l) * wide / 2, k = paint.length / 3
    paint.push(ax + nx, 0, az + nz, bx + nx, 0, bz + nz, ax - nx, 0, az - nz, bx - nx, 0, bz - nz)
    paintAt.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  for (const e of edges) {
    if (e.tunnel) continue // painted further down
    const [dx, dz] = e.dir, ca = e.a.arms.find((a) => a.edge === e)!, cb = e.b.arms.find((a) => a.edge === e)!
    const at = (t: number, o: number): P => [e.a.x + dx * t + dz * o, e.a.z + dz * t - dx * o] // o is to the left
    // where a street only bends, the lines of both pieces meet
    const bends = ([[e.a, ca, -1], [e.b, cb, 1]] as const).map(([n, arm, s]) => { const o = n.arms.length === 2 ? n.arms.find((a) => a !== arm)!.out : undefined; return o ? -(dz * o[0] - dx * o[1]) * s / (1 + s * (dx * o[0] + dz * o[1])) : undefined })
    const line = (t0: number, t1: number, o: number, wide = 0.13, on = 0, off = 0) => {
      if (on) { const n = Math.max(1, Math.round((t1 - t0) / (on + off))), step = (t1 - t0) / n; for (let k = 0; k < n; k++) bar(...at(t0 + (k + 0.5) * step - on / 2, o), ...at(t0 + (k + 0.5) * step + on / 2, o), wide); return }
      bar(...at(t0 === from && bends[0] !== undefined ? o * bends[0] : t0, o), ...at(t1 === to && bends[1] !== undefined ? e.long + o * bends[1] : t1, o), wide)
    }
    const zebra = (n: typeof e.a) => !n.under && n.arms.length > 2 && e.half > LANE
    const from = e.a.under || e.a.arms.length === 2 ? 0 : ca.cut + (zebra(e.a) ? 5.2 : 0), to = e.long - (e.b.under || e.b.arms.length === 2 ? 0 : cb.cut + (zebra(e.b) ? 5.2 : 0))
    if (e.half > LANE && to - from > 6) {
      if (e.half === AVENUE) { line(from, to, 0.13); line(from, to, -0.13); line(from, to, 4.75, 0.13, 3, 6); line(from, to, -4.75, 0.13, 3, 6) } else line(from, to, 0, 0.13, 3, 5)
      line(from, to, e.half - 0.5, 0.11); line(from, to, 0.5 - e.half, 0.11)
    }
    for (const [n, cut, near] of [[e.a, ca.cut, 1], [e.b, cb.cut, -1]] as const) if (zebra(n)) {
      const base = near === 1 ? cut : e.long - cut
      for (let o = -e.half + 0.8; o < e.half - 0.5; o += 1) line(Math.min(base, base + near * 3), Math.max(base, base + near * 3), o + 0.1, 0.5)
      // cars that come towards the junction keep right, so the stop line covers that half
      const s = base + near * 4.3, side = near === 1 ? 1 : -1
      bar(...at(s, side * 0.15), ...at(s, side * (e.half - 0.6)), 0.42)
    }
  }
  const lines = new THREE.BufferGeometry(), white = new THREE.MeshStandardMaterial({ color: '#c9c7c0', roughness: 0.62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 })
  lines.setAttribute('position', new THREE.Float32BufferAttribute(paint, 3)); lines.setAttribute('normal', new THREE.Float32BufferAttribute(paint.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); lines.setIndex(paintAt)
  placed(white, 'paint', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= smoothstep(0.26, 0.5, fb(vP * 2.3)) * 0.9 * (1.0 - uSnow * 0.8);\ndiffuseColor.rgb *= 1.0 - 0.3 * uWet;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.2, uWet);')
  })
  const marks = new THREE.Mesh(lines, white)
  marks.receiveShadow = true
  marks.renderOrder = 1
  group.add(marks)

  const land = buildLand(tex, tar, white, tex.concrete_d, light)
  group.add(land.group)

  // ---- the underpass
  {
    const wall = new THREE.MeshStandardMaterial({ map: tex.concrete_d, normalMap: tex.concrete_n, color: '#b9b5ad', roughness: 0.9 }), tiles = new THREE.MeshStandardMaterial({ color: '#d9dcd8', roughness: 0.35 })
    placed(tiles, 'tiles', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float joint = smoothstep(0.02, 0.0, abs(fract(vP.x / 2.4) - 0.5) * 2.4);\ndiffuseColor.rgb *= (1.0 - 0.5 * joint) * mix(0.7, 1.05, fb(vP * vec2(0.9, 0.2)));') })
    const ribbon = (at: (x: number) => [number, number, number][], m: THREE.Material, x0: number = T.from, x1: number = T.to, cast = false) => {
      const pos: number[] = [], uv: number[] = [], ix: number[] = [], n = Math.round((x1 - x0) / 3), w = at(x0).length
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; let run = 0, was: [number, number, number] | undefined; at(x).forEach((p, j) => { if (was) run += Math.hypot(p[1] - was[1], p[2] - was[2]); was = p; pos.push(...p); uv.push(x, run); if (i && j) { const o = i * w + j; ix.push(o - w - 1, o - w, o - 1, o - w, o, o - 1) } }) }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals()
      m.side = THREE.DoubleSide
      const o = new THREE.Mesh(g, m)
      o.receiveShadow = true; o.castShadow = cast
      group.add(o)
    }
    const floor = tar.clone()
    floor.onBeforeCompile = tar.onBeforeCompile; floor.customProgramCacheKey = () => 'tar-below'; floor.defines = { ...tar.defines, DRY: '' }
    const roof = -T.deep + T.high, z0 = T.z - T.half, z1 = T.z + T.half
    ribbon((x) => [[x, dive(x), z1], [x, dive(x), z0]], floor)
    for (const [z, s] of [[z0, 1], [z1, -1]]) {
      ribbon((x) => [[x, dive(x), z], [x, Math.min(dive(x) + 2.6, 0.9), z + s * 0.004]], tiles)
      ribbon((x) => [[x, Math.min(dive(x) + 2.6, 0.9), z], [x, 0.9, z], [x, 0.9, z - s * 0.35], [x, 0, z - s * 0.35]], wall, T.from, T.to, true)
      ribbon((x) => [[x, dive(x) + 0.004, z], [x, dive(x) + 0.16, z + s * 0.35], [x, dive(x) + 0.16, z + s * 0.36], [x, dive(x) + 0.004, z + s * 0.36]], edge)
    }
    const lid = new THREE.Mesh(new THREE.BoxGeometry(T.up - T.down, -roof - 0.06, T.half * 2 + 0.8), wall)
    lid.position.set((T.down + T.up) / 2, (roof - 0.06) / 2, T.z); lid.castShadow = true
    group.add(lid)
    for (const x of [T.down, T.up]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.9, T.half * 2 + 0.8), wall); beam.position.set(x, 0.05, T.z); beam.castShadow = beam.receiveShadow = true; group.add(beam) }
    const tube = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.08, 0.22), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.2, 3) }), 200), m4 = new THREE.Matrix4()
    let n = 0
    for (let x = T.down + 2; x < T.up; x += 6) for (const z of [-3.4, 3.4]) tube.setMatrixAt(n++, m4.makeTranslation(x, roof - 0.06, T.z + z))
    tube.count = n
    group.add(tube)
    // paint below ground
    const mid: number[] = [], midAt: number[] = []
    for (let x = T.from + 4; x < T.to - 4; x += 2) for (const [o, w, on] of [[0.13, 0.13, 1], [-0.13, 0.13, 1], [T.half - 0.9, 0.12, 1], [0.9 - T.half, 0.12, 1], [3.75, 0.13, 0], [-3.75, 0.13, 0]]) { if (!on && Math.floor(x / 2) % 4) continue; const k = mid.length / 3; for (const [a, b] of [[0, 1], [2, 1], [0, -1], [2, -1]]) mid.push(x + a, dive(x + a) + 0.012, T.z + o + (b * w) / 2); midAt.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(mid, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(mid.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(midAt)
    const o = new THREE.Mesh(g, white); o.receiveShadow = true; o.renderOrder = 1; group.add(o)
  }

  // ---- the lake
  const lake = buildLake(tex, placed, lay, (x, z) => !inTown(x, z), posts, light)
  group.add(lake.group)
  const turf = buildTurf(light ? 1 : 20000, placed)
  group.add(turf.mesh)

  // ---- houses
  const houses = buildHouses(gl, get, tex.concrete_d)
  group.add(houses.group)

  // ---- trees, lamps and small things along the pavements
  const crowds: Crowd[] = [], trees: Crowd['spots'] = [], lamps: Crowd['spots'] = [], q = Math.PI / 2
  const spot = (x: number, z: number, turn: number, size: number, y = KERB) => ({ x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, turn), new THREE.Vector3(size, size, size)) })
  const crowd = (near: string | Part[], far: THREE.InstancedMesh[], spots: Crowd['spots'], close: number, reach: number, fix?: (m: THREE.MeshStandardMaterial) => void, most = 400) => {
    const make = (name: string | Part[], count: number) => (typeof name === 'string' ? get(name) : name).map((p) => { fix?.(p.material); const i = new THREE.InstancedMesh(p.geometry, p.material, count); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; group.add(i); return i })
    crowds.push({ spots, near: make(near, Math.min(most, spots.length)), far, close, reach })
    return make
  }
  const few: Record<string, Crowd['spots']> = { fire_hydrant: [], metal_trash_can: [], covered_car: [] }
  for (const b of blocks) b.kerb.forEach((p, i) => {
    const o = b.kerb[(i + 1) % b.kerb.length], half = b.halves[i]
    if (!b.fronts[i] || half < STREET) return
    const long = Math.hypot(o[0] - p[0], o[1] - p[1]), dx = (o[0] - p[0]) / long, dz = (o[1] - p[1]) / long, face = Math.atan2(dz, -dx)
    const at = (t: number, back: number): P => [p[0] + dx * t - dz * back, p[1] + dz * t + dx * back]
    const below = (x: number, z: number) => Math.abs(z - T.z) < T.half + 3 && x > T.from - 4 && x < T.to + 4
    // less room is needed where the street only bends
    const next = (i + 1) % b.kerb.length, m0 = b.bend[i] ? 2 : 12, m1 = b.bend[next] ? 2 : 12, room = long - m0 - m1, n = room < 5 ? 0 : Math.max(1, Math.round(room / 19)), step = room / Math.max(1, n), leafy = half !== STREET || r() > 0.3
    for (let k = 0; k < n; k++) {
      const [lx, lz] = at(m0 + (k + 0.25) * step, 0.95), [tx, tz] = at(m0 + (k + 0.75) * step + (r() - 0.5) * 2, 0.95)
      lamps.push(spot(lx, lz, face - q, 1.35)); posts.push({ x: lx, z: lz, r: 0.24 })
      if (leafy && !below(tx, tz)) { trees.push(spot(tx, tz, r() * 6.28, 0.34 + r() * 0.1, 0.1)); posts.push({ x: tx, z: tz, r: 0.36 }) }
      const what = r(), [sx, sz] = at(m0 + (k + 0.45) * step, 0.9)
      if (what < 0.1) { few.fire_hydrant.push(spot(sx, sz, face, 1)); posts.push({ x: sx, z: sz, r: 0.3 }) } else if (what < 0.28) { few.metal_trash_can.push(spot(sx, sz, r() * 6, 1)); posts.push({ x: sx, z: sz, r: 0.35 }) }
    }
    // the wider streets have room to park, in the direction in which that side drives
    if (half !== WIDE) return
    for (let t = m0 + 4, row = true; t < long - m1 - 4; t += 6.2) {
      if (r() < 0.25) row = !row
      const [cx, cz] = at(t, -1.25)
      if (!row || r() < 0.12 || below(cx, cz)) continue
      if (r() < 0.05) few.covered_car.push(spot(cx, cz, Math.atan2(dx, dz), 1, 0))
      else parked.push({ x: cx, z: cz, yaw: Math.atan2(dx, dz) })
      for (const e of [-1.35, 1.35]) posts.push({ x: cx + dx * e, z: cz + dz * e, r: 0.95 })
    }
  })
  for (const b of blocks) if (b.park) for (let k = 0, area = (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]); k < area / 240; k++) {
    const x = b.box[0] + r() * (b.box[2] - b.box[0]), z = b.box[1] + r() * (b.box[3] - b.box[1])
    if (side(b.core, x, z).d > -b.r - WALK - 2.5 || trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 60)) continue
    trees.push(spot(x, z, r() * 6.28, 0.38 + r() * 0.2, 0.1)); posts.push({ x, z, r: 0.42 })
  }
  for (const l of lake.lampSpots) if (!lake.spokes.some((p) => side(p, l.x, l.z).d < 0.4)) { lamps.push(spot(l.x, l.z, 0, 1.35, BANK)); posts.push({ ...l, r: 0.24 }) }
  for (const [x, z, k] of [[2, 1, 0.42], [-3, -2, 0.36], [-1, 4.5, 0.3]]) trees.push(spot(LAKE.island.x + x, LAKE.island.z + z, r() * 6.28, k, 0.05))
  for (const t of land.trees) if (!lake.spokes.some((p) => side(p, t.x, t.z).d < 2.5)) { trees.push({ ...spot(t.x, t.z, r() * 6.28, t.size, t.y), y: t.y }); posts.push({ x: t.x, z: t.z, r: 0.42 }) }
  const leaves = (m: THREE.MeshStandardMaterial) => {
    if (!/leaves/.test(m.name) || m.userData.done) return
    m.userData.done = true
    m.alphaTest = 0.45; m.transparent = false; m.roughnessMap = m.metalnessMap = null; m.metalness = 0; m.depthWrite = true; m.side = THREE.DoubleSide; m.normalMap = null; m.color.copy(LEAF)
    patch(m, 'leaves', (s) => {
      Object.assign(s.uniforms, mood)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight, uSnow;')
        // far away the small leaves would thin out to nothing
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 px = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 1024.0; diffuseColor.a *= 1.0 + 0.3 * max(0.0, log2(max(px.x, px.y)) - 1.5);')
        // both sides of a leaf catch the light that falls on that side of the tree
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
        .replace('#include <emissivemap_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.79, 0.86), uSnow * 0.9); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.13, 0.05) * (1.0 - uNight) * (1.0 - uSnow);') // light that shines through
    })
  }
  const treeClose = light ? 20 : 36
  const make = crowd('tree_near', [], trees, treeClose, light ? 120 : 170, leaves, 60)
  crowds[0].far = make('tree_far', 260)
  // beyond that, a picture of a tree that turns to face the camera
  const cards = treeCards(gl, get('tree_far'), trees, light ? 120 : 170)
  group.add(cards)
  if (land.firs.length) {
    const fir = buildFir(), firs = land.firs.map((t) => ({ ...spot(t.x, t.z, r() * 6.28, t.size, t.y), y: t.y })), away = light ? 45 : 85
    for (const t of land.firs) posts.push({ x: t.x, z: t.z, r: 0.3 })
    crowd(fir, [], firs, away, away, leaves, light ? 60 : 220)
    group.add(treeCards(gl, fir, firs, away))
  }
  const glow = (m: THREE.MeshStandardMaterial) => { if (/glass/.test(m.name) && !m.userData.done) { m.userData.done = true; patch(m, 'lamp', (s) => { Object.assign(s.uniforms, mood); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.66, 0.32) * 9.0 * uNight;') }) } }
  crowd('street_lamp_01', [], lamps, 90, 90, glow, 130)
  // far lamps are a post with a lantern
  const post = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.09, 3.1, 6).translate(0, 1.55, 0), new THREE.CylinderGeometry(0.2, 0.12, 0.62, 6).translate(0, 3.35, 0)])!, postM = new THREE.MeshStandardMaterial({ color: '#1f2322', roughness: 0.6 })
  placed(postM, 'post', (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.66, 0.32) * 7.0 * uNight * step(3.08, vH);') })
  const far = new THREE.InstancedMesh(post, postM, 500)
  far.frustumCulled = false
  group.add(far)
  const last = crowds.at(-1)!
  last.far = [far]; last.reach = 420; last.close = 55
  crowd('fire_hydrant', [], few.fire_hydrant, 70, 70); crowd('metal_trash_can', [], few.metal_trash_can, 80, 80); crowd('covered_car', [], few.covered_car, 150, 150, undefined, 60)

  mapLamps(lamps)
  const halos = buildHalos(lamps)
  group.add(halos)

  // ---- traffic lights
  const signals = buildSignals(nodes)
  group.add(signals.group)
  posts.push(...signals.posts)

  // ---- boards that show how fast you are
  const boards = buildBoards(posts)
  group.add(boards.group)
  posts.push(...boards.posts)

  // finds what stands near a place without looking at everything
  const cell = 12, grid = new Map<number, Post[]>(), key = (x: number, z: number) => Math.floor(x / cell + 500) * 2000 + Math.floor(z / cell + 500), none: Post[] = []
  for (const p of posts) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const k = key(p.x + x * cell, p.z + z * cell), l = grid.get(k); if (l) l.push(p); else grid.set(k, [p]) }
  return { group, crowds, houses, signals, land, lake, turf, lamps, parked, halos, boards, postsNear: (x: number, z: number) => grid.get(key(x, z)) ?? none }
}
export type City = ReturnType<typeof buildCity>

/** One photograph of a tree, set up wherever a tree is too far away to be worth modelling. */
function treeCards(gl: THREE.WebGLRenderer, parts: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[], trees: Crowd['spots'], from: number) {
  const box = new THREE.Box3()
  for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!) }
  const half = Math.max(-box.min.x, box.max.x), high = box.max.y, S = 512, rt = [0, 1].map(() => new THREE.WebGLRenderTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }))
  const cam = new THREE.OrthographicCamera(-half, half, high, 0, -40, 40), scene = new THREE.Scene(), was = gl.getRenderTarget(), tone = gl.toneMapping, made: THREE.Material[] = []
  gl.toneMapping = THREE.NoToneMapping
  rt.forEach((t, pass) => {
    scene.clear()
    for (const p of parts) {
      const leaf = /leaves/.test(p.material.name), map = p.material.map!
      map.updateMatrix()
      const m = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { tMap: { value: map }, uMat: { value: map.matrix } },
        vertexShader: 'varying vec2 vU; varying vec3 vN; uniform mat3 uMat; void main() { vU = (uMat * vec3(uv, 1.0)).xy; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vU; varying vec3 vN; uniform sampler2D tMap; void main() { vec4 c = texture2D(tMap, vU); ${leaf ? `if (c.a < 0.3) discard; c.rgb *= vec3(${LEAF.toArray().map((v) => v.toFixed(2))});` : ''} gl_FragColor = vec4(${pass ? 'normalize(vN) * 0.5 + 0.5' : 'sqrt(clamp(c.rgb, 0.0, 1.0))'}, 1.0); }`,
      })
      made.push(m)
      scene.add(new THREE.Mesh(p.geometry, m))
    }
    gl.setRenderTarget(t)
    gl.setClearColor(pass ? '#80ff80' : '#4a5a30', 0)
    gl.clear()
    gl.render(scene, cam)
  })
  gl.setRenderTarget(was)
  gl.toneMapping = tone
  made.forEach((m) => m.dispose())
  const g = new THREE.PlaneGeometry(half * 2, high).translate(0, high / 2, 0), m = new THREE.MeshStandardMaterial({ roughness: 0.9, alphaTest: 0.4, side: THREE.DoubleSide }), o = new THREE.InstancedMesh(g, m, trees.length)
  trees.forEach((t, i) => o.setMatrixAt(i, t.m))
  o.frustumCulled = false
  o.name = 'tree-cards'
  patch(m, 'cards', (s) => {
    Object.assign(s.uniforms, mood, { tTree: { value: rt[0].texture }, tForm: { value: rt[1].texture } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <project_vertex>', `
      vAt = uv;
      vec3 root = instanceMatrix[3].xyz; float size = length(instanceMatrix[1].xyz);
      vec2 to = normalize(cameraPosition.xz - root.xz);
      vec4 mvPosition = vec4(root + vec3(to.y, 0.0, -to.x) * position.x * size + vec3(0.0, position.y * size, 0.0), 1.0);
      if (distance(cameraPosition.xz, root.xz) < ${from.toFixed(1)}) mvPosition = vec4(0.0, -90.0, 0.0, 1.0);
      mvPosition = viewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tTree, tForm; uniform float uNight, uSnow; varying vec2 vAt;')
      .replace('#include <map_fragment>', 'vec4 seen = texture2D(tTree, vAt); diffuseColor = vec4(seen.rgb * seen.rgb / max(seen.a, 0.01), seen.a * 1.3);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 form = texture2D(tForm, vAt).xyz * 2.0 - 1.0; vec3 normal = normalize(vec3(form.xy, abs(form.z) + 0.3)); normal = normalize(normal + (viewMatrix * vec4(0.0, 0.6, 0.0, 0.0)).xyz); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.72), uSnow * 0.85); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.13, 0.05) * (1.0 - uNight) * (1.0 - uSnow);')
  })
  return o
}

const ball = new THREE.Sphere(), frustum = new THREE.Frustum(), both = new THREE.Matrix4()
/** Up to which share of the usual distance trees are drawn in full. */
export const detail = { near: 1 }
/** Chooses which trees and lamps to draw. */
export function sortCrowds(crowds: Crowd[], cam: THREE.Camera, mirror = false) {
  frustum.setFromProjectionMatrix(both.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  for (const c of crowds) {
    let n = 0, f = 0
    const N = c.near[0].instanceMatrix.count, F = c.far[0]?.instanceMatrix.count ?? 0
    for (const s of c.spots) {
      const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z)
      if (d > (mirror ? 120 : c.reach)) continue
      ball.center.set(s.x, 4 + (s.y ?? 0), s.z)
      ball.radius = 7
      const close = d < (mirror ? 10 : c.close * detail.near)
      // things just behind the camera still throw a shadow into the picture
      if ((mirror || d > 34) && !frustum.intersectsSphere(ball)) continue
      if (close || !F) { if (n < N) { for (const m of c.near) m.setMatrixAt(n, s.m); n++ } } else if (f < F) { for (const m of c.far) m.setMatrixAt(f, s.m); f++ }
    }
    for (const [list, k] of [[c.near, n], [c.far, f]] as const) for (const m of list) { m.count = k; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, k * 16); m.instanceMatrix.needsUpdate = true }
  }
}
