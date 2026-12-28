import * as THREE from 'three'
import { dice } from '../drive/noise'
import { placed } from './city'
import { mood, patch } from './kit'
import type { CarState } from './chassis'
import { MEADOW } from './turf'
import { fbm, HALF, inTown, landHeight, landNet, MEETS, MOUTH, NET, onRoad, roads, SEA, shore, TOWN, TRACK, type Mark } from './land'

export type LandTex = Record<'grass_d' | 'grass_n' | 'rock_d' | 'rock_n', THREE.Texture>
const UP = new THREE.Vector3(0, 1, 0), turnY = new THREE.Quaternion()

/** The mountain, the meadows, the sea, the open roads with their rails, and the test track. */
export function buildLand(tex: LandTex, tar: THREE.MeshStandardMaterial, white: THREE.Material, concrete: THREE.Texture, light: boolean) {
  const group = new THREE.Group(), r = dice(77)
  for (const k of ['grass_d', 'grass_n', 'rock_d', 'rock_n'] as const) { tex[k].wrapS = tex[k].wrapT = THREE.RepeatWrapping; tex[k].anisotropy = 8; if (k.endsWith('_d')) tex[k].colorSpace = THREE.SRGBColorSpace }

  // ---- hills
  const { step: STEP, x0: X0, z0: Z0, nx, nz } = NET, net = landNet(), PART = 30, grounds: THREE.BufferGeometry[] = []
  const lean = (i: number, j: number) => { const h = (a: number, b: number) => net[Math.max(0, Math.min(nz - 1, b)) * nx + Math.max(0, Math.min(nx - 1, a))], v = new THREE.Vector3(h(i - 1, j) - h(i + 1, j), 2 * STEP, h(i, j - 1) - h(i, j + 1)).normalize(); return v }
  for (let pj = 0; pj < nz - 1; pj += PART) for (let pi = 0; pi < nx - 1; pi += PART) {
    const wide = Math.min(PART, nx - 1 - pi) + 1, long = Math.min(PART, nz - 1 - pj) + 1, pos = new Float32Array(wide * long * 3), nor = new Float32Array(wide * long * 3), index: number[] = []
    let low = true
    for (let j = 0; j < long; j++) for (let i = 0; i < wide; i++) { const k = (j * wide + i) * 3, y = net[(pj + j) * nx + pi + i]; if (y > SEA - 4) low = false; pos.set([X0 + (pi + i) * STEP, y, Z0 + (pj + j) * STEP], k); lean(pi + i, pj + j).toArray(nor, k) }
    if (low) continue // under the sea
    for (let j = 0; j < long - 1; j++) for (let i = 0; i < wide - 1; i++) {
      const x = X0 + (pi + i) * STEP, z = Z0 + (pj + j) * STEP, a = j * wide + i
      if (x >= TOWN.x0 && x + STEP <= TOWN.x1 && z >= TOWN.z0 && z + STEP <= TOWN.z1) continue
      if (x > TRACK.x0 && x + STEP < TRACK.x1 && z > TRACK.z0 && z + STEP < TRACK.z1) continue
      if (Math.min(shore(x, z), shore(x + STEP, z), shore(x, z + STEP), shore(x + STEP, z + STEP)) < 6) continue // the lake has its own ground
      index.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1)
    }
    if (!index.length) continue
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index); g.computeBoundingSphere()
    grounds.push(g)
  }
  const m = new THREE.MeshStandardMaterial({ roughness: 1 })
  placed(m, 'land', (s) => {
    Object.assign(s.uniforms, { tGrass: { value: tex.grass_d }, tGrassN: { value: tex.grass_n }, tRock: { value: tex.rock_d }, tRockN: { value: tex.rock_n } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN; uniform sampler2D tGrass, tGrassN, tRock, tRockN;')
      .replace('#include <map_fragment>', `
        vec3 wn = normalize(vWN), aw = abs(wn);
        vec2 side = aw.x > aw.z ? vW.zy : vW.xy;
        float rough_ = fb(vP * 0.11), rocky = max(smoothstep(0.86, 0.68, wn.y + (rough_ - 0.5) * 0.22), smoothstep(120.0, 205.0, vW.y + (rough_ - 0.5) * 90.0) * step(vW.z, -300.0));
        rocky = max(rocky, smoothstep(${(SEA + 3.2).toFixed(1)}, ${(SEA + 0.4).toFixed(1)}, vW.y));
        vec3 g1 = texture2D(tGrass, vP / 7.3).rgb, g2 = texture2D(tGrass, vP / 31.0 + 0.3).rgb, part = pow(aw, vec3(4.0)); part /= part.x + part.y + part.z;
        vec3 k1 = texture2D(tRock, vW.zy / 6.1).rgb * part.x + texture2D(tRock, vW.xz / 6.1).rgb * part.y + texture2D(tRock, vW.xy / 6.1).rgb * part.z, k2 = (texture2D(tRock, vW.zy / 43.0).rgb * part.x + texture2D(tRock, vW.xz / 43.0).rgb * part.y + texture2D(tRock, vW.xy / 43.0).rgb * part.z) * mix(0.62, 1.3, fb(vW.xz * 0.045 + vW.y * 0.06));
        // from far away the small stones become one tone, and the gullies and ledges of the mountain take over
        float away = smoothstep(70.0, 420.0, length(vViewPosition));
        k1 = mix(k1, vec3(0.30, 0.285, 0.26), away); k2 = mix(k2, vec3(0.30, 0.285, 0.26) * mix(0.75, 1.2, fb(vP * 0.021 + vW.y * 0.017)), away * 0.75);
        float gully = part.x * fb(vec2(vW.z * 0.075, vW.y * 0.016)) + part.z * fb(vec2(vW.x * 0.075, vW.y * 0.016) + 9.0) + part.y * 0.5, ledge = fb(vec2(vW.y * 0.16 + rough_ * 3.0, dot(vP, vec2(0.012))));
        k2 *= mix(0.5, 1.35, smoothstep(0.28, 0.68, gully)) * mix(0.78, 1.15, ledge);
        vec3 meadow = mix(g1, g2, 0.45) * ${MEADOW};
        diffuseColor.rgb = mix(meadow, mix(vec3(dot(sqrt(k1 * k2), vec3(0.33))), sqrt(k1 * k2), 0.35) * mix(vec3(0.80, 0.86, 0.90), vec3(0.98, 0.96, 0.92), fb(vP * 0.05 + vW.y * 0.03)), rocky);
        diffuseColor.rgb *= mix(0.35, 1.0, smoothstep(${SEA.toFixed(1)}, ${(SEA + 1.4).toFixed(1)}, vW.y)); // wet stone by the water
        float cap = smoothstep(150.0, 215.0, vW.y + (rough_ - 0.5) * 70.0) * smoothstep(0.42, 0.66, wn.y + (rough_ - 0.5) * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.9), cap);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.84, 0.9), uSnow * smoothstep(0.55, 0.8, wn.y) * smoothstep(0.1, 0.5, uSnow + rough_ - 0.4));`)
      .replace('#include <normal_fragment_maps>', `
        vec2 dg = (texture2D(tGrassN, vP / 7.3).rg * 2.0 - 1.0) * (1.0 - rocky), dk = (texture2D(tRockN, aw.y > 0.65 ? vW.xz / 6.1 : side / 6.1).rg * 2.0 - 1.0) * rocky * (aw.y > 0.65 ? 0.7 : 1.3) * (1.0 - away) + rocky * away * (vec2(gully, ledge) - 0.5) * 1.1;
        vec3 bent = wn + vec3(dg.x, 0.0, -dg.y) + (aw.x > aw.z ? vec3(0.0, -dk.y, dk.x) : vec3(dk.x, -dk.y, 0.0));
        normal = normalize((viewMatrix * vec4(bent, 0.0)).xyz);`)
  })
  for (const g of grounds) { const o = new THREE.Mesh(g, m); o.receiveShadow = true; group.add(o) }

  // ---- the sea
  const sea = new THREE.MeshStandardMaterial({ color: '#0b2f38', roughness: 0.12 })
  placed(sea, 'sea', (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>
      vec2 rot(vec2 p, float a) { return vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y); }
      float hgt(vec2 p) { float s = 0.0, a = 1.0, k = 0.05; for (int i = 0; i < 6; i++) { p = rot(p, 1.1) + 3.7 + uTime * (0.35 + 0.12 * float(i)); s += (1.0 - abs(n2(p * k * vec2(1.0, 1.7)) * 2.0 - 1.0)) * a; a *= 0.52; k *= 2.05; } return s; }`)
      .replace('#include <normal_fragment_maps>', `
        float away = length(vViewPosition), e = 0.05 + away * 0.004, amp = 0.8 / (1.0 + away * 0.006), H = hgt(vP);
        vec3 nw = normalize(vec3((H - hgt(vP + vec2(e, 0.0))) * amp, e, (H - hgt(vP + vec2(0.0, e))) * amp)); normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.24, 0.26), smoothstep(1.0, 1.7, hgt(vP)) * 0.6);')
  })
  // it is open below the town, where the underpass dives under the level of the sea
  const around = new THREE.Shape([new THREE.Vector2(-4000, -4000), new THREE.Vector2(4000, -4000), new THREE.Vector2(4000, 4000), new THREE.Vector2(-4000, 4000)]), hole = (x: number, z: number) => new THREE.Vector2(x - 240, -(z + 150))
  around.holes = [new THREE.Path([hole(TOWN.x0 + 20, TOWN.z0 + 5), hole(TOWN.x1 - 20, TOWN.z0 + 5), hole(TOWN.x1 - 20, TOWN.z1 - 20), hole(TOWN.x0 + 20, TOWN.z1 - 20)])]
  const all = new THREE.ShapeGeometry(around).rotateX(-Math.PI / 2)
  const water = new THREE.Mesh(all, sea)
  water.position.set(240, SEA, -150)
  group.add(water)

  // ---- things that follow the road: pieces across it, repeated along it
  const at = (k: Mark, off: number, up = 0): [number, number, number] => [k.x + k.dz * off, k.y + off * k.bank + up, k.z - k.dx * off]
  const follow = (marks: Mark[], line: [number, number][] | ((m: Mark) => [number, number][]), mat: THREE.Material, from: number, to: number, shadow = false) => {
    const p: number[] = [], uv: number[] = [], ix: number[] = [], across = typeof line === 'function' ? line : () => line, one = across(marks[from]), n = one.length, runs = one.map((_, j) => one.slice(1, j + 1).reduce((s, b, i) => s + Math.hypot(b[0] - one[i][0], b[1] - one[i][1]), 0))
    marks.slice(from, to).forEach((k, i) => across(k).forEach(([off, up], j) => { p.push(...at(k, off, up)); uv.push(runs[j], k.s); if (i && j) { const o = i * n + j; ix.push(o - n - 1, o - 1, o - n, o - n, o - 1, o) } }))
    const q = new THREE.BufferGeometry()
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals()
    const o = new THREE.Mesh(q, mat)
    o.receiveShadow = true; o.castShadow = shadow
    group.add(o)
    return o
  }
  const road = tar.clone()
  road.onBeforeCompile = tar.onBeforeCompile; road.customProgramCacheKey = () => 'tar-coast'
  road.side = THREE.DoubleSide
  road.userData = {}; road.defines = { ...tar.defines }
  const paint: number[] = [], paintAt: number[] = [], meets = (m: Mark, room: number) => MEETS.some((q) => (q.x - m.x) ** 2 + (q.z - m.z) ** 2 < (q.r + room) ** 2)
  for (const { marks } of roads) {
    const n = marks.length
    follow(marks, (m) => [[HALF + m.l + 1.4, -0.32], [HALF + m.l + 0.3, 0.0], [HALF + m.l, 0.012], [0, 0.03], [-HALF - m.r, 0.012], [-HALF - m.r - 0.3, 0.0], [-HALF - m.r - 1.4, -0.32]], road, 0, n)
    // paint, which stops where another road joins
    const bar = (i: number, o0: number, o1: number) => { const a = marks[i], b = marks[i + 1], k = paint.length / 3; paint.push(...at(a, o0, 0.036), ...at(b, o0, 0.036), ...at(a, o1, 0.036), ...at(b, o1, 0.036)); paintAt.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    for (let i = 2; i < n - 3; i++) {
      if (meets(marks[i], 0) || meets(marks[i + 1], 0)) continue
      bar(i, HALF - 0.42, HALF - 0.3); bar(i, 0.3 - HALF, 0.42 - HALF)
      const tight = Math.abs(marks[i].bank) > 0.028
      if (tight) { bar(i, 0.08, 0.2); bar(i, -0.2, -0.08) } else if (i % 3 === 0) bar(i, -0.065, 0.065)
    }
  }
  for (const m of MEETS) { const o = new THREE.Mesh(new THREE.CircleGeometry(m.r, 40).rotateX(-Math.PI / 2), road), uv = o.geometry.getAttribute('uv'), p = o.geometry.getAttribute('position'); for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); o.position.set(m.x, -0.012, m.z); o.receiveShadow = true; group.add(o) }
  // the proving ground: a circle to slide around, a slalom, a long straight and a loop
  const T = TRACK, flat = (ax: number, az: number, bx: number, bz: number, wide: number) => { const l = Math.hypot(bx - ax, bz - az), px = (-(bz - az) / l) * wide / 2, pz = ((bx - ax) / l) * wide / 2, k = paint.length / 3; paint.push(ax + px, 0.004, az + pz, bx + px, 0.004, bz + pz, ax - px, 0.004, az - pz, bx - px, 0.004, bz - pz); paintAt.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  const circle = (x: number, z: number, rad: number, wide: number, gap = 0) => { const n = Math.round(rad * 1.6); for (let i = 0; i < n; i++) { if (gap && i % gap === 0) continue; const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; flat(x + Math.cos(a) * rad, z + Math.sin(a) * rad, x + Math.cos(b) * rad, z + Math.sin(b) * rad, wide) } }
  const skid = { x: 850, z: 70 }
  circle(skid.x, skid.z, 30, 0.25); circle(skid.x, skid.z, 60, 0.25); circle(skid.x, skid.z, 90, 0.18, 3)
  for (const o of [-7, 7]) flat(T.x0 + 40, -290 + o, T.x1 - 30, -290 + o, 0.2)
  for (let x = T.x0 + 40; x < T.x1 - 40; x += 100) flat(x, -297, x, -283, 0.6)
  for (let x = 503; x < T.x0; x += 9) flat(x, T.gate, x + 4, T.gate, 0.14)
  flat(465, T.gate + T.half - 1, T.x0, T.gate + T.half - 1, 0.12); flat(MOUTH.x1 + 2, T.gate - T.half + 1, T.x0, T.gate - T.half + 1, 0.12)
  const lines = new THREE.BufferGeometry()
  lines.setAttribute('position', new THREE.Float32BufferAttribute(paint, 3)); lines.setAttribute('normal', new THREE.Float32BufferAttribute(paint.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); lines.setIndex(paintAt)
  const marksOn = new THREE.Mesh(lines, white)
  marksOn.receiveShadow = true; marksOn.renderOrder = 1
  group.add(marksOn)
  const pad = (x0: number, x1: number, z0: number, z1: number) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), p = g.getAttribute('position'), o = new THREE.Mesh(g, road); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getZ(i)]).flat(), 2)); o.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); o.receiveShadow = true; group.add(o) }
  pad(T.x0 - 5, T.x1 + 5, T.z0 - 5, T.z1 + 5)
  pad(TOWN.x1, T.x0, T.gate - T.half - 1.5, T.gate + T.half + 1.5)

  // ---- steel rails on the outside, a low stone wall on the hill side
  const steel = new THREE.MeshStandardMaterial({ color: '#a9afb3', metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide }), stone = new THREE.MeshStandardMaterial({ map: concrete, color: '#a89f90', roughness: 0.95, side: THREE.DoubleSide })
  const W: [number, number][] = [[0, 0.44], [0.05, 0.49], [0.05, 0.55], [0, 0.6], [0, 0.64], [0.05, 0.69], [0.05, 0.75], [0, 0.8]], o = HALF + 0.8
  const posts: THREE.Matrix4[] = [], room = (m: Mark, s: number) => s * (o + (s > 0 ? m.l : m.r))
  for (const { marks } of roads) for (const side of ['left', 'right'] as const) for (let i = 0; i < marks.length;) {
    const what = marks[i][side], s = side === 'left' ? 1 : -1
    let e = i + 1
    while (e < marks.length && marks[e][side] === what) e++
    const end = Math.min(marks.length, e + 1)
    if (what === 1) { follow(marks, (m) => W.map(([a, h]) => [room(m, s) - s * a, h]), steel, i, end, true); for (let k = i; k < end; k++) { const [x, y, z] = at(marks[k], room(marks[k], s) + s * 0.06, 0.4); posts.push(new THREE.Matrix4().makeRotationY(Math.atan2(marks[k].dx, marks[k].dz)).setPosition(x, y, z)) } }
    if (what === 2) follow(marks, (m) => [[room(m, s), -0.3], [room(m, s), 0.62], [room(m, s) + s * 0.42, 0.66], [room(m, s) + s * 0.42, -0.6]], stone, i, end, true)
    i = e
  }
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => { const q = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((a, i) => q.setMatrixAt(i, a)); q.castShadow = q.receiveShadow = true; q.computeBoundingSphere(); group.add(q); return q }
  many(new THREE.BoxGeometry(0.1, 0.95, 0.12), steel, posts)
  // concrete blocks round the proving ground and along its gate
  const block: THREE.Matrix4[] = [], put = (x: number, z: number, turn: number) => block.push(new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z)), q = Math.PI / 2
  for (let x = T.x0; x < T.x1; x += 4) { put(x + 2, T.z0 - 0.3, 0); put(x + 2, T.z1 + 0.3, 0) }
  for (let z = T.z0; z < T.z1; z += 4) { put(T.x1 + 0.3, z + 2, q); if (Math.abs(z + 2 - T.gate) > T.half + 1) put(T.x0 - 0.3, z + 2, q) }
  for (let x = 466; x < T.x0; x += 4) { if (x + 2 < MOUTH.x0 - 1 || x + 2 > MOUTH.x1 + 1) put(x + 2, T.gate - T.half - 0.3, 0); put(x + 2, T.gate + T.half + 0.3, 0) }
  const profile = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.3, 0.12], [0.14, 0.32], [0.1, 0.86], [-0.1, 0.86], [-0.14, 0.32], [-0.3, 0.12]].map(([a, b]) => new THREE.Vector2(a, b)))
  const barrier = new THREE.ExtrudeGeometry(profile, { depth: 3.9, bevelEnabled: false }).translate(0, 0, -1.95).rotateY(q)
  many(barrier, new THREE.MeshStandardMaterial({ map: concrete, color: '#c4beb4', roughness: 0.92 }), block)

  // ---- cones for the slalom and around the circle
  const cones: { x: number; z: number }[] = []
  for (let i = 0; i < 12; i++) cones.push({ x: 640 + i * 20, z: -190 })
  for (let i = 0; i < 24; i++) cones.push({ x: skid.x + Math.cos((i / 24) * Math.PI * 2) * 30, z: skid.z + Math.sin((i / 24) * Math.PI * 2) * 30 })

  const place = new THREE.Matrix4(), spin = new THREE.Euler(), quat = new THREE.Quaternion(), size = new THREE.Vector3(1, 1, 1), spot = new THREE.Vector3()
  const red = new THREE.MeshStandardMaterial({ roughness: 0.6 })
  patch(red, 'cone', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <map_fragment>', 'diffuseColor.rgb = vUp < 0.045 ? vec3(0.02) : vUp > 0.3 && vUp < 0.48 ? vec3(0.85) : vec3(0.95, 0.13, 0.02);')
  })
  const coneShape = new THREE.LatheGeometry([[0.001, 0.72], [0.03, 0.72], [0.15, 0.045], [0.21, 0.04], [0.21, 0], [0.001, 0]].reverse().map(([a, b]) => new THREE.Vector2(a, b)), 20)
  const coneMesh = many(coneShape, red, cones.map((c) => new THREE.Matrix4().setPosition(c.x, 0, c.z)))
  const loose = cones.map((c) => ({ ...c, x0: c.x, z0: c.z, y: 0, vx: 0, vy: 0, vz: 0, tip: 0, roll: 0, way: 0, moving: false }))
  /** Cones fly off when the car hits them, and stand up again once it is far away. */
  const knockCones = (car: CarState, dt: number) => {
    if (car.p[0] < 545) return
    const s = Math.sin(car.yaw), q = Math.cos(car.yaw)
    let changed = false
    loose.forEach((c, i) => {
      const dx = c.x - car.p[0], dz = c.z - car.p[2], ahead = dx * s + dz * q, left = dx * q - dz * s
      if (c.y < 0.7 && Math.abs(left) < 1.15 && ahead > -2.1 && ahead < 2.65) {
        const push = 1.15 + Math.random() * 0.3
        c.vx = car.v[0] * push + left * q * 2; c.vz = car.v[2] * push - left * s * 2; c.vy = Math.min(5, 0.6 + Math.abs(car.speed) * 0.14)
        c.x += c.vx * dt; c.z += c.vz * dt; c.moving = true; c.way = Math.atan2(c.vx, c.vz)
      }
      if (c.moving) {
        c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.vy -= 9.8 * dt
        const v = Math.hypot(c.vx, c.vz)
        if (c.y < 0.1 && c.vy < 0) { c.y = 0.1; c.vy *= -0.35; const k = Math.max(0, 1 - 3.2 * dt); c.vx *= k; c.vz *= k }
        c.tip = Math.min(1.45, c.tip + dt * 7); c.roll += v * dt * 2
        if (v < 0.15 && c.y < 0.12) c.moving = false
        changed = true
      } else if (c.tip && dx * dx + dz * dz > 170 * 170) { Object.assign(c, { x: c.x0, z: c.z0, y: 0, tip: 0, roll: 0 }); changed = true }
      if (changed) coneMesh.setMatrixAt(i, place.compose(spot.set(c.x, c.y, c.z), quat.setFromEuler(spin.set(c.tip, c.way, 0, 'YXZ')).multiply(turnY.setFromAxisAngle(UP, c.roll)), size))
    })
    if (changed) coneMesh.instanceMatrix.needsUpdate = true
  }
  coneMesh.frustumCulled = false

  // ---- trees: leafy ones low down, firs further up the mountain
  const trees: { x: number; y: number; z: number; size: number }[] = [], firs: typeof trees = [], taken = new Map<number, [number, number][]>(), cell = (x: number, z: number) => Math.floor(x / 9 + 500) * 2000 + Math.floor(z / 9 + 500), free = (x: number, z: number, gap: number) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (taken.get(cell(x + a * 9, z + b * 9))?.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < gap * gap)) return false; return true }
  for (let i = 0, most = light ? 1500 : 5200; i < 90000 && trees.length + firs.length < most; i++) {
    const x = -540 + r() * 1660, z = -1230 + r() * 2240, y = landHeight(x, z), s = shore(x, z), wood = fbm(x / 62 + 40, z / 62), meadow = z > -330 && z < 470 && y < 5
    if (y < (s < 90 ? 0.05 : -0.5) || inTown(x, z) || s < 17 || wood < (meadow ? (s < 45 ? 0.5 : 0.6) : 0.36) + (y > 95 ? (y - 95) / 260 : 0) || (x > TRACK.x0 - 12 && x < TRACK.x1 + 12 && z > TRACK.z0 - 12 && z < TRACK.z1 + 12) || (x > 440 && Math.abs(z - TRACK.gate) < 14) || (x > TOWN.x0 - 8 && x < TOWN.x1 + 8 && z > TOWN.z0 - 8 && z < TOWN.z1 + 8) || y > 205) continue
    if (Math.abs(landHeight(x + 3, z) - landHeight(x - 3, z)) + Math.abs(landHeight(x, z + 3) - landHeight(x, z - 3)) > 6.2) continue
    const c = onRoad(x, z), fir = y + (fbm(x / 40, z / 40 + 9) - 0.5) * 50 > 26 && z < 0
    if ((c && Math.abs(c.off) - Math.max(c.m.l, c.m.r) < (fir ? 9.5 : 11.5)) || MEETS.some((m) => (m.x - x) ** 2 + (m.z - z) ** 2 < (m.r + 8) ** 2) || !free(x, z, fir ? 4.6 : 8)) continue
    ;(fir ? firs : trees).push({ x, y: y - 0.15, z, size: fir ? 0.75 + r() * 0.75 : 0.3 + r() * 0.3 })
    const k = cell(x, z), l = taken.get(k); if (l) l.push([x, z]); else taken.set(k, [[x, z]])
  }
  patch(steel, 'rail', (s) => Object.assign(s.uniforms, mood))
  return { group, trees, firs, update: (t: number, car: CarState, dt: number) => { mood.uTime.value = t; knockCones(car, dt) } }
}
export type Land = ReturnType<typeof buildLand>
