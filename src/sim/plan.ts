/**
 * The map of the district. Metres; x is to the left when driving along +z, and traffic keeps to the right.
 * Streets are straight lines. Where they cross, junctions appear, and the spaces between them become blocks with a kerb around them.
 */
import { inTown, openGround, openWall, TOWN } from './land'
export { inTown }
export type P = [number, number]
export type Post = { x: number; z: number; r: number }
export const KERB = 0.14, WALK = 4.4, KERBSTONE = 0.28
export const AVENUE = 9.4, WIDE = 6.5, STREET = 5.2, LANE = 3.6

/** A bent street, as short straight pieces through the given points. */
const bent = (half: number, ...pts: P[]) => pts.slice(1).map((b, i) => ({ a: pts[i], b, half }))
const straight = (half: number, a: P, b: P) => [{ a, b, half }]
const LINES: { a: P; b: P; half: number; stub?: boolean }[] = [
  // away from the mountain, towards the hills by the sea
  ...straight(AVENUE, [-90, -60], [-90, 400]), ...straight(STREET, [70, -60], [70, 400]),
  ...bent(STREET, [230, -60], [230, 100], [239, 138], [243, 176], [239, 214], [230, 250], [230, 400]),
  ...straight(WIDE, [400, -60], [400, 400]),
  // across
  ...straight(AVENUE, [-90, -60], [400, -60]),
  ...straight(STREET, [-90, 100], [230, 100]), ...bent(STREET, [230, 100], [278, 106], [322, 107], [362, 102], [400, 92]),
  ...straight(STREET, [-90, 250], [230, 250]), ...bent(STREET, [230, 250], [276, 257], [320, 268], [362, 284], [400, 300]),
  ...straight(WIDE, [-90, 400], [400, 400]),
  ...straight(LANE, [70, 325], [230, 325]), ...straight(LANE, [150, 250], [150, 325]),
  ...straight(WIDE, [-90, -60], [70, 100]), ...straight(WIDE, [70, 100], [230, 250]),
  // the first metres of the roads that leave the town
  ...([[[-90, -60], [-90, -82], AVENUE], [[-90, 400], [-116, 400], WIDE], [[400, -60], [465, -60], WIDE], [[400, 400], [400, 440], WIDE], [[230, -60], [230, -82], STREET]] as [P, P, number][]).map(([a, b, half]) => ({ a, b, half, stub: true })),
]

/** The underpass: the avenue at z = -60 dives below the street at x = 230. */
export const TUNNEL = { z: -60, half: 7.6, from: 92, down: 172, up: 298, to: 378, deep: 6.2, high: 5.1 }

export type Node = { x: number; z: number; arms: { edge: Edge; out: P; cut: number }[]; under: boolean; signals: boolean }
export type Edge = { a: Node; b: Node; half: number; long: number; dir: P; tunnel: boolean; /** a way out of the town */ stub: boolean }
export type Block = { corners: P[]; halves: number[]; kerb: P[]; r: number; core: P[]; house: P[]; sides: boolean[]; bend: boolean[]; park: boolean; fronts: boolean[]; box: [number, number, number, number] }

const nodes: Node[] = [], edges: Edge[] = []
const nodeAt = (x: number, z: number) => {
  let n = nodes.find((n) => Math.hypot(n.x - x, n.z - z) < 1.5)
  if (!n) nodes.push((n = { x, z, arms: [], under: x === 230 && z === -60, signals: false }))
  return n
}
const crossing = (p: { a: P; b: P }, q: { a: P; b: P }): P | undefined => {
  const rx = p.b[0] - p.a[0], rz = p.b[1] - p.a[1], sx = q.b[0] - q.a[0], sz = q.b[1] - q.a[1], d = rx * sz - rz * sx
  if (Math.abs(d) < 1e-6) return
  const t = ((q.a[0] - p.a[0]) * sz - (q.a[1] - p.a[1]) * sx) / d, u = ((q.a[0] - p.a[0]) * rz - (q.a[1] - p.a[1]) * rx) / d
  if (t > -0.001 && t < 1.001 && u > -0.001 && u < 1.001) return [p.a[0] + rx * t, p.a[1] + rz * t]
}
for (const l of LINES) {
  const long = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]), on: { t: number; n: Node }[] = []
  for (const p of [l.a, l.b, ...LINES.filter((o) => o !== l).map((o) => crossing(l, o)).filter((p) => p !== undefined)]) {
    const n = nodeAt(...p), t = ((n.x - l.a[0]) * (l.b[0] - l.a[0]) + (n.z - l.a[1]) * (l.b[1] - l.a[1])) / long
    if (!on.some((o) => o.n === n)) on.push({ t, n })
  }
  on.sort((p, q) => p.t - q.t)
  for (let i = 1; i < on.length; i++) {
    const a = on[i - 1].n, b = on[i].n, len = Math.hypot(b.x - a.x, b.z - a.z), dir: P = [(b.x - a.x) / len, (b.z - a.z) / len]
    const e: Edge = { a, b, half: l.half, long: len, dir, tunnel: !l.stub && a.z === TUNNEL.z && b.z === TUNNEL.z && a.x >= 70, stub: !!l.stub }
    edges.push(e)
    a.arms.push({ edge: e, out: dir, cut: 0 }); b.arms.push({ edge: e, out: [-dir[0], -dir[1]], cut: 0 })
  }
}
const turnOf = (p: P) => Math.atan2(p[1], p[0]), cross = (p: P, q: P) => p[0] * q[1] - p[1] * q[0]
for (const n of nodes) n.arms.sort((p, q) => turnOf(p.out) - turnOf(q.out))

/** Moves every side of a polygon that runs anticlockwise (x, z) inwards. */
function inset(c: P[], by: number[]): P[] {
  return c.map((p, i) => {
    const a = c[(i + c.length - 1) % c.length], b = c[(i + 1) % c.length], w0 = by[(i + c.length - 1) % c.length], w1 = by[i]
    const l0 = Math.hypot(p[0] - a[0], p[1] - a[1]), l1 = Math.hypot(b[0] - p[0], b[1] - p[1]), d0: P = [(p[0] - a[0]) / l0, (p[1] - a[1]) / l0], d1: P = [(b[0] - p[0]) / l1, (b[1] - p[1]) / l1]
    const n0: P = [-d0[1], d0[0]], n1: P = [-d1[1], d1[0]], k = cross(d0, d1)
    if (Math.abs(k) < 1e-6) return [p[0] + n0[0] * w0, p[1] + n0[1] * w0] as P
    const s = ((p[0] + n1[0] * w1 - p[0] - n0[0] * w0) * d1[1] - (p[1] + n1[1] * w1 - p[1] - n0[1] * w0) * d1[0]) / k
    return [p[0] + n0[0] * w0 + d0[0] * s, p[1] + n0[1] * w0 + d0[1] * s] as P
  })
}
const PARKS: P[] = [[-20, 40], [140, 200], [-108, 100], [100, -76], [340, -76]] // a point inside every park
export const within = (c: P[], x: number, z: number) => { let odd = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i][1] > z !== c[j][1] > z && x < ((c[j][0] - c[i][0]) * (z - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) odd = !odd; return odd }
/** The nearest side of an outline: how far it is (below 0 inside), and the way out. */
export function side(c: P[], x: number, z: number) {
  let far = 1e18, nx = 0, nz = 0, ex = 0, ez = 0
  for (let i = 0; i < c.length; i++) {
    const p = c[i], q = c[(i + 1) % c.length], ax = q[0] - p[0], az = q[1] - p[1], l2 = ax * ax + az * az, t = Math.max(0, Math.min(1, ((x - p[0]) * ax + (z - p[1]) * az) / l2)), dx = x - p[0] - ax * t, dz = z - p[1] - az * t, f = dx * dx + dz * dz
    if (f < far) { far = f; const l = Math.sqrt(l2); nx = az / l; nz = -ax / l; ex = dx; ez = dz }
  }
  const d = Math.sqrt(far)
  if (within(c, x, z)) return { d: -d, nx, nz }
  return d > 1e-4 ? { d, nx: ex / d, nz: ez / d } : { d, nx, nz }
}
export const blocks: Block[] = []
function addBlock(corners: P[], halves: number[], fronts = halves.map(() => true)) {
  const r = Math.min(...halves) < 4 ? 3 : 7.5, kerb = inset(corners, halves), all = (v: number) => corners.map(() => v)
  const xs = kerb.map((p) => p[0]), zs = kerb.map((p) => p[1])
  // the houses at a crossing have their corner cut off, and where a street only bends they follow the bend
  const square = inset(kerb, all(WALK)), house: P[] = [], sides: boolean[] = [], bend: boolean[] = [], n = corners.length
  square.forEach((p, i) => {
    const a = square[(i + n - 1) % n], b = square[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), sharp = cross([p[0] - a[0], p[1] - a[1]], [b[0] - p[0], b[1] - p[1]]) / la / lb, was = (i + n - 1) % n
    bend.push(Math.abs(sharp) < 0.45)
    if (sharp > 0.6 && fronts[was] && fronts[i] && r > 4 && la > 14 && lb > 14) { const c = 3.7; house.push([p[0] + ((a[0] - p[0]) / la) * c, p[1] + ((a[1] - p[1]) / la) * c]); sides.push(true); house.push([p[0] + ((b[0] - p[0]) / lb) * c, p[1] + ((b[1] - p[1]) / lb) * c]); sides.push(fronts[i]) } else { house.push(p); sides.push(fronts[i]) }
  })
  blocks.push({ corners, halves, kerb, r, core: inset(kerb, all(r)), house, sides, bend, park: PARKS.some(([x, z]) => within(corners, x, z)), fronts, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] })
}
// walks round every space between the streets
const seen = new Set<string>()
for (const start of nodes) for (const arm of start.arms) {
  const pts: P[] = [], halves: number[] = []
  let n = start, a = arm, i = 0
  for (; i < 60; i++) {
    const id = `${nodes.indexOf(n)}:${n.arms.indexOf(a)}`
    if (seen.has(id)) break
    seen.add(id)
    pts.push([n.x, n.z]); halves.push(a.edge.half)
    const to = a.edge.a === n ? a.edge.b : a.edge.a, back = to.arms.findIndex((q) => q.edge === a.edge)
    n = to; a = to.arms[(back + to.arms.length - 1) % to.arms.length]
  }
  if (pts.length < 3) continue
  let area = 0
  pts.forEach((p, k) => { area += cross(p, pts[(k + 1) % pts.length]) / 2 })
  if (area < 0) continue // the outside
  // corners where the kerb runs straight on are not corners
  const keep = pts.map((p, k) => { const q = pts[(k + pts.length - 1) % pts.length], s = pts[(k + 1) % pts.length]; return Math.abs(cross([p[0] - q[0], p[1] - q[1]], [s[0] - p[0], s[1] - p[1]])) / Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.hypot(s[0] - p[0], s[1] - p[1]) > 0.01 })
  addBlock(pts.filter((_, k) => keep[k]), halves.filter((_, k) => keep[k]))
}
// houses close the town towards the sea hills and the test track
addBlock([[400, -40], [460, -40], [460, 400], [400, 400]], [0, 0, 0, WIDE], [true, false, false, true])
addBlock([[-116, 400], [360, 400], [360, 460], [-116, 460]], [WIDE, 0, 0, 0], [true, false, false, true])
// green strips towards the lake and the mountain
addBlock([[-116, -82], [-90, -82], [-90, 400], [-116, 400]], [0, AVENUE, WIDE, 0], [false, true, false, false])
addBlock([[-90, -82], [230, -82], [230, -60], [-90, -60]], [0, STREET, AVENUE, AVENUE], [false, true, true, true])
addBlock([[230, -82], [465, -82], [465, -60], [230, -60]], [0, 0, AVENUE, STREET], [false, false, true, true])

/** How far (x, z) is outside the kerb of a block. Below 0 it stands on the pavement. */
const outside = (b: Block, x: number, z: number) => side(b.core, x, z).d - b.r
const CELL = 24, cells = new Map<number, Block[]>(), cellOf = (x: number, z: number) => Math.floor(x / CELL + 500) * 1000 + Math.floor(z / CELL + 500)
for (const b of blocks) for (let x = b.box[0] - 2; x < b.box[2] + CELL + 2; x += CELL) for (let z = b.box[1] - 2; z < b.box[3] + CELL + 2; z += CELL) { const k = cellOf(x, z), l = cells.get(k); if (!l) cells.set(k, [b]); else if (!l.includes(b)) l.push(b) }
const NONE: Block[] = []
export const near = (x: number, z: number) => cells.get(cellOf(x, z)) ?? NONE

/** The road through the underpass, from 0 at street level to -deep. */
export const dive = (x: number) => {
  const T = TUNNEL, s = (a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  return -T.deep * Math.min(s(T.from, T.down), 1 - s(T.up, T.to))
}
export const groundAt = (x: number, z: number, y = 0) => {
  if (Math.abs(z - TUNNEL.z) < TUNNEL.half && x > TUNNEL.from && x < TUNNEL.to && (y < -2.2 || x < TUNNEL.down || x > TUNNEL.up)) return dive(x)
  if (!inTown(x, z)) return openGround(x, z).y
  for (const b of near(x, z)) { const d = outside(b, x, z); if (d < 0.08) return KERB * Math.max(0, Math.min(1, 0.5 - d / 0.16)) }
  return 0
}
/** A street is never quite flat. A few millimetres, which the springs feel and the eye does not see. */
const bumps = (x: number, z: number) => 0.0028 * Math.sin(x * 0.9 + z * 0.61) * Math.sin(z * 0.83 - x * 0.35) + 0.0016 * Math.sin(z * 2.9 + Math.sin(x * 1.7) * 2) + 0.0009 * Math.sin(z * 7.3 + x * 4.1)
// the same noise as in the materials, so that the puddles that can be seen are the ones that the tyres meet
const fract = (v: number) => v - Math.floor(v)
const h2 = (x: number, z: number) => { let a = fract(x * 0.1031), b = fract(z * 0.103); const d = a * (b + 33.33) + b * (a + 33.33); a += d; b += d; return fract((a + b) * a * 7) }
const n2 = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), u = h2(i, j), v = h2(i, j + 1); return (u + (h2(i + 1, j) - u) * a) * (1 - b) + (v + (h2(i + 1, j + 1) - v) * a) * b }
const fb = (x: number, z: number) => n2(x, z) * 0.52 + n2(x * 2.1 + 7, z * 2.1 + 7) * 0.3 + n2(x * 4.6 + 3, z * 4.6 + 3) * 0.18
/** How wet the road is, and how much snow lies on it, from 0 to 1. */
export const road = { wet: 0, snow: 0 }
/** How deep a puddle is, from 0 to 1. */
export const pool = (x: number, z: number) => { const t = Math.max(0, Math.min(1, (fb(x * 0.16 + 21, z * 0.16 + 21) - 0.6 + 0.16 * road.wet) / 0.12)); return road.wet * t * t * (3 - 2 * t) }
const covered = (x: number, z: number) => Math.abs(z - TUNNEL.z) < TUNNEL.half && x > TUNNEL.down && x < TUNNEL.up
export const ground = {
  height: (x: number, z: number, y = 0) => groundAt(x, z, y) + bumps(x, z),
  /** The share of the dry grip that is left. In puddles a fast tyre starts to float. */
  grip: (x: number, z: number, tyre: { wet: number; snow: number }, speed: number) => {
    // grass gives a good deal less hold than tar
    if (!inTown(x, z) && !openGround(x, z).tar) return 0.62 * (1 - 0.3 * road.wet) * (1 - 0.35 * road.snow)
    if ((!road.wet && !road.snow) || covered(x, z)) return 1
    let g = 1 - (1 - tyre.wet) * road.wet
    if (road.wet > 0.5) g *= 1 - pool(x, z) * Math.max(0, Math.min(1, (speed - 17) / 22)) * (1 - 0.55 * tyre.wet)
    return road.snow ? g + (tyre.snow * (0.85 + 0.3 * n2(x * 0.4, z * 0.4)) - g) * road.snow : g
  },
}

type Wall = { nx: number; nz: number; deep: number }
/** Pushes a point out of the houses and the walls of the underpass. Gives the way out and how deep it was in. */
export function wallAt(x: number, z: number, room = 0, y = 0): Wall | undefined {
  const T = TUNNEL, off = z - T.z
  if (x > T.from + 3 && x < T.to - 3) {
    const under = y < -1.5, open = x < T.down || x > T.up, s = Math.sign(off), a = Math.abs(off)
    if (under || open) {
      if (a < T.half + 0.18) return a > T.half - room ? { nx: 0, nz: -s, deep: a - T.half + room } : undefined
      if (a < T.half + 0.35 + room) return { nx: 0, nz: s, deep: T.half + 0.35 + room - a }
    } else if (a < T.half) { // on top, the parapet above each mouth
      if (x < T.down + 0.3 + room) return { nx: 1, nz: 0, deep: T.down + 0.3 + room - x }
      if (x > T.up - 0.3 - room) return { nx: -1, nz: 0, deep: x - T.up + 0.3 + room }
    }
  }
  for (const b of near(x, z)) {
    if (b.park) continue
    const w = side(b.house, x, z)
    if (w.d < room) return { nx: w.nx, nz: w.nz, deep: room - w.d }
  }
  if (!inTown(x, z) || x > TOWN.x1 - 4) return openWall(x, z, room)
}

// where every arm of a junction stops being a junction: behind the round corners of the kerbs
for (const n of nodes) {
  for (const [i, a] of n.arms.entries()) for (const [j, b] of n.arms.entries()) {
    if (i === j || n.under) continue
    if (n.arms.length === 2) { a.cut = 2; continue } // only a bend
    const k = Math.abs(cross(a.out, b.out)), c = a.out[0] * b.out[0] + a.out[1] * b.out[1]
    if (k < 0.05) continue
    a.cut = Math.max(a.cut, c < -0.85 ? Math.min(14, Math.max(0, b.edge.half + a.edge.half * c) / k + 4) : (b.edge.half + a.edge.half * Math.max(0, c)) / k + 4)
  }
  n.signals = !n.under && n.arms.length > 2 && n.arms.filter((a) => a.edge.half >= STREET).length > 2
}
export { edges, nodes }
/** On the avenue by the lake, with the mountain ahead. */
export const START = { x: -90 + 5.1, z: 300, yaw: Math.PI }
