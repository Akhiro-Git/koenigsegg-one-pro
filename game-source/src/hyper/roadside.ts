/** What people have put beside the road: wooden fences, walls of field stones and signs. Fences and signs give way when a car runs into them. */
import * as THREE from 'three/webgpu'
import { Crowd, own } from './crowd'
import { type N, damp, grey, noise, picture, snowed, still, T, toView } from './kit'
import { P } from './phone'
import { climb, COUNT, dice, EDGE, flat, HALF, height, hop, LAKE, landHeight, marks, meets, NET, onRoad, OUT, quay, ramp, shore, steep, type Mark } from './world'
const { attribute, vec2, vec3, float, texture, positionWorld, positionLocal, normalWorldGeometry, normalLocal, mix, smoothstep, varying, instanceIndex, hash, uv, abs, fract, step, select } = T

const UP = new THREE.Vector3(0, 1, 0)
const join = (parts: THREE.BufferGeometry[]) => {
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [], index: number[] = []
  for (const g of parts) { const n = pos.length / 3, i = g.index; pos.push(...(g.getAttribute('position').array as Float32Array)); nor.push(...(g.getAttribute('normal').array as Float32Array)); uvs.push(...(g.getAttribute('uv').array as Float32Array)); if (i) for (let k = 0; k < i.count; k++) index.push(n + i.getX(k)); else for (let k = 0; k < g.getAttribute('position').count; k++) index.push(n + k) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index)
  return g
}

/** Something that stands on a foot and can be knocked over. */
type Post = { mesh: Crowd; i: number; x: number; z: number; from: THREE.Matrix4; foot: THREE.Vector3; axis: THREE.Vector3; r: number; long?: { x: number; z: number }; fall: number; speed: number; weight: number; most: number }

// ---- fences: a post, and three split rails to the next one
function fences(posts: Post[]) {
  const r = dice(91), group = new THREE.Group()
  const log = (rad: number, long: number, sides = 7) => {
    const g = new THREE.CylinderGeometry(rad * (0.8 + r() * 0.15), rad * (1 + r() * 0.12), long, sides, 3), p = g.getAttribute('position') as THREE.BufferAttribute, a = r() * 9, b = r() * 9
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / long; p.setX(i, p.getX(i) + Math.sin(y * 4 + a) * rad * 0.28); p.setZ(i, p.getZ(i) + Math.sin(y * 5 + b) * rad * 0.24) }
    g.computeVertexNormals()
    return g
  }
  const variants = Array.from({ length: 5 }, () => {
    const parts = [log(0.068, 1.55).rotateX((r() - 0.5) * 0.1).rotateZ((r() - 0.5) * 0.12).translate(0, 0.42, 0)]
    // the rails are 1 long here and get their real length from the place where they are put
    ;[0.34, 0.68, 1.02].forEach((y, k) => { if (r() < 0.05) return; const g = log(0.046, 1, 6).rotateX(Math.PI / 2 + (r() - 0.5) * 0.02); parts.push(g.scale(1, 1, 1.13).translate((k % 2 ? 1 : -1) * 0.085, y + (r() - 0.5) * 0.07, 0.5)) })
    return join(parts)
  })
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 }), u = uv(), id = varying(hash(own().add(77))), along = noise(vec2(u.x.mul(1.1).add(id.mul(7)), u.y.mul(0.09).add(id.mul(3)))), wide = noise(vec2(u.x.mul(0.25).add(id), u.y.mul(0.35).add(id.mul(5))))
  // old wood turns silver, with dark splits, and stays brown where the rain does not reach
  const split = smoothstep(0.72, 0.8, along.w), wood = mix(vec3(0.30, 0.275, 0.24), vec3(0.19, 0.125, 0.075), smoothstep(0.4, 0.75, wide.y.add(id.sub(0.5).mul(0.3)))).mul(along.z.mul(0.7).add(0.6)).mul(split.mul(-0.7).add(1))
  m.colorNode = snowed(damp(mix(wood, vec3(0.13, 0.14, 0.055), smoothstep(0.62, 0.85, wide.x).mul(normalWorldGeometry.y.max(0)).mul(0.55))), normalWorldGeometry.y, along.x)
  m.normalNode = toView(normalWorldGeometry.add(vec3(along.x.sub(0.5), 0, along.y.sub(0.5)).mul(0.9)).normalize()); m.mrtNode = still
  const list: { v: number; m: THREE.Matrix4; a: THREE.Vector3; b: THREE.Vector3 }[] = []
  for (const [key, s] of [['lineL', 1], ['lineR', -1]] as const) for (let i = 0; i < marks.length; i++) {
    const p = marks[i], q = marks[hop(i, 1)]
    if (p[key] !== 1 || q === p) continue
    const spot = (o: Mark) => { const x = o.x + o.dz * OUT * s, z = o.z - o.dx * OUT * s; return new THREE.Vector3(x, height(x, z), z) }, a = spot(p), b = q[key] === 1 ? spot(q) : a.clone().add(new THREE.Vector3(p.dx * 0.12, 0, p.dz * 0.12)), side = new THREE.Vector3(p.dz * s, 0, -p.dx * s)
    // two metres at a time, or four where the ground is even, would be too regular
    const f = b.clone().sub(a)
    list.push({ v: Math.floor(r() * variants.length), m: new THREE.Matrix4().makeBasis(side, UP.clone().multiplyScalar(0.94 + r() * 0.12), f).setPosition(a), a, b })
  }
  variants.forEach((g, v) => {
    const mine = list.filter((l) => l.v === v)
    if (!mine.length) return
    const mesh = new Crowd(g, m, mine.map((l) => l.m), 360)
    mine.forEach((l, i) => { posts.push({ mesh, i, x: l.a.x, z: l.a.z, from: l.m, foot: l.a, axis: new THREE.Vector3(), r: 0.1, long: { x: l.b.x, z: l.b.z }, fall: 0, speed: 0, weight: 0.018, most: 1.5 }) })
    group.add(mesh.mesh)
  })
  return group
}

// ---- stones: a few shapes, used for the walls and for the boulders on the slopes
function stone(seed: number, detail: number, block: number) {
  const r = dice(seed), g0 = new THREE.IcosahedronGeometry(1, detail), p0 = g0.getAttribute('position'), key = new Map<string, number>(), pos: number[] = [], index: number[] = [], v = new THREE.Vector3(), cut = Array.from({ length: 7 }, () => ({ n: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), d: 0.72 + r() * 0.22 }))
  const w = [r() * 9, r() * 9, r() * 9]
  for (let i = 0; i < p0.count; i++) {
    v.fromBufferAttribute(p0, i); const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`
    let at = key.get(k)
    if (at === undefined) {
      at = pos.length / 3; key.set(k, at)
      // between a ball and a brick, with a few corners knocked off
      const box = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)); v.multiplyScalar(1 + (1 / box - 1) * block)
      for (const c of cut) { const o = v.dot(c.n) - c.d * (1 + block * 0.35); if (o > 0) v.addScaledVector(c.n, -o * 0.85) }
      v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 5 + w[0]) * Math.sin(v.y * 6 + w[1]) + 0.04 * Math.sin(v.z * 7 + w[2]))
      pos.push(v.x, v.y, v.z)
    }
    index.push(at)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals()
  return g
}
function stoneLook(size: number, own: () => N = () => instanceIndex) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.93, metalness: 0 }), rockD = picture('rock_d', 'colour'), rockN = picture('rock_n'), id = varying(hash(own().add(9))), id2 = varying(hash(own().add(4009)))
  const n = normalWorldGeometry, a = n.abs(), w = positionWorld, q = select(a.y.greaterThan(a.x.max(a.z)), w.xz, select(a.x.greaterThan(a.z), w.zy, w.xy)).div(size).add(id.mul(9)), c = grey(texture(rockD, q).rgb), n1 = noise(w.xz.add(w.y).div(1.3).add(id)), fine = noise(q.mul(0.8))
  const base = mix(mix(vec3(0.33, 0.315, 0.285), vec3(0.20, 0.195, 0.19), id), vec3(0.34, 0.27, 0.19), step(0.78, id2).mul(0.7)).mul(c.mul(2.7).add(0.35))
  // lichen in pale and orange spots, moss on top
  const spots = mix(base, vec3(0.42, 0.42, 0.34), smoothstep(0.66, 0.74, fine.z).mul(0.5)), rust = mix(spots, vec3(0.42, 0.24, 0.05), smoothstep(0.74, 0.8, fine.x).mul(0.45)), moss = mix(rust, vec3(0.075, 0.095, 0.022).mul(fine.w.add(0.5)), smoothstep(0.52, 0.75, n1.y.mul(0.7).add(n.y.mul(0.4))).mul(0.8))
  m.colorNode = snowed(damp(moss), n.y, n1.z)
  const t = texture(rockN, q).xy.mul(2).sub(1)
  m.normalNode = toView(n.add(select(a.y.greaterThan(a.x.max(a.z)), vec3(t.x, 0, t.y.negate()), select(a.x.greaterThan(a.z), vec3(0, t.y, t.x), vec3(t.x, t.y, 0))).mul(0.7)).normalize()); m.mrtNode = still
  return m
}

/** A wall is laid from single stones: big ones at the bottom, a row on edge along the top. */
function walls(solid: { x: number; z: number; r: number }[]) {
  const r = dice(17), group = new THREE.Group(), shapes = Array.from({ length: 5 }, (_, i) => stone(40 + i, 2, 0.93)), rough = Array.from({ length: 5 }, (_, i) => stone(40 + i, 1, 0.93)), plain = Array.from({ length: 5 }, (_, i) => stone(40 + i, 0, 0.9)), look = stoneLook(1.1)
  const pieces: { list: THREE.Matrix4[]; x: number; z: number }[] = [], q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), core: number[] = [], coreI: number[] = []
  for (const [key, s] of [['lineL', 1], ['lineR', -1]] as const) for (let i = 0; i < marks.length; i++) {
    const p = marks[i], o = marks[hop(i, 1)]
    if (p[key] !== 2 || o[key] !== 2 || o === p) continue
    let piece = pieces.at(-1)
    if (!piece || Math.hypot(piece.x - p.x - p.dz * OUT * s, piece.z - p.z + p.dx * OUT * s) > 9) { piece = { list: [], x: p.x + p.dz * OUT * s + p.dx * 9, z: p.z - p.dx * OUT * s + p.dz * 9 }; pieces.push(piece) }
    const yaw = Math.atan2(p.dx, p.dz), ax = p.x + p.dz * OUT * s, az = p.z - p.dx * OUT * s, bx = o.x + o.dz * OUT * s, bz = o.z - o.dx * OUT * s, long = Math.hypot(bx - ax, bz - az)
    let y = -0.12
    for (let row = 0; row < 5; row++) {
      const cap = row === 4, tall = cap ? 0.22 : 0.27 - row * 0.022, deep = 0.30 - row * 0.022
      for (const face of cap ? [0] : [-1, 1]) for (let d = r() * 0.12; d < long; ) {
        const w = cap ? 0.09 + r() * 0.09 : 0.22 + r() * 0.26 * (1.1 - row * 0.12), t = (d + w / 2) / long, x = ax + (bx - ax) * t + p.dz * face * deep * 0.52, z = az + (bz - az) * t - p.dx * face * deep * 0.52
        // here and there a stone has fallen
        const gone = row > 2 && r() < 0.05
        if (!gone) { e.set((r() - 0.5) * 0.12, yaw + (r() - 0.5) * 0.14, (r() - 0.5) * (cap ? 0.4 : 0.1), 'YXZ'); piece.list.push(new THREE.Matrix4().compose(at.set(x, height(x, z) + y + tall * (0.5 + (r() - 0.5) * 0.12), z), q.setFromEuler(e), size.set(cap ? 0.24 + r() * 0.04 : deep * (0.56 + r() * 0.1), tall * 0.56 * (0.95 + r() * 0.12), w * 0.55))) }
        else if (r() < 0.7) { const f = r() < 0.5 ? 1 : -1, k = 0.5 + r() * 0.5, fx = x + p.dz * f * k, fz = z - p.dx * f * k; e.set(r() * 6, r() * 6, r() * 6); piece.list.push(new THREE.Matrix4().compose(at.set(fx, height(fx, fz) + 0.05, fz), q.setFromEuler(e), size.set(0.13, 0.11, 0.15))) }
        d += w * 0.99
      }
      y += tall * 0.97
    }
    // a dark core, so that no daylight comes through the gaps
    const n = core.length / 3
    for (const [cx, cz] of [[ax, az], [bx, bz]]) for (const f of [-0.13, 0.13]) { const x = cx + p.dz * f, z = cz - p.dx * f, h = height(x, z); core.push(x, h - 0.3, z, x, h + 0.82, z) }
    coreI.push(n, n + 4, n + 1, n + 1, n + 4, n + 5, n + 2, n + 3, n + 6, n + 3, n + 7, n + 6, n + 1, n + 5, n + 3, n + 3, n + 5, n + 7)
  }
  void solid
  const near: { a: THREE.InstancedMesh; b: THREE.InstancedMesh; c: THREE.InstancedMesh; x: number; z: number }[] = []
  pieces.forEach((p, k) => { const make = (g: THREE.BufferGeometry) => { const m = new THREE.InstancedMesh(g, look, p.list.length); p.list.forEach((q2, i) => m.setMatrixAt(i, q2)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; group.add(m); return m }; const c = make(plain[k % 5]); c.castShadow = false; near.push({ a: make(shapes[k % 5]), b: make(rough[k % 5]), c, x: p.x, z: p.z }) })
  const g = new THREE.BufferGeometry(), dark = new THREE.MeshStandardNodeMaterial({ roughness: 1, side: THREE.DoubleSide })
  g.setAttribute('position', new THREE.Float32BufferAttribute(core, 3)); g.setIndex(coreI); g.computeVertexNormals()
  dark.colorNode = mix(vec3(0.05, 0.046, 0.04), vec3(0.19, 0.18, 0.165), smoothstep(110, 220, positionWorld.distance(T.cameraPosition))); dark.mrtNode = still
  const inner = new THREE.Mesh(g, dark); inner.frustumCulled = false; inner.receiveShadow = inner.castShadow = true; group.add(inner)
  return { group, update(x: number, z: number) { for (const n of near) { const d = Math.hypot(n.x - x, n.z - z); n.a.visible = d < P.wall[0]; n.b.visible = d >= P.wall[0] && d < P.wall[1]; n.c.visible = d >= P.wall[1] && d < P.wall[2] } } }
}

function boulders(solid: { x: number; z: number; r: number }[]) {
  const r = dice(29), group = new THREE.Group(), look = stoneLook(2.6, own), lists: THREE.Matrix4[][] = [[], [], [], []], q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3()
  const lay = (x: number, z: number, big: number) => {
    const c = onRoad(x, z), t = flat(x, z)
    if (quay(x, z, big)) return
    if (t && t.d < 0.5 + big) return
    if (c && (c.far < HALF + 1.6 + big || ((c.off > 0 ? c.m.lineL : c.m.lineR) && Math.abs(c.far - OUT) < 0.9 + big))) return
    q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.5, r() * 6.283, (r() - 0.5) * 0.5)); size.set(big * (0.8 + r() * 0.5), big * (0.55 + r() * 0.35), big * (0.8 + r() * 0.5))
    lists[Math.floor(r() * 4)].push(new THREE.Matrix4().compose(at.set(x, height(x, z) + size.y * (0.1 + r() * 0.35), z), q, size))
    if (big > 0.33) solid.push({ x, z, r: big * 0.85 })
  }
  const q0 = (x: number, z: number, b: number) => { q.setFromEuler(new THREE.Euler(r() * 0.4, r() * 6.283, r() * 0.4)); lists[Math.floor(r() * 4)].push(new THREE.Matrix4().compose(at.set(x, height(x, z) + b * 0.35, z), q, size.set(b, b * 0.85, b))); solid.push({ x, z, r: b * 0.9 }) }
  const { x0, z0, nx, nz, step: st } = NET
  // on the mountain slopes in groups, and along the water
  for (let i = 0; i < 14000; i++) {
    const x = x0 + 70 + r() * ((nx - 1) * st - 140), z = z0 + 70 + r() * ((nz - 1) * st - 140), s = shore(x, z), y = landHeight(x, z), k = s < 6 ? (s > -5 ? 0.75 : 0) : ramp(30, 70, y) * ramp(0.12, 0.45, steep(x, z)) * 0.5
    if (r() > k) continue
    const big = 0.16 + r() ** 3 * (s < 6 ? 0.75 : 1.25)
    lay(x, z, big)
    for (let n = Math.floor(r() * 5); n > 0; n--) { const a = r() * 6.283, d = big * (1 + r() * 2.2); lay(x + Math.cos(a) * d, z + Math.sin(a) * d, big * (0.2 + r() * 0.4)) }
  }
  // the side of the mountain track that falls away is marked with stones
  climb.forEach((p, i) => {
    if (i < 12 || i % 3 || i > climb.length - 9) return
    const q = climb[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = (q.z - p.z) / l, nz = -(q.x - p.x) / l
    for (const s of [1, -1]) { const x = p.x + nx * 3.35 * s, z = p.z + nz * 3.35 * s; if (landHeight(p.x + nx * 9 * s, p.z + nz * 9 * s) > p.y - 2.5) continue; const b = 0.34 + r() * 0.16; q0(x, z, b) }
  })
  // stones and blocks along the edge of the water, close together in some places
  for (let i = 0; i < 1500; i++) {
    const a = r() * 6.283, thick = Math.sin(a * 5 + 1) + Math.sin(a * 13) * 0.7 + Math.sin(a * 29) * 0.5
    if (r() > 0.18 + 0.55 * ramp(0.1, 1.2, thick)) continue
    let k = 1; for (let n = 0; n < 6; n++) { const s = shore(LAKE.x + Math.cos(a) * LAKE.wide * k, LAKE.z + Math.sin(a) * LAKE.long * k); k -= s / 300 }
    k += (r() - 0.55) * 0.028
    const x = LAKE.x + Math.cos(a) * LAKE.wide * k, z = LAKE.z + Math.sin(a) * LAKE.long * k, big = 0.12 + r() ** 3 * 0.95
    lay(x, z, big); for (let n = Math.floor(r() * 7); n > 0; n--) lay(x + (r() - 0.5) * 3.4, z + (r() - 0.5) * 3.4, big * (0.15 + r() * 0.4) + 0.04)
  }
  lists.forEach((l, k) => { if (l.length) group.add(new Crowd(stone(60 + k, P.boulder, 0.25), look, l, 420).mesh) })
  return group
}

// ---- signs
const CELLS = 4, PX = 256
type Sign = { cell: number; shape: 'tri' | 'round' | 'rect'; w: number; h: number; high: number }
function faces() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, RED = '#b3121c', WHITE = '#e9e8e2', BLACK = '#17181a'
  c.width = c.height = CELLS * PX
  const cell = (i: number, f: () => void) => { g.save(); g.translate((i % CELLS) * PX, Math.floor(i / CELLS) * PX); g.beginPath(); g.rect(0, 0, PX, PX); g.clip(); f(); g.restore() }
  const tri = (draw: () => void) => { g.fillStyle = RED; g.fillRect(0, 0, PX, PX); g.fillStyle = WHITE; g.beginPath(); g.moveTo(128, 62); g.lineTo(212, 212); g.lineTo(44, 212); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = WHITE; g.stroke(); g.fill(); g.strokeStyle = g.fillStyle = BLACK; g.lineCap = 'butt'; draw() }
  const line = (w: number, p: [number, number][], curve = false) => { g.lineWidth = w; g.beginPath(); g.moveTo(...p[0]); if (curve) g.bezierCurveTo(...p[1], ...p[2], ...p[3]); else for (const q of p.slice(1)) g.lineTo(...q); g.stroke() }
  const head = (x: number, y: number, a: number, k = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -20 * k); g.lineTo(16 * k, 10 * k); g.lineTo(-16 * k, 10 * k); g.closePath(); g.fill(); g.restore() }
  cell(0, () => tri(() => { line(17, [[140, 200], [140, 150], [136, 138], [112, 124]], true); head(104, 118, -1.0, 0.95) })) // bend to the left
  cell(1, () => tri(() => { line(17, [[116, 200], [116, 150], [120, 138], [144, 124]], true); head(152, 118, 1.0, 0.95) })) // bend to the right
  cell(2, () => tri(() => { line(15, [[122, 204], [96, 170], [160, 162], [134, 126]], true); head(130, 112, -0.35, 0.85) })) // winding
  cell(3, () => tri(() => { g.beginPath(); g.moveTo(70, 204); g.lineTo(70, 120); g.lineTo(96, 132); g.lineTo(104, 160); g.lineTo(128, 176); g.lineTo(136, 204); g.closePath(); g.fill(); for (const [x, y, r] of [[130, 142, 9], [150, 164, 8], [146, 194, 10], [172, 198, 8]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() } })) // falling stones
  cell(4, () => tri(() => { g.beginPath(); g.moveTo(84, 160); g.quadraticCurveTo(104, 140, 134, 148); g.lineTo(152, 122); g.lineTo(166, 120); g.lineTo(172, 130); g.lineTo(156, 140); g.lineTo(150, 164); g.lineTo(166, 178); g.lineTo(158, 184); g.lineTo(138, 170); g.lineTo(108, 172); g.lineTo(82, 202); g.lineTo(74, 198); g.lineTo(92, 172); g.closePath(); g.fill(); line(5, [[154, 122], [148, 100], [140, 92]]); line(5, [[160, 120], [166, 100], [176, 94]]); line(4, [[150, 108], [138, 106]]); line(4, [[164, 108], [176, 108]]) })) // deer
  const limit = (i: number, s: string) => cell(i, () => { g.fillStyle = RED; g.fillRect(0, 0, PX, PX); g.fillStyle = WHITE; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.fill(); g.fillStyle = BLACK; g.font = '700 118px "Instrument Sans Variable", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, 136) })
  limit(5, '60'); limit(6, '80')
  cell(7, () => { g.fillStyle = WHITE; g.fillRect(0, 0, PX, PX); g.fillStyle = RED; for (const x of [18, 138]) { g.beginPath(); g.moveTo(x + 80, 0); g.lineTo(x + 20, 128); g.lineTo(x + 80, 256); g.lineTo(x + 30, 256); g.lineTo(x - 30, 128); g.lineTo(x + 30, 0); g.closePath(); g.fill() } }) // sharp bend to the left
  cell(8, () => { g.fillStyle = WHITE; g.fillRect(0, 0, PX, PX); g.fillStyle = RED; for (const x of [38, 158]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 60, 128); g.lineTo(x, 256); g.lineTo(x + 50, 256); g.lineTo(x + 110, 128); g.lineTo(x + 50, 0); g.closePath(); g.fill() } }) // to the right
  const plate = (i: number, back: string, front: string, a: string, b: string, big = 60) => cell(i, () => { g.fillStyle = back; g.fillRect(0, 0, PX, PX); g.strokeStyle = front; g.lineWidth = 7; g.strokeRect(12, 12, PX - 24, PX - 24); g.fillStyle = front; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.scale(0.62, 1); g.font = `650 ${big}px "Instrument Sans Variable", Arial, sans-serif`; g.fillText(a, 128 / 0.62, b ? 96 : 130); if (b) { g.font = '500 52px "Instrument Sans Variable", Arial, sans-serif'; g.fillText(b, 128 / 0.62, 176) } g.restore() })
  plate(9, '#5a3413', WHITE, 'High Pass', '108 m', 74); plate(10, '#d8b414', BLACK, 'Lake road', '2 km', 74)
  cell(11, () => { g.fillStyle = '#123f8c'; g.fillRect(0, 0, PX, PX); g.strokeStyle = WHITE; g.lineWidth = 8; g.strokeRect(12, 12, 232, 232); g.fillStyle = WHITE; g.font = '700 190px "Instrument Sans Variable", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 128, 140) })
  cell(12, () => { g.fillStyle = '#5a3413'; g.fillRect(0, 0, PX, PX); g.strokeStyle = WHITE; g.lineWidth = 8; g.strokeRect(12, 12, 232, 232); g.fillStyle = WHITE; for (let k = 0; k < 9; k++) { const a = Math.PI + (k / 8) * Math.PI; g.lineWidth = 9; g.beginPath(); g.moveTo(128 + Math.cos(a) * 38, 150 + Math.sin(a) * 38); g.lineTo(128 + Math.cos(a) * 88, 150 + Math.sin(a) * 88); g.stroke() } g.beginPath(); g.arc(128, 166, 14, 0, 7); g.fill() }) // a view
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
function plateShape(s: Sign) {
  const o = new THREE.Shape(), arc = (x: number, y: number, r: number, a: number, b: number) => o.absarc(x, y, r, a, b, false)
  if (s.shape === 'round') o.absarc(0, 0, s.w / 2, 0, Math.PI * 2, false)
  else if (s.shape === 'tri') { const h = s.w * 0.866, r = 0.04, p = [[-s.w / 2 + r * 1.7, -h / 2 + r], [s.w / 2 - r * 1.7, -h / 2 + r], [0, h / 2 - r * 2]]; arc(p[0][0], p[0][1], r, Math.PI * (7 / 6), Math.PI * 1.5); arc(p[1][0], p[1][1], r, -Math.PI / 2, Math.PI / 6); arc(p[2][0], p[2][1], r, Math.PI / 6, Math.PI * (5 / 6)) }
  else { const r = 0.03, x = s.w / 2 - r, y = s.h / 2 - r; arc(x, -y, r, -Math.PI / 2, 0); arc(x, y, r, 0, Math.PI / 2); arc(-x, y, r, Math.PI / 2, Math.PI); arc(-x, -y, r, Math.PI, Math.PI * 1.5) }
  const front = new THREE.ShapeGeometry(o, 24), p = front.getAttribute('position'), n = p.count, high = s.shape === 'tri' ? s.w * 0.866 : s.h, f = 0.012, uvs: number[] = [], pos: number[] = [], nor: number[] = [], index: number[] = [], cx = s.cell % CELLS, cy = Math.floor(s.cell / CELLS)
  // the front looks along -z, towards those who come; behind it is grey metal, which is marked by u above 2
  for (const side of [0, 1]) for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i); pos.push(-x, y, side ? f : -f); nor.push(0, 0, side ? 1 : -1); const u = x / s.w + 0.5, v = s.shape === 'tri' ? (y / high + 0.5) * 0.76 + 0.12 : y / high + 0.5; if (side) uvs.push(3, 3); else uvs.push((cx + 0.02 + u * 0.96) / CELLS, 1 - (cy + 1 - (0.02 + v * 0.96)) / CELLS) }
  const ix = front.index!
  for (let k = 0; k < ix.count; k += 3) { const [a, b, c2] = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)]; index.push(a, b, c2, a + n, c2 + n, b + n) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index)
  return g.translate(0, s.high, -0.045)
}
function signs(posts: Post[]) {
  const group = new THREE.Group(), map = faces(), T0 = (cell: number): Sign => ({ cell, shape: 'tri', w: 0.92, h: 0.8, high: 2.0 }), R0 = (cell: number): Sign => ({ cell, shape: 'round', w: 0.68, h: 0.68, high: 2.0 })
  const kinds: Record<string, Sign[]> = { left: [T0(0)], right: [T0(1)], wind: [T0(2)], rocks: [T0(3)], deer: [T0(4)], sixty: [R0(5)], eighty: [R0(6)], hardL: [{ cell: 7, shape: 'rect', w: 0.62, h: 0.62, high: 1.05 }], hardR: [{ cell: 8, shape: 'rect', w: 0.62, h: 0.62, high: 1.05 }], pass: [{ cell: 9, shape: 'rect', w: 1.25, h: 0.62, high: 1.95 }], lake: [{ cell: 10, shape: 'rect', w: 1.25, h: 0.55, high: 1.95 }], view: [{ cell: 12, shape: 'rect', w: 0.62, h: 0.62, high: 2.05 }, { cell: 11, shape: 'rect', w: 0.62, h: 0.62, high: 1.38 }] }
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.45, side: THREE.DoubleSide }), u = uv(), metal = step(1.5, u.x), dirt = noise(positionWorld.xz.add(positionWorld.y.mul(1.3)).div(1.1)), old = smoothstep(0.55, 0.85, dirt.y).mul(0.3)
  m.colorNode = snowed(mix(texture(map, u).rgb.mul(0.8), vec3(0.30, 0.31, 0.32).mul(dirt.z.mul(0.3).add(0.8)), metal).mul(old.oneMinus()).add(vec3(0.05, 0.042, 0.03).mul(old)), normalWorldGeometry.y, dirt.x); m.metalnessNode = metal.mul(0.7); m.mrtNode = still
  const put = new Map<string, THREE.Matrix4[]>()
  /** `s` 1 is for those who drive on with the numbers of the road, -1 for those who come the other way. */
  const at = (kind: string, i: number, s: number, turn = 0, out = EDGE + 0.75) => {
    const k = i < COUNT ? ((Math.round(i) % COUNT) + COUNT) % COUNT : Math.min(marks.length - 1, Math.round(i)), p = marks[k], o = -s * out
    if (s > 0 ? p.right : p.left) return
    const x = p.x + p.dz * o, z = p.z - p.dx * o, l = put.get(kind) ?? []
    if (meets(k, x, z, 0.6)) return
    l.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02 * Math.sin(k), Math.atan2(p.dx, p.dz) + (s < 0 ? Math.PI : 0) + 0.06 * Math.sin(k * 3) + turn, 0.03 * Math.cos(k * 2), 'YXZ')), new THREE.Vector3(1, 1, 1))); put.set(kind, l)
  }
  // a warning before each sharp bend, and arrows in it
  let last = -99, lastBack = -99
  marks.forEach((p, i) => {
    const sharp = Math.abs(p.bend) > 1 / 62, before = Math.abs(marks[hop(i, -1)].bend) > 1 / 62, after = Math.abs(marks[hop(i, 1)].bend) > 1 / 62, left = p.bend > 0
    if (sharp && !before && i - last > 45) { at(left ? 'left' : 'right', hop(i, -30), 1); last = i }
    if (sharp && !after && i - lastBack > 45) { at(left ? 'right' : 'left', hop(i, 30), -1); lastBack = i }
    if (sharp && i % 7 === 0) { // on the outside of the bend, seen from both sides
      at(left ? 'hardL' : 'hardR', i, left ? 1 : -1, left ? 0.35 : Math.PI + -0.35, EDGE + 0.55); at(left ? 'hardR' : 'hardL', i, left ? 1 : -1, left ? Math.PI - 0.35 : 0.35, EDGE + 0.62)
    }
  })
  const start = (part: string) => marks.findIndex((p) => p.part === part)
  at('eighty', start('fields') + 6, 1); at('deer', start('fields') + 60, 1); at('deer', start('climb') - 30, -1); at('sixty', start('climb') - 12, 1); at('wind', start('climb') - 40, 1); at('rocks', start('climb') + 90, 1); at('rocks', start('pass') + 20, 1); at('pass', start('pass') - 24, 1); at('pass', start('down') + 6, -1); at('wind', start('shore') + 14, -1); { const forks = marks.flatMap((p, i) => p.mouth && !marks[hop(i, -1)].mouth ? [i] : []).concat(marks.flatMap((p, i) => p.mouth && !marks[hop(i, 1)].mouth ? [i] : [])); at('lake', forks[0] - 28, 1); at('lake', Math.max(...forks) + 30, -1) } at('sixty', start('shore') + 30, 1); at('eighty', 40, 1); at('sixty', 60, -1); at('view', start('pass') - 9, 1)
  for (const [kind, l] of put) {
    const list = kinds[kind], top = Math.max(...list.map((q) => q.high + (q.shape === 'tri' ? 0.4 : q.h / 2))) + 0.03, pole = new THREE.CylinderGeometry(0.03, 0.03, top + 0.4, 10).translate(0, top / 2 - 0.2, 0), pu = pole.getAttribute('uv') as THREE.BufferAttribute
    for (let i = 0; i < pu.count; i++) pu.setXY(i, 3, 3)
    const parts = [pole, ...list.map(plateShape)]
    if (list[0].w > 1) parts.push(pole.clone().translate(0.42, 0, 0)), parts[0] = pole.clone().translate(-0.42, 0, 0)
    const mesh = new Crowd(join(parts), m, l, 420)
    l.forEach((q, i) => { const f = new THREE.Vector3().setFromMatrixPosition(q); posts.push({ mesh, i, x: f.x, z: f.z, from: q, foot: f, axis: new THREE.Vector3(), r: 0.06, fall: 0, speed: 0, weight: 0.03, most: 1.46 }) })
    group.add(mesh.mesh)
  }
  return group
}
void attribute; void float; void positionLocal; void normalLocal; void abs; void fract

export function buildRoadside() {
  const group = new THREE.Group(), posts: Post[] = [], solid: { x: number; z: number; r: number }[] = [], wall = walls(solid)
  group.add(fences(posts), wall.group, boulders(solid), signs(posts))
  const cells = new Map<number, Post[]>(), key = (x: number, z: number) => Math.floor(x / 8 + 500) * 2000 + Math.floor(z / 8 + 500), falling = new Set<Post>(), down = new Set<Post>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion()
  for (const p of posts) { const k = key(p.x, p.z), l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]) }
  const show = (p: Post) => { M.makeTranslation(-p.foot.x, -p.foot.y, -p.foot.z).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(Q.setFromAxisAngle(p.axis, p.fall))).premultiply(new THREE.Matrix4().makeTranslation(p.foot.x, p.foot.y, p.foot.z)).multiply(p.from); p.mesh.set(p.i, M) }
  return {
    group, solid,
    /** The car at (x, z), as a box that looks along (sin, cos) and moves by v. Gives back what was knocked over. */
    touch(x: number, z: number, sin: number, cos: number, vx: number, vz: number, dt: number) {
      const hit: Post[] = [], pace = Math.hypot(vx, vz)
      if (pace > 0.5) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cells.get(key(x + i * 8, z + j * 8)) ?? []) {
        if (p.speed || p.fall) continue
        const inside = (px: number, pz: number) => { const dx = px - x, dz = pz - z; return Math.abs(dx * cos - dz * sin) < 1.0 + p.r && Math.abs(dx * sin + dz * cos) < 2.25 + p.r }
        if (!inside(p.x, p.z) && !(p.long && [0.25, 0.5, 0.75].some((t) => inside(p.x + (p.long!.x - p.x) * t, p.z + (p.long!.z - p.z) * t)))) continue
        // it goes over the way the car pushes; a piece of fence falls to one side of its line
        let ax = vx / pace, az = vz / pace
        if (p.long) { const lx = p.long.x - p.x, lz = p.long.z - p.z, l = Math.hypot(lx, lz) || 1, s = Math.sign(ax * -lz + az * lx) || 1; ax = (-lz / l) * s; az = (lx / l) * s }
        p.axis.set(az, 0, -ax); p.speed = 1.2 + pace * 0.28; falling.add(p); down.add(p); hit.push(p)
      }
      for (const p of falling) {
        p.speed += 7 * Math.sin(Math.max(0.1, p.fall)) * dt; p.fall += p.speed * dt
        if (p.fall >= p.most) { p.fall = p.most; if (p.speed > 1.5) p.speed *= -0.18; else { p.speed = 0; falling.delete(p) } }
        show(p)
      }
      return hit
    },
    /** Puts everything upright again. */
    mend() { for (const p of down) { p.fall = p.speed = 0; show(p) } down.clear(); falling.clear() },
    update(cam: THREE.Vector3) { wall.update(cam.x, cam.z) },
  }
}
