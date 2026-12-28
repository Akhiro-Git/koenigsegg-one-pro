/** The places along the way: a wooden house by the lake with flowers on its balcony, a jetty with boats, and a stop high on the mountain. */
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { BASE, damp, jobs, light, noise, picture, snowed, still, T } from './kit'
import { COUNT, dice, height, HOUSE, JETTY, landHeight, marks, shore, SHOP, VIEW, VILLAGE, woods } from './world'
const { attribute, vec2, vec3, vec4, float, texture, positionWorld, normalWorldGeometry, mix, smoothstep, uv, step } = T

type V3 = [number, number, number]
type Solid = { x: number; z: number; r: number }
const M4 = THREE.Matrix4
export const move = (x: number, y: number, z: number) => new M4().makeTranslation(x, y, z), turn = (x: number, y: number, z: number) => new M4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
export const hold = (o: { x: number; z: number; yaw: number }, y: number) => move(o.x, y, o.z).multiply(turn(0, o.yaw, 0))

/** Collects many small parts of one material into one piece. */
export class Bag {
  pos: number[] = []; nor: number[] = []; uvs: number[] = []; tint: number[] = []; index: number[] = []
  r: () => number
  constructor(seed: number) { this.r = dice(seed) }
  put(g: THREE.BufferGeometry, m: THREE.Matrix4, c: V3) {
    const n = this.pos.length / 3, h = g.clone().applyMatrix4(m), i = h.index, p = h.getAttribute('position'), u = h.getAttribute('uv')
    for (const v of p.array) this.pos.push(v)
    for (const v of h.getAttribute('normal').array) this.nor.push(v)
    for (let k = 0; k < p.count; k++) { this.uvs.push(u ? u.getX(k) : 0, u ? u.getY(k) : 0); this.tint.push(...c) }
    if (i) for (const v of i.array) this.index.push(n + v); else for (let k = 0; k < p.count; k++) this.index.push(n + k)
  }
  /** A block with its middle at (x, y, z). The grain runs along its longest side; `whole` keeps the picture in place over the block. */
  box(m: THREE.Matrix4, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: V3 = [1, 1, 1], rot?: THREE.Matrix4, whole = 0) {
    const g = new THREE.BoxGeometry(sx, sy, sz), p = g.getAttribute('position'), q = g.getAttribute('normal'), u = g.getAttribute('uv') as THREE.BufferAttribute, s = [sx, sy, sz], big = s.indexOf(Math.max(...s)), o = this.r() * 7, w = Math.floor(this.r() * 13) / 13
    for (let i = 0; i < p.count; i++) {
      const at = [p.getX(i), p.getY(i), p.getZ(i)], n = [Math.abs(q.getX(i)), Math.abs(q.getY(i)), Math.abs(q.getZ(i))], ax = [0, 1, 2].filter((k) => n[k] < 0.5)
      if (whole) { const up = ax.includes(1) ? 1 : 2, al = ax.find((k) => k !== up)!; u.setXY(i, at[al] / whole, at[up] / whole) }
      else { const al = ax.includes(big) ? big : ax[0], cr = ax.find((k) => k !== al)!; u.setXY(i, (al === big ? at[al] / 1.9 : at[al] * 0.1) + o, w + 0.038 + (at[cr] / Math.max(0.01, s[cr])) * 0.066) }
    }
    const t = move(x, y, z); if (rot) t.multiply(rot)
    this.put(g, m.clone().multiply(t), c)
  }
  rod(m: THREE.Matrix4, a: V3, b: V3, r0: number, r1 = r0, c: V3 = [1, 1, 1], sides = 8) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, sides, 1), u = g.getAttribute('uv') as THREE.BufferAttribute, o = this.r() * 5
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * l / 1.9 + o, u.getX(i) * 0.12 + o)
    this.put(g, m.clone().multiply(new M4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))), c)
  }
  mesh(mat: THREE.Material, shadow = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 3)); g.setIndex(this.index)
    const o = new THREE.Mesh(g, mat); o.castShadow = shadow; o.receiveShadow = true
    return o
  }
}

const tint = attribute('aTint', 'vec3'), up = normalWorldGeometry.y
export function wooden(name: string, rough: number, base: V3, deep: number) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), d = texture(picture(name + '_d', 'colour'), uv()), n = noise(positionWorld.xz.add(positionWorld.y.mul(vec2(0.7, 1.3))).div(2.3))
  m.colorNode = snowed(damp(d.rgb.mul(vec3(...base)).mul(tint).mul(n.x.mul(0.35).add(0.82)), float(0.3)), up, n.y)
  m.normalNode = T.normalMap(texture(picture(name + '_n'), uv()), vec2(deep, deep)); m.roughnessNode = float(rough).sub(light.wet.mul(0.25)); m.mrtNode = still
  return m
}
export function plain(rough: number, metal = 0) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: metal, roughness: rough }), n = noise(positionWorld.xz.add(positionWorld.y.mul(1.7)).div(0.9))
  m.colorNode = snowed(damp(tint.mul(n.y.mul(0.3).add(0.85)), float(0.2)), up, n.x); m.mrtNode = still
  return m
}

const PINE: V3 = [1, 1, 1], TRIM: V3 = [0.66, 0.5, 0.36], BEAM: V3 = [0.86, 0.76, 0.62]
const FLOWERS: V3[] = [[0.62, 0.02, 0.02], [0.68, 0.05, 0.03], [0.72, 0.36, 0.02], [0.66, 0.10, 0.22], [0.7, 0.62, 0.55]]

function house(solid: Solid[]) {
  const g = new THREE.Group(), H = hold(HOUSE, HOUSE.y), I = new M4(), pine = new Bag(5), white = new Bag(6), roof = new Bag(7), glass = new Bag(8), odd = new Bag(9), deck = new Bag(10), r = dice(77)
  // the front looks along +z. White walls below, wood above
  const W = 4.5, F = 3.5, B = -7.5, MID = (F + B) / 2, LONG = F - B, LOW = 2.65, TOP = 5.2, SLOPE = Math.tan(0.39)
  // the ground floor is the workshop, so the walls stand round an empty room, with a gate at the front and at the back
  const G = SHOP.gate / 2, GH = SHOP.tall, low = LOW + 0.7, my = (LOW - 0.7) / 2
  for (const s of [-1, 1]) {
    white.box(I, s * (W - 0.1), my, MID, 0.2, low, LONG, [1, 1, 1], undefined, 1.6); pine.box(I, s * (W + 0.05), (LOW + TOP) / 2, MID, 0.14, TOP - LOW, LONG + 0.24, PINE, undefined, 2.6)
    odd.box(I, s * (W - 0.12), -0.06, MID, 0.3, 0.62, LONG + 0.06, [0.24, 0.23, 0.215])
  }
  for (const [z, o] of [[F, 1], [B, -1]] as const) {
    for (const s of [-1, 1]) { white.box(I, s * (G + W) / 2, my, z - o * 0.1, W - G, low, 0.2, [1, 1, 1], undefined, 1.6); odd.box(I, s * (G + 0.05 + W) / 2, -0.06, z - o * 0.12, W - G - 0.05, 0.62, 0.3, [0.24, 0.23, 0.215]); pine.box(I, s * (G + 0.03), GH / 2, z, 0.14, GH, 0.3, TRIM) }
    white.box(I, 0, (GH + LOW) / 2, z - o * 0.1, G * 2, LOW - GH, 0.2, [1, 1, 1], undefined, 1.6); pine.box(I, 0, GH + 0.05, z, G * 2 + 0.3, 0.16, 0.3, TRIM)
    pine.box(I, 0, (LOW + TOP) / 2, z + o * 0.05, W * 2 + 0.24, TOP - LOW, 0.14, PINE, undefined, 2.6)
    // two leaves of upright boards, folded out on their hinges
    for (const s of [-1, 1]) {
      const P = move(s * (G + 0.12), 0.06, z + o * 0.16).multiply(turn(0, o * s * 0.07, 0))
      for (let i = 0; i < 9; i++) { const v = 0.9 + r() * 0.25; pine.box(P, 0, (GH - 0.1) / 2, o * (0.1 + i * 0.193), 0.045, GH - 0.1, 0.187, [0.62 * v, 0.44 * v, 0.29 * v]) }
      for (const y of [0.28, GH - 0.42]) { pine.box(P, -s * 0.045, y, o * 0.87, 0.045, 0.14, 1.7, BEAM); odd.box(P, s * 0.03, y, o * 0.42, 0.02, 0.05, 0.8, [0.03, 0.03, 0.032]) }
      odd.box(P, s * 0.05, GH / 2, o * 1.66, 0.05, 0.24, 0.03, [0.03, 0.03, 0.032])
    }
  }
  const RIDGE = TOP + (W + 0.12) * SLOPE
  for (const [z, s] of [[F + 0.12, 1], [B - 0.12, -1]] as const) {
    const t = new THREE.BufferGeometry(), w = (W + 0.12) * s, y0 = TOP, k = 2.6
    t.setAttribute('position', new THREE.Float32BufferAttribute([-w, y0, z, w, y0, z, 0, RIDGE, z], 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, s, 0, 0, s, 0, 0, s], 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute([y0 / k, -w / k, y0 / k, w / k, RIDGE / k, 0], 2))
    pine.put(t, I, PINE); pine.box(I, 0, TOP, z + 0.02 * s, W * 2 + 0.3, 0.2, 0.1, BEAM)
  }
  // the ends of the logs stand out at the corners
  for (const x of [-1, 1]) for (const z of [F + 0.12, B - 0.12]) for (let y = LOW + 0.1, i = 0; y < TOP - 0.05; y += 0.2, i++) { const o = z > 0 ? 1 : -1; if (i % 2) pine.box(I, x * (W + 0.22), y, z - o * 0.1, 0.24, 0.185, 0.17, BEAM); else pine.box(I, x * (W + 0.02), y, z + o * 0.1, 0.17, 0.185, 0.24, BEAM) }
  // the roof reaches far over the walls
  const EAVE = W + 1.25, ZF = F + 1.95, ZB = B - 1.1, lay = RIDGE + 0.2, len = Math.hypot(EAVE, EAVE * SLOPE), ang = Math.atan(SLOPE)
  for (const s of [-1, 1]) {
    pine.box(I, s * EAVE / 2, lay - (EAVE * SLOPE) / 2 - 0.05, (ZF + ZB) / 2, len, 0.05, ZF - ZB, BEAM, turn(0, 0, -s * ang), 2.6)
    for (let z = ZB + 0.3; z < ZF - 0.2; z += 0.92) pine.box(I, s * (W + 0.45), lay - (W + 0.45) * SLOPE - 0.16, z, 1.5, 0.17, 0.12, BEAM, turn(0, 0, -s * ang))
    // the boards along the edge of the gable, with a second, narrower one on top
    for (const [z, o] of [[ZF, 1], [ZB, -1]] as const) { pine.box(I, s * EAVE / 2, lay - (EAVE * SLOPE) / 2 - 0.13, z, len + 0.06, 0.3, 0.055, PINE, turn(0, 0, -s * ang)); pine.box(I, s * EAVE / 2, lay - (EAVE * SLOPE) / 2 - 0.02, z + o * 0.04, len + 0.08, 0.11, 0.04, TRIM, turn(0, 0, -s * ang)) }
    odd.rod(I, [s * (EAVE + 0.06), lay - EAVE * SLOPE - 0.1, ZB], [s * (EAVE + 0.06), lay - EAVE * SLOPE - 0.1, ZF], 0.075, 0.075, [0.055, 0.045, 0.04], 10)
    const gy = lay - EAVE * SLOPE - 0.12; odd.rod(I, [s * EAVE, gy, F - 0.4], [s * (W + 0.2), gy - 0.55, F - 0.4], 0.045, 0.045, [0.055, 0.045, 0.04]); odd.rod(I, [s * (W + 0.2), gy - 0.52, F - 0.4], [s * (W + 0.2), 0.1, F - 0.4], 0.045, 0.045, [0.055, 0.045, 0.04])
    // tiles, one by one
    const cols = Math.round((ZF - ZB + 0.1) / 0.3), rows = Math.round((len + 0.1) / 0.37), cw = (ZF - ZB + 0.1) / cols, rh = (len + 0.1) / rows, ca = Math.cos(ang), sa = Math.sin(ang)
    const N = 5, shape = (t: number) => 0.048 * Math.sin(Math.min(1, t / 0.68) * Math.PI) - 0.02 * Math.sin(Math.max(0, (t - 0.68) / 0.32) * Math.PI)
    for (let c = 0; c < cols; c++) for (let q = 0; q < rows; q++) {
      const v = 0.72 + r() * 0.5, tone: V3 = r() < 0.08 ? [0.19 * v, 0.10 * v, 0.07 * v] : [0.125 * v, 0.073 * v, 0.052 * v], n = roof.pos.length / 3, lift = (r() - 0.5) * 0.008
      for (let i = 0; i <= N; i++) {
        const t = i / N, z = ZB - 0.05 + (c + t) * cw, h = shape(t), dh = (shape(t + 0.01) - shape(t - 0.01)) / 0.02 / cw
        for (const [d, y] of [[q * rh, h + 0.012], [(q + 1) * rh + 0.02, h + 0.05 + lift], [(q + 1) * rh + 0.02, h + 0.018]] as const) {
          roof.pos.push(s * (d * ca + y * sa), lay - d * sa + y * ca, z)
          const lip = y === h + 0.018, nn = new THREE.Vector3(lip ? s * ca : s * sa, lip ? -sa : ca, -dh).normalize(); roof.nor.push(nn.x, nn.y, nn.z); roof.uvs.push(z, d); const k = lip ? 0.35 : 1; roof.tint.push(tone[0] * k, tone[1] * k, tone[2] * k)
        }
      }
      for (let i = 0; i < N; i++) { const a = n + i * 3, b = a + 3; for (const [e, f] of [[0, 1], [1, 2]]) if (s > 0) roof.index.push(a + e, b + e, a + f, a + f, b + e, b + f); else roof.index.push(a + e, a + f, b + e, a + f, b + f, b + e) }
    }
  }
  for (let z = ZB; z < ZF; z += 0.4) roof.rod(I, [0, lay + 0.0, z - 0.02], [0, lay + 0.012, z + 0.42], 0.12, 0.105, [0.12, 0.07, 0.05], 10)
  for (const x of [-W - 0.02, -2.4, 0, 2.4, W + 0.02]) { const y = lay - Math.abs(x) * SLOPE - 0.24; pine.box(I, x, y, (ZF + ZB) / 2 - 0.12, 0.2, 0.26, ZF - ZB - 0.36, BEAM); if (x) for (const k of [0, 1, 2]) odd.box(I, x, y - 0.18 - k * 0.09, ZF - 0.1, 0.13 - k * 0.035, 0.1, 0.03, [0.72, 0.7, 0.64], k ? turn(0, 0, Math.PI / 4) : undefined) }
  // the braces that carry the roof over the balcony
  for (const x of [-W - 0.02, W + 0.02]) pine.box(I, x, lay - Math.abs(x) * SLOPE - 0.72, F + 0.75, 0.14, 0.16, 1.45, BEAM, turn(-0.72, 0, 0))
  // the chimney
  white.box(I, 1.7, 7.0, -4.2, 0.72, 2.2, 0.72, [1, 1, 1], undefined, 1.6); odd.box(I, 1.7, 8.14, -4.2, 0.9, 0.09, 0.9, [0.2, 0.19, 0.18]); odd.box(I, 1.7, 8.48, -4.2, 0.86, 0.05, 0.86, [0.045, 0.042, 0.04]); for (const a of [-1, 1]) for (const b of [-1, 1]) odd.box(I, 1.7 + a * 0.32, 8.3, -4.2 + b * 0.32, 0.05, 0.32, 0.05, [0.045, 0.042, 0.04])

  /** A window on the wall that looks along `a`, `out` from the middle of the house. */
  const window = (a: number, out: number, x: number, y: number, w: number, h: number, across: number, down: number, sill = true) => {
    const P = move(0, 0, MID).multiply(turn(0, a, 0)).multiply(move(x, y, out)), t = 0.095, on = r() < 0.55 ? 1 : 0
    for (const s of [-1, 1]) { pine.box(P, s * (w / 2), 0, 0.03, t, h + t, 0.13, TRIM); pine.box(P, 0, s * (h / 2), 0.03, w + t, t, 0.13, TRIM) }
    for (let i = 1; i < across; i++) pine.box(P, (i / across - 0.5) * w, 0, 0.025, i * 2 === across || across === 3 ? 0.085 : 0.04, h, 0.07, TRIM)
    for (let i = 1; i < down; i++) pine.box(P, 0, (i / down - 0.5) * h, 0.02, w, 0.035, 0.05, TRIM)
    if (sill) odd.box(P, 0, -h / 2 - 0.07, 0.09, w + 0.26, 0.04, 0.2, [0.32, 0.31, 0.29])
    glass.put(new THREE.PlaneGeometry(w, h), P.clone().multiply(move(0, 0, 0.012)), [on, w, h])
  }
  window(0, F - MID, 3.15, 1.4, 1.7, 1.4, 2, 2); window(0, F - MID + 0.12, 0, 3.86, 1.7, 2.0, 2, 3, false)
  for (const x of [-2.95, 2.95]) window(0, F - MID + 0.12, x, 4.0, 1.0, 1.15, 2, 2, false)
  window(0, F - MID + 0.12, 0, 6.05, 0.8, 0.62, 2, 1, false)
  for (const s of [-1, 1]) for (const z of [-3.4, 0, 3.4]) { if (!(s < 0 && !z)) window(s * Math.PI / 2, W, z, 1.5, 1.0, 1.1, 2, 2); window(s * Math.PI / 2, W + 0.12, z, 3.95, 1.0, 1.15, 2, 2, false) }
  for (const x of [-2.6, 0, 2.6]) { if (x) window(Math.PI, LONG / 2, x * 1.21, 1.5, 1.0, 1.1, 2, 2); window(Math.PI, LONG / 2 + 0.12, x, 3.95, 1.0, 1.15, 2, 2, false) }
  // the front door, of boards, with a small pane
  pine.box(I, -3.2, 1.12, F + 0.03, 1.16, 2.26, 0.1, TRIM); for (let i = 0; i < 6; i++) pine.box(I, -3.2 + (i - 2.5) * 0.165, 1.08, F + 0.09, 0.155, 2.05, 0.04, [0.46, 0.3, 0.19]); glass.put(new THREE.PlaneGeometry(0.34, 0.42), move(-3.2, 1.62, F + 0.115), [1, 0.34, 0.42]); odd.rod(I, [-2.8, 1.05, F + 0.16], [-2.8, 1.2, F + 0.16], 0.013, 0.013, [0.3, 0.28, 0.24]); odd.box(I, -3.2, 0.06, F + 0.5, 1.3, 0.18, 0.9, [0.3, 0.29, 0.27])

  // the balcony with its carved boards
  const BZ = F + 1.45, BY = LOW + 0.03, BX = W + 0.32
  pine.box(I, 0, BY, F + 0.75, BX * 2 + 0.1, 0.09, 1.5, BEAM, undefined, 2.6)
  for (let x = -BX + 0.2; x < BX; x += (BX * 2 - 0.4) / 6 - 1e-6) { pine.box(I, x, BY - 0.15, F + 0.68, 0.17, 0.2, 1.5, BEAM); pine.box(I, x, BY - 0.31, F + 0.4, 0.15, 0.14, 0.85, BEAM) }
  const board = (() => { const s = new THREE.Shape(), pts: [number, number][] = [[0.046, 0], [0.046, 0.12], [0.026, 0.2], [0.052, 0.31], [0.052, 0.42], [0.022, 0.52], [0.046, 0.64], [0.046, 0.8]]; s.moveTo(-0.046, 0); s.lineTo(...pts[0]); s.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p))); s.lineTo(-0.046, 0.8); s.splineThru(pts.slice(0, -1).reverse().map((p) => new THREE.Vector2(-p[0], p[1]))); const e = new THREE.ExtrudeGeometry(s, { depth: 0.028, bevelEnabled: false, curveSegments: 3 }), u = e.getAttribute('uv') as THREE.BufferAttribute, p = e.getAttribute('position'); for (let i = 0; i < u.count; i++) u.setXY(i, p.getY(i) / 1.9, 0.3 + p.getX(i) * 0.6); return e })()
  const rail = (a: V3, b: V3) => {
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]), P = move(...a).multiply(turn(0, Math.atan2(-(b[2] - a[2]), b[0] - a[0]), 0)), n = Math.round(d / 0.118)
    for (let i = 0; i < n; i++) { const v = 0.86 + r() * 0.2; pine.put(board, P.clone().multiply(move((i + 0.5) * d / n, 0.14, -0.014)), [v, v * 0.96, v * 0.9]) }
    pine.box(P, d / 2, 0.17, 0, d, 0.09, 0.1, BEAM); pine.box(P, d / 2, 0.98, 0, d + 0.1, 0.075, 0.17, BEAM)
  }
  rail([-BX, BY, BZ], [BX, BY, BZ]); rail([-BX, BY, F + 0.15], [-BX, BY, BZ]); rail([BX, BY, BZ], [BX, BY, F + 0.15])
  for (const x of [-BX, -BX / 3, BX / 3, BX]) pine.box(I, x, BY + 0.52, BZ, 0.12, 1.02, 0.12, BEAM)
  // boxes full of flowers, hanging over the edge
  const petal = new THREE.IcosahedronGeometry(1, 0), leaf = new THREE.PlaneGeometry(1, 1)
  const bed = (P: THREE.Matrix4, w: number, many: number) => {
    pine.box(P, 0, 0, 0, w, 0.19, 0.2, BEAM)
    const main = Math.floor(r() * 4)
    for (let i = 0; i < many; i++) {
      const x = (r() - 0.5) * w * 1.04, a = r() * 1.0, out = Math.sin(a * 2.2) * 0.2, y = 0.1 + Math.cos(a * 2.6) * 0.17 * (0.85 + 0.25 * Math.sin(x * 7 + main)), z = 0.03 + out + (r() - 0.5) * 0.05, green = r() < 0.52, k = 0.6 + r() * 0.6
      if (green) odd.put(leaf, P.clone().multiply(move(x, y - 0.02, z - 0.01)).multiply(turn(r() * 6, r() * 6, r() * 6)).multiply(new M4().makeScale(0.05, 0.055, 1)), [0.045 * k, 0.105 * k, 0.022 * k])
      else { const c = FLOWERS[r() < 0.72 ? main : Math.floor(r() * 5)], s = 0.014 + r() * 0.016; odd.put(petal, P.clone().multiply(move(x, y, z + 0.015)).multiply(turn(r() * 6, r() * 6, 0)).multiply(new M4().makeScale(s, s * 0.7, s)), [c[0] * k, c[1] * k, c[2] * k]) }
    }
  }
  for (let i = 0; i < 5; i++) if (i !== 2) bed(move((i - 2) * 1.94, BY + 0.93, BZ + 0.2), 1.6, 620)
  bed(move(3.15, 0.5, F + 0.3), 1.5, 420)
  for (const s of [-1, 1]) for (const z of [-3.4, 0, 3.4]) bed(move(0, 0, MID).multiply(turn(0, s * Math.PI / 2, 0)).multiply(move(z, 3.27, W + 0.28)), 1.05, 330)

  // the terrace at the side, with a closed sunshade
  for (let z = -4.2; z < 1.6; z += 0.148) { const v = 0.85 + r() * 0.35; deck.box(I, W + 1.75, 0.1, z, 3.4, 0.05, 0.138, [v, v, v]) }
  deck.box(I, W + 3.45, 0.0, -1.3, 0.05, 0.22, 5.85); for (const z of [-4.27, 1.66]) deck.box(I, W + 1.75, 0.0, z, 3.4, 0.22, 0.05)
  odd.rod(I, [7.5, 0.1, 0.9], [7.5, 2.7, 0.9], 0.024, 0.024, [0.35, 0.33, 0.3]); odd.rod(I, [7.5, 1.0, 0.9], [7.5, 2.62, 0.9], 0.13, 0.035, [0.022, 0.06, 0.045], 9); odd.rod(I, [7.5, 0.12, 0.9], [7.5, 0.2, 0.9], 0.27, 0.25, [0.2, 0.2, 0.19], 16)
  // firewood, dry under the roof
  for (let y = 0.1, q = 0; y < 1.35; y += 0.118, q++) for (let z = MID - 1.75 + (q % 2) * 0.068; z < MID + 1.75; z += 0.137) { const c = 0.8 + r() * 0.5, rad = 0.058 + r() * 0.012, x = -W - 0.05 - r() * 0.04; odd.rod(I, [x, y, z], [x - 0.33, y, z], rad, rad, r() < 0.3 ? [0.34 * c, 0.2 * c, 0.10 * c] : [0.15 * c, 0.10 * c, 0.065 * c], 7); odd.put(new THREE.CircleGeometry(rad, 7), move(x - 0.334, y, z).multiply(turn(0, -Math.PI / 2, 0)), [0.46 * c, 0.33 * c, 0.19 * c]) }

  const wall = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92 }), n = noise(positionWorld.xz.add(positionWorld.y.mul(vec2(1, 0.4))).div(3.1)), pd = texture(picture('plaster_d', 'colour'), uv())
  // a little dirt has splashed up from the ground
  wall.colorNode = snowed(damp(vec3(0.74, 0.725, 0.685).mul(pd.r.mul(0.35).add(0.88)).mul(n.x.mul(0.12).add(0.92)).mul(mix(vec3(0.68, 0.62, 0.54), vec3(1), smoothstep(HOUSE.y + 0.1, HOUSE.y + 0.75, positionWorld.y.add(n.y.sub(0.5).mul(0.6))))), float(0.12)), up, n.z); wall.normalNode = T.normalMap(texture(picture('plaster_n'), uv()), vec2(0.8, 0.8)); wall.mrtNode = still
  const tile = new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide }), moss = noise(uv().div(3.7)), fine = noise(uv().div(0.6))
  tile.colorNode = snowed(damp(mix(tint.mul(fine.w.mul(0.6).add(0.7)), vec3(0.16, 0.165, 0.12), smoothstep(0.6, 0.78, moss.y.mul(0.6).add(fine.z.mul(0.45))).mul(0.55)), float(0.35)), up, moss.x); tile.roughnessNode = float(0.72).sub(light.wet.mul(0.4)); tile.mrtNode = still
  const pane = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.04 }), u = uv(), lace = noise(vec2(u.x.mul(tint.y).mul(1.6), u.y.mul(0.05))), cloth = smoothstep(0.2, 0.27, u.x.sub(0.5).abs().add(u.y.sub(0.4).mul(0.12))).max(step(0.88, u.y)).mul(lace.w.mul(0.55).add(0.5)), indoors = mix(vec3(0.016, 0.014, 0.012), vec3(0.42, 0.40, 0.36), cloth)
  pane.colorNode = indoors; pane.emissiveNode = vec3(1, 0.56, 0.22).mul(cloth.mul(0.8).add(0.55)).mul(light.night).mul(tint.x).mul(0.9); pane.mrtNode = T.mrt({ velocity: (still as unknown as { get(s: string): unknown }).get('velocity'), albedo: vec4(T.diffuseColor.rgb, 0) })
  const colours = plain(0.8); colours.side = THREE.DoubleSide
  g.add(pine.mesh(wooden('pine', 0.62, [1.42, 1.16, 0.76], 0.9)), white.mesh(wall), roof.mesh(tile), glass.mesh(pane, false), odd.mesh(colours), deck.mesh(wooden('deck', 0.8, [1.7, 1.5, 1.3], 1.2)))
  g.applyMatrix4(H)
  const at = (x: number, z: number, rad: number) => { const p = new THREE.Vector3(x, 0, z).applyMatrix4(H); solid.push({ x: p.x, z: p.z, r: rad }) }
  at(6.4, -1.4, 0.9); at(7.5, 0.9, 0.2)
  return { group: g, frame: H }
}

// ---- boats
type Form = { long: number; beam: (t: number) => number; edge: (t: number) => number; keel: (t: number) => number; outer: V3; inner: V3; round: number }
function hull(b: Bag, f: Form) {
  const N = 40, K = 20
  for (const inside of [0, 1]) {
    const pos: number[] = [], index: number[] = [], sg = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p
    for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) {
      const t = (i / N) * 2 - 1, a = (j / K - 0.5) * Math.PI, w = Math.max(0.004, f.beam(t) - inside * 0.022), e = f.edge(t), k = f.keel(t) + inside * 0.03
      let y = e - (e - k) * Math.abs(Math.cos(a)) ** f.round
      if (inside) y = Math.max(y, Math.min(e - 0.02, 0.05))
      pos.push(w * sg(Math.sin(a), f.round), y, t * f.long / 2)
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j, c = a + K + 1; if (inside) index.push(a, a + 1, c, a + 1, c + 1, c); else index.push(a, c, a + 1, a + 1, c, c + 1) }
    if (f.beam(-1) > 0.1) { const s = pos.length / 3; for (let j = 0; j <= K; j++) pos.push(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2] + inside * 0.03); for (let j = 1; j < K; j++) if (inside) index.push(s, s + j + 1, s + j); else index.push(s, s + j, s + j + 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals()
    b.put(g, new M4(), inside ? f.inner : f.outer)
  }
  for (const s of [-1, 1]) { const p: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const t = (i / 24) * 2 - 1; p.push(new THREE.Vector3(s * (f.beam(t) - 0.008), f.edge(t), t * f.long / 2)) } b.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 48, 0.02, 6), new M4(), [0.42, 0.25, 0.11]) }
}
const WOOD: V3 = [0.40, 0.23, 0.10], I4 = new M4()
function canoe(colour: V3) {
  const b = new Bag(21), f: Form = { long: 4.9, beam: (t) => 0.45 * Math.max(0, 1 - Math.abs(t) ** 2.3) ** 0.85, edge: (t) => 0.27 + 0.23 * Math.abs(t) ** 5, keel: (t) => -0.09 + 0.34 * Math.abs(t) ** 14, outer: colour, inner: [0.44, 0.30, 0.16], round: 0.72 }
  hull(b, f)
  for (const t of [-0.55, 0.42]) { b.box(I4, 0, 0.21, t * 2.45, f.beam(t) * 2 - 0.03, 0.025, 0.26, WOOD) }
  for (const t of [-0.12, 0.72, -0.78]) b.box(I4, 0, 0.26, t * 2.45, f.beam(t) * 2 - 0.02, 0.025, 0.06, WOOD)
  for (let z = -2.1; z < 2.1; z += 0.13) { const w = f.beam(z / 2.45); if (w > 0.16) b.box(I4, 0, 0.056, z, Math.min(0.5, w * 1.2), 0.012, 0.05, [0.33, 0.2, 0.1]) }
  for (const [x, a] of [[0.12, 0.05], [-0.16, -0.08]]) { const m = move(x, 0.3, 0.1).multiply(turn(0.02, a, 0)); b.rod(m, [0, 0, -0.75], [0, 0, 0.45], 0.015, 0.015, [0.5, 0.33, 0.16]); b.put(new THREE.SphereGeometry(1, 10, 6).scale(0.085, 0.012, 0.26), m.clone().multiply(move(0, 0, 0.62)), [0.5, 0.33, 0.16]) }
  return b
}
function rowboat(outer: V3, stripe: V3) {
  const b = new Bag(22), f: Form = { long: 4.1, beam: (t) => 0.7 * (t > -0.1 ? Math.max(0, 1 - Math.max(0, (t + 0.1) / 1.1) ** 2.3) ** 0.8 : 1 - 0.32 * ((t + 0.1) / 0.9) ** 2), edge: (t) => 0.36 + 0.14 * Math.max(0, t) ** 2 + 0.05 * Math.min(0, t) ** 2, keel: (t) => -0.12 + 0.42 * Math.max(0, t) ** 9, outer, inner: [0.40, 0.26, 0.14], round: 0.62 }
  hull(b, f)
  for (const s of [-1, 1]) { const p: THREE.Vector3[] = []; for (let i = 0; i <= 20; i++) { const t = (i / 20) * 2 - 1; p.push(new THREE.Vector3(s * (f.beam(t) + 0.004), f.edge(t) - 0.075, t * f.long / 2)) } b.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.026, 6), I4, stripe) }
  for (const t of [-0.78, -0.12, 0.45]) b.box(I4, 0, 0.27, t * 2.05, f.beam(t) * 2 - 0.05, 0.035, t < -0.5 ? 0.42 : 0.25, WOOD)
  for (let x = -0.4; x <= 0.41; x += 0.115) b.box(I4, x, 0.062, -0.15, 0.1, 0.018, 2.9, [0.35, 0.23, 0.13])
  for (const s of [-1, 1]) { b.rod(I4, [s * 0.32, 0.35, -1.5], [s * 0.2, 0.39, 1.0], 0.022, 0.018, [0.52, 0.36, 0.19]); b.box(I4, s * 0.175, 0.395, 1.25, 0.13, 0.014, 0.52, [0.52, 0.36, 0.19]); b.rod(I4, [s * (f.beam(0) - 0.01), 0.36, 0], [s * (f.beam(0) - 0.01), 0.46, 0], 0.012, 0.012, [0.25, 0.25, 0.25]) }
  return b
}

function jetty(solid: Solid[]) {
  const g = new THREE.Group(), J = hold(JETTY, 0), deck = new Bag(31), odd = new Bag(32), r = dice(33), UPY = 0.62, END = 15.5
  const post = (x: number, z: number, top: number) => { const p = new THREE.Vector3(x, 0, z).applyMatrix4(J), y = Math.min(-0.2, landHeight(p.x, p.z)) - 0.5; deck.rod(J, [x, y, z], [x + (r() - 0.5) * 0.05, top, z + (r() - 0.5) * 0.05], 0.1, 0.085, [0.75, 0.72, 0.68], 10); solid.push({ x: p.x, z: p.z, r: 0.12 }) }
  const planks = (x0: number, x1: number, z0: number, z1: number) => { for (let z = z0; z < z1; z += 0.152) { const v = 0.75 + r() * 0.5; deck.box(J, (x0 + x1) / 2 + (r() - 0.5) * 0.05, UPY - 0.02 + (r() - 0.5) * 0.008, z, x1 - x0 + r() * 0.05, 0.042, 0.14, [v, v * 0.98, v * 0.95], turn((r() - 0.5) * 0.02, (r() - 0.5) * 0.02, 0)) } }
  planks(-0.85, 0.85, 0, END - 2.4); planks(-2.6, 2.6, END - 2.4, END)
  for (const x of [-0.62, 0.62]) deck.box(J, x, UPY - 0.13, END / 2, 0.12, 0.17, END); for (const x of [-2.3, 2.3]) deck.box(J, x, UPY - 0.13, END - 1.2, 0.12, 0.17, 2.5)
  for (let z = 1.6; z < END - 2.6; z += 2.45) { post(-0.93, z, UPY + (z > 5 ? 0.42 : 0.02)); post(0.93, z, UPY + 0.42); deck.box(J, 0, UPY - 0.28, z, 2.0, 0.14, 0.1) }
  for (const [x, z] of [[-2.68, END - 2.3], [2.68, END - 2.3], [-2.68, END], [2.68, END], [0, END + 0.06]]) post(x, z, UPY + 0.5)
  const colours = plain(0.75), wood = wooden('deck', 0.82, [1.9, 1.8, 1.7], 1.3), gloss = plain(0.24)
  const boats: { o: THREE.Object3D; x: number; z: number; yaw: number; seed: number }[] = []
  const float = (b: Bag, x: number, z: number, yaw: number, tie: V3, bow: number) => {
    const o = b.mesh(gloss); (o.material as THREE.Material).side = THREE.DoubleSide; o.applyMatrix4(J.clone().multiply(move(x, 0, z)).multiply(turn(0, yaw, 0))); g.add(o); boats.push({ o, x: o.position.x, z: o.position.z, yaw: JETTY.yaw + yaw, seed: boats.length * 2.1 })
    const from = new THREE.Vector3(0, 0.36, bow).applyMatrix4(move(x, 0, z).multiply(turn(0, yaw, 0))), to = new THREE.Vector3(...tie), mid = from.clone().add(to).multiplyScalar(0.5); mid.y = Math.min(from.y, to.y) - 0.18
    odd.put(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 14, 0.012, 5), J, [0.42, 0.36, 0.25]); odd.put(new THREE.TorusGeometry(0.105, 0.014, 5, 14).rotateX(Math.PI / 2), J.clone().multiply(move(...tie)), [0.42, 0.36, 0.25])
    for (const t of [-0.7, 0, 0.7]) { const p = new THREE.Vector3(0, 0, t * 2).applyMatrix4(o.matrix); solid.push({ x: p.x, z: p.z, r: 0.55 }) }
  }
  // the red canoe lies in the clear shallows, where everyone sees it
  float(canoe([0.52, 0.025, 0.018]), 1.72, 5.3, 0.1, [0.93, UPY + 0.3, 6.5], 2.2)
  float(rowboat([0.60, 0.585, 0.53], [0.03, 0.12, 0.17]), -1.85, 8.3, Math.PI - 0.07, [-0.93, UPY + 0.3, 6.5], 1.9)
  float(rowboat([0.045, 0.13, 0.095], [0.62, 0.58, 0.48]), 1.95, 10.2, -0.09, [0.93, UPY + 0.3, 11.4], 1.9)
  // a second canoe lies on the shore, bottom up, on two logs
  const dry = canoe([0.02, 0.09, 0.13]).mesh(gloss), dp = new THREE.Vector3(-4.6, 0, -2.6).applyMatrix4(J); dry.applyMatrix4(move(dp.x, height(dp.x, dp.z) + 0.55, dp.z).multiply(turn(0, JETTY.yaw + 0.55, Math.PI))); g.add(dry); solid.push({ x: dp.x, z: dp.z, r: 0.8 })
  for (const k of [-1.1, 1.1]) { const p = new THREE.Vector3(0, 0, k).applyMatrix4(turn(0, JETTY.yaw + 0.55, 0)), x = dp.x + p.x, z = dp.z + p.z, c = Math.cos(JETTY.yaw + 0.55), s = Math.sin(JETTY.yaw + 0.55), y = height(x, z) + 0.12; deck.rod(I4, [x - c * 0.6, y, z + s * 0.6], [x + c * 0.6, y, z - s * 0.6], 0.13, 0.12) }
  // a ring to throw, on the last post
  odd.put(new THREE.TorusGeometry(0.27, 0.06, 8, 24), J.clone().multiply(move(2.68, UPY + 0.22, END - 2.42)), [0.66, 0.13, 0.03])
  g.add(deck.mesh(wood), odd.mesh(colours))
  { const p = new THREE.Vector3(0, 0, 0.8).applyMatrix4(J); solid.push({ x: p.x, z: p.z, r: 0.8 }) }
  return { group: g, move(t: number) { for (const b of boats) { const a = t * 0.9 + b.seed; b.o.position.set(b.x + Math.sin(a * 0.31) * 0.05, Math.sin(a) * 0.012, b.z + Math.cos(a * 0.27) * 0.05); b.o.rotation.set(Math.sin(a * 0.83) * 0.007, b.yaw + Math.sin(a * 0.23) * 0.025, Math.sin(a * 1.21 + 1) * 0.022, 'YXZ') } } }
}

// ---- the stop on the mountain
/** A drawing of the whole valley for the board. */
function chart() {
  const c = document.createElement('canvas'), W = 1024, H = 640, g = c.getContext('2d')!, x0 = Math.min(...marks.map((m) => m.x)) - 260, x1 = Math.max(...marks.map((m) => m.x)) + 330, z0 = Math.min(...marks.map((m) => m.z)) - 60, z1 = Math.max(...marks.map((m) => m.z)) + 60
  c.width = W; c.height = H
  // seen from the stop, so west is up: across the board runs z, down it x
  const k = Math.min((W - 60) / (z1 - z0), (H - 120) / (x1 - x0)), ox = (W - (z1 - z0) * k) / 2, oy = 92, px = (z: number) => W - ox - (z - z0) * k, py = (x: number) => oy + (x - x0) * k
  g.fillStyle = '#e9e2cf'; g.fillRect(0, 0, W, H)
  const S = 4, img = (x: number, z: number) => { const y = landHeight(x, z), s = shore(x, z), l = landHeight(x + 6, z - 6) - y; if (s < 0) return '#7fb4c4'; const w = woods(x, z, y) > 0.35, v = Math.max(-26, Math.min(22, -l * 7)) + Math.min(24, y * 0.08); const [r, q, b] = w ? [150, 170, 118] : y > 210 ? [196, 188, 174] : [214, 200, 160]; return `rgb(${r + v | 0},${q + v | 0},${b + v | 0})` }
  for (let a = oy; a < H - 26; a += S) for (let b = 30; b < W - 30; b += S) { const x = x0 + (a - oy) / k, z = z0 + (W - ox - b) / k; if (Math.abs(z) > 1250) continue; g.fillStyle = img(x, z); g.fillRect(b, a, S, S) }
  const line = (w: number, s: string) => { g.lineWidth = w; g.strokeStyle = s; g.lineJoin = 'round'; g.beginPath(); marks.forEach((m, i) => { if (i === COUNT) g.closePath(); if (i && i !== COUNT) g.lineTo(px(m.z), py(m.x)); else g.moveTo(px(m.z), py(m.x)) }); g.stroke() }
  line(11, '#5b4a38'); line(6, '#f7efe0')
  const say = (t: string, x: number, z: number, size: number, col = '#3b2c1e') => { g.font = `600 ${size}px "Instrument Sans Variable", Arial, sans-serif`; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = 'rgba(240,232,214,.8)'; g.strokeText(t, px(z), py(x)); g.fillStyle = col; g.fillText(t, px(z), py(x)) }
  const top = marks.reduce((a, b) => (b.y > a.y ? b : a)); say('High Pass', top.x + 90, top.z, 26); if (VILLAGE) say('Village', 118, 135, 24); say('Lake', -322, -92, 34, '#23566b')
  g.fillStyle = '#c4161f'; g.beginPath(); g.arc(px(VIEW.z), py(VIEW.x), 13, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); say('You are here', VIEW.x + 62, VIEW.z, 28, '#a3121a')
  g.fillStyle = '#5a3413'; g.fillRect(0, 0, W, 72); g.fillStyle = '#f2ead8'; g.font = '700 42px "Instrument Sans Variable", Arial, sans-serif'; g.textAlign = 'left'; g.fillText('The valley from above', 30, 51); g.textAlign = 'right'; g.fillText(`${Math.round(VIEW.y)} m`, W - 30, 51)
  g.strokeStyle = '#5a3413'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
function lookout(solid: Solid[]) {
  const g = new THREE.Group(), V = hold(VIEW, VIEW.y), wood = new Bag(41), odd = new Bag(42), r = dice(43)
  const at = (a: number, d: number, y = 0): V3 => [Math.sin(a) * d, y, Math.cos(a) * d], firm = (a: number, d: number, rad: number) => { const p = new THREE.Vector3(...at(a, d)).applyMatrix4(V); solid.push({ x: p.x, z: p.z, r: rad }) }
  const R = VIEW.r - 0.55, N = 15, A = -1.08, E = 1.75
  for (let i = 0; i <= N; i++) {
    const a = A + ((E - A) * i) / N, p = at(a, R), v = 0.85 + r() * 0.25
    wood.rod(V, [p[0], -0.6, p[2]], [p[0], 1.08, p[2]], 0.085, 0.078, [v, v, v], 9)
    if (i < N) for (const y of [0.42, 0.9]) { const q = at(a + (E - A) / N, R); wood.rod(V, [p[0], y + (r() - 0.5) * 0.03, p[2]], [q[0], y + (r() - 0.5) * 0.03, q[2]], 0.055, 0.05, [v, v, v]) }
  }
  // benches that look into the valley
  for (const a of [-0.62, 0.55, 1.1]) {
    const P = V.clone().multiply(move(...at(a, R - 1.5))).multiply(turn(0, a, 0)), c = (): V3 => { const v = 1 + r() * 0.35; return [v, v * 0.92, v * 0.8] }
    for (const k of [-1, 0, 1]) wood.box(P, 0, 0.45, k * 0.145, 1.8, 0.045, 0.135, c())
    for (const y of [0.68, 0.84]) wood.box(P, 0, y, -0.25 - (y - 0.6) * 0.2, 1.8, 0.13, 0.04, c(), turn(-0.2, 0, 0))
    for (const s of [-0.7, 0.7]) { wood.box(P, s, 0.2, 0.0, 0.1, 0.45, 0.36, c()); wood.box(P, s, 0.62, -0.25, 0.08, 0.62, 0.07, c(), turn(-0.2, 0, 0)) }
    firm(a, R - 1.5, 0.45)
  }
  // the board with the map
  const P = V.clone().multiply(move(...at(0.83, R - 0.8))).multiply(turn(0, 0.83, 0)), slope = turn(0.62, Math.PI, 0)
  for (const s of [-0.72, 0.72]) wood.rod(P, [s, -0.5, 0.08], [s, 0.98, 0.08], 0.065, 0.06, [1, 1, 1], 9)
  wood.box(P, 0, 1.0, 0, 1.72, 0.05, 1.12, [1, 0.9, 0.8], turn(-0.62, 0, 0))
  const map = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.35 }); map.colorNode = snowed(texture(chart(), uv()).rgb.mul(0.8), up.mul(0.8), noise(positionWorld.xz).x); map.mrtNode = still
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), map); face.applyMatrix4(P.clone().multiply(move(0, 1.0, 0)).multiply(turn(-0.62, 0, 0)).multiply(move(0, 0.028, 0)).multiply(new M4().makeRotationY(Math.PI)).multiply(new M4().makeRotationX(-Math.PI / 2))); face.receiveShadow = true; void slope
  firm(0.83, R - 0.8, 0.6)
  // a telescope on a post
  { const Q = V.clone().multiply(move(...at(-0.92, R - 0.7))).multiply(turn(0, -0.6, 0)), blue: V3 = [0.05, 0.075, 0.095], grey: V3 = [0.3, 0.3, 0.29]
    odd.rod(Q, [0, 0, 0], [0, 0.04, 0], 0.2, 0.19, grey, 20); odd.rod(Q, [0, 0, 0], [0, 1.18, 0], 0.075, 0.06, blue, 14); odd.box(Q, 0, 1.24, 0, 0.13, 0.16, 0.2, blue); odd.rod(Q, [0, 1.42, -0.28], [0, 1.36, 0.34], 0.09, 0.115, blue, 18); odd.rod(Q, [0, 1.36, 0.34], [0, 1.354, 0.4], 0.122, 0.122, grey, 18); odd.rod(Q, [0, 1.42, -0.28], [0, 1.428, -0.36], 0.045, 0.05, [0.02, 0.02, 0.02], 14); odd.box(Q, 0.09, 1.24, 0, 0.03, 0.07, 0.05, grey); firm(-0.92, R - 0.7, 0.25) }
  // a heap of stones with a post that shows the way
  { const a = 2.02, d = R - 0.6; for (let y = 0, w = 0.55; y < 1.0; w -= 0.075, y += 0.15) for (let i = 0; i < Math.max(1, w * 13); i++) { const t = r() * 6.28, p = at(a, d), s = 0.12 + r() * 0.09, q = 0.75 + r() * 0.5; odd.put(new THREE.IcosahedronGeometry(1, 1), V.clone().multiply(move(p[0] + Math.sin(t) * w * r() ** 0.4, y + 0.05, p[2] + Math.cos(t) * w * r() ** 0.4)).multiply(turn(r(), r() * 6, r() * 0.5)).multiply(new M4().makeScale(s * 1.2, s * 0.6, s)), [0.25 * q, 0.24 * q, 0.22 * q]) } firm(a, d, 0.6) }
  g.add(wood.mesh(wooden('deck', 0.82, [1.9, 1.75, 1.6], 1.3)), odd.mesh(plain(0.5)), face)
  return { group: g, frame: V, firm, at }
}

export function buildPlaces() {
  const group = new THREE.Group(), solid: Solid[] = [], home = house(solid), pier = jetty(solid), stop = lookout(solid), load = new GLTFLoader()
  group.add(home.group, pier.group, stop.group)
  const fetch = (name: string, spots: THREE.Matrix4[]) => jobs.push(load.loadAsync(`${BASE}${name}.glb`).then((q) => {
    q.scene.updateMatrixWorld(true)
    q.scene.traverse((o) => {
      const s = o as THREE.Mesh
      if (!s.isMesh) return
      const a = s.material as THREE.MeshStandardMaterial, m = new THREE.MeshStandardNodeMaterial({ map: a.map, normalMap: a.normalMap, roughnessMap: a.roughnessMap, metalnessMap: a.metalnessMap, roughness: 1, metalness: a.metalnessMap ? 1 : 0, side: a.side }); m.mrtNode = still
      for (const p of spots) { const c = new THREE.Mesh(s.geometry, m); c.applyMatrix4(p.clone().multiply(s.matrixWorld)); c.castShadow = c.receiveShadow = true; group.add(c); far.push(c) }
    })
  }))
  const far: THREE.Object3D[] = []
  const table = (a: number, d: number, t: number) => { stop.firm(a, d, 1.0); return stop.frame.clone().multiply(move(...stop.at(a, d))).multiply(turn(0, t, 0)) }
  fetch('table', [table(1.75, 7.6, 0.5), table(2.5, 7.4, 1.2)]); fetch('terrace', [home.frame.clone().multiply(move(6.3, 0.125, -1.4)).multiply(turn(0, 0.5, 0))])
  // everything that does not move keeps its place for good
  group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false }); pier.group.children.forEach((o) => (o.matrixAutoUpdate = true)); group.updateMatrixWorld(true)
  const plainOnes: THREE.Mesh[] = []; group.traverse((o) => { const s = o as THREE.Mesh; if (s.isMesh && s.geometry.getAttribute('aTint')) plainOnes.push(s) })
  return {
    group, solid, plain: plainOnes,
    update(cam: THREE.Vector3, t: number) {
      const near = (x: number, z: number, d: number) => Math.hypot(cam.x - x, cam.z - z) < d
      pier.group.visible = near(JETTY.x, JETTY.z, 620); stop.group.visible = near(VIEW.x, VIEW.z, 520); for (const o of far) o.visible = near(o.position.x, o.position.z, 260)
      if (pier.group.visible) pier.move(t)
    },
  }
}
