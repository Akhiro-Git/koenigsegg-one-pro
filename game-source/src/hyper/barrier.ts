/**
 * Everything long that a car can't get through: rails, walls of stone and concrete, the fence round the viewpoint, the walls
 * of houses. Each is a row of short pieces with a side. The car remembers on which side of a wall it is, so however fast it
 * hits, it is always pushed back to where it came from and never ends up in the middle or behind it.
 */
import { CHURCH, EDGE, fromShop, height, HOMES, hop, marks, OUT, RAMPS, SHOP, VIEW, VILLAGE } from './world'

export type Piece = { ax: number; az: number; bx: number; bz: number; /** half as thick as the wall */ r: number; high: number; line: number; /** nothing goes on here */ a: boolean; b: boolean }
const CELL = 12, grid = new Map<number, Piece[]>(), key = (x: number, z: number) => Math.floor(x / CELL + 500) * 2000 + Math.floor(z / CELL + 500)
let lines = 0
/** A wall along these points. */
export function barrier(points: [number, number][], r: number, high: number, closed = false) {
  const line = lines++, n = points.length - (closed ? 0 : 1)
  for (let i = 0; i < n; i++) {
    const [ax, az] = points[i], [bx, bz] = points[(i + 1) % points.length], p: Piece = { ax, az, bx, bz, r, high, line, a: !closed && !i, b: !closed && i === n - 1 }, cells = new Set<number>()
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 4) + 1
    for (let k = 0; k <= steps; k++) cells.add(key(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps))
    for (const c of cells) { const l = grid.get(c); if (l) l.push(p); else grid.set(c, [p]) }
  }
}
// beside the road: how far out the middle of each kind is, half its thickness, and how high it is
const KINDS = { 1: [EDGE + 0.05, 0.1, 0.78], 2: [EDGE + 0.2, 0.22, 1.05], 3: [EDGE + 0.26, 0.28, 0.62], field: [OUT, 0.32, 0.95] } as const
for (const [side, line, s] of [['left', 'lineL', 1], ['right', 'lineR', -1]] as const) for (const kind of [1, 2, 3, 'field'] as const) {
  const there = (i: number) => (kind === 'field' ? marks[i][line] === 2 : marks[i][side] === kind), [out, r, high] = KINDS[kind], at = (i: number): [number, number] => [marks[i].x + marks[i].dz * out * s, marks[i].z - marks[i].dx * out * s]
  let run: [number, number][] = []
  for (let i = 0; i < marks.length; i++) {
    const next = hop(i, 1)
    if (there(i)) run.push(at(i))
    if (there(i) && next !== i && next > i && there(next)) continue
    if (there(i) && next < i && there(next)) run.push(at(next))
    if (run.length > 1) barrier(run, r, high)
    run = []
  }
}
// the fence round the viewpoint is open where the track comes in
{
  const R = VIEW.r - 0.95, open = (a: number) => { const x = Math.sin(a) * R, z = Math.cos(a) * R; return x >= 6.5 || (z < 0 && x > -3.6) }
  let run: [number, number][] = []
  for (let k = 0; k <= 144; k++) { const a = (k / 72) * Math.PI; if (open(a)) { if (run.length > 1) barrier(run, 0.1, 1); run = [] } else run.push([VIEW.x + Math.sin(a) * R, VIEW.z + Math.cos(a) * R]) }
  if (run.length > 1) barrier(run, 0.1, 1)
}

// the sides and the back of the ramps, in steps, because they get higher
for (const r of RAMPS) {
  const at = (on: number, off: number): [number, number] => [r.x + Math.sin(r.yaw) * on + Math.cos(r.yaw) * off, r.z + Math.cos(r.yaw) * on - Math.sin(r.yaw) * off], w = r.wide / 2 - 0.12, tall = (on: number) => r.high * (1 + on / r.long) ** 1.35, first = -r.long * (1 - (0.35 / r.high) ** (1 / 1.35)), n = 4
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const a = first + ((-0.2 - first) * k) / n, b = first + ((-0.2 - first) * (k + 1)) / n; barrier([at(a, w * s), at(b, w * s)], 0.1, Math.max(0.24, tall(a) - 0.45)) }
  barrier([at(-0.2, -w), at(-0.2, w)], 0.1, r.high - 0.5)
}

// the houses of the village and its church
if (VILLAGE) {
  const box = (o: { x: number; z: number; yaw: number }, w: number, z0: number, z1: number) => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); barrier(([[-w, z0], [w, z0], [w, z1], [-w, z1]] as const).map(([a, b]) => [o.x + a * c + b * s, o.z + b * c - a * s]), 0.12, 9, true) }
  for (const h of HOMES) box(h, h.wide / 2, -h.long / 2, h.long / 2)
  box(CHURCH, 4.4, -9, 9); box(CHURCH, 2.6, 9, 14.2)
}

// the house by the lake with the workshop in it is open at both ends. The doors stand out from the wall, and a bench runs along one side
for (const s of [-1, 1]) { const w = SHOP.wide / 2 + 0.1, l = SHOP.long / 2 + 0.1, g = SHOP.gate / 2 + 0.12; barrier([fromShop(s * g, -l), fromShop(s * w, -l), fromShop(s * w, l), fromShop(s * g, l)], 0.12, 9); for (const e of [-1, 1]) barrier([fromShop(s * g, e * l), fromShop(s * g, e * (l + 1.7))], 0.08, 9) }
barrier([fromShop(SHOP.wide / 2 - 0.95, -SHOP.long / 2 + 0.3), fromShop(SHOP.wide / 2 - 0.95, SHOP.long / 2 - 0.9)], 0.1, 1)

export type Hit = { nx: number; nz: number; deep: number; lx: number; lz: number }
/** Looks after one car: a box of half this width and length. */
export function watcher(W: number, L: number) {
  const sides = new Map<number, { sign: number; seen: number }>()
  let now = 0
  return {
    /** Forgets which side of every wall the car is on, after it was put somewhere else. */
    forget() { sides.clear() },
    /** The walls that the car touches: which way it has to go, how far, and where it was touched. `low` is how high its floor is. */
    hits(x: number, z: number, sin: number, cos: number, low: number): Hit[] {
      now++
      const best = new Map<number, { p: Piece; d: number; wx: number; wz: number; dx: number; dz: number; end: boolean }>(), seen = new Set<Piece>(), S = L - W
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of grid.get(key(x + i * 6, z + j * 6)) ?? []) {
        if (seen.has(p)) continue
        seen.add(p)
        // the closest places of two lines: this piece of wall, and the middle of the car from nose to tail
        const ex = p.bx - p.ax, ez = p.bz - p.az, len = ex * ex + ez * ez, on = (px: number, pz: number) => Math.max(0, Math.min(1, ((px - p.ax) * ex + (pz - p.az) * ez) / len))
        let d = 1e9, wx = 0, wz = 0, dx = 0, dz = 0, t0 = 0
        const test = (t: number, s: number) => { const qx = p.ax + ex * t, qz = p.az + ez * t, ox = x + sin * s - qx, oz = z + cos * s - qz, o = Math.hypot(ox, oz); if (o < d) { d = o; wx = qx; wz = qz; dx = ox; dz = oz; t0 = t } }
        for (const s of [-S, S]) test(on(x + sin * s, z + cos * s), s)
        for (const t of [0, 1]) test(t, Math.max(-S, Math.min(S, (p.ax + ex * t - x) * sin + (p.az + ez * t - z) * cos)))
        const cross = sin * ez - cos * ex
        if (Math.abs(cross) > 1e-6) { const s = ((p.ax - x) * ez - (p.az - z) * ex) / cross, t = ((p.ax - x) * cos - (p.az - z) * sin) / cross; if (t >= 0 && t <= 1 && Math.abs(s) <= S) test(t, s) }
        const old = best.get(p.line)
        if (d < 5 && (!old || d < old.d)) best.set(p.line, { p, d, wx, wz, dx, dz, end: (p.a && t0 === 0) || (p.b && t0 === 1) })
      }
      const out: Hit[] = []
      for (const [line, b] of best) {
        const { p } = b, l = Math.hypot(p.bx - p.ax, p.bz - p.az), sx = (p.bz - p.az) / l, sz = -(p.bx - p.ax) / l, was = sides.get(line)
        let sign = (x - b.wx) * sx + (z - b.wz) * sz < 0 ? -1 : 1, nx: number, nz: number
        const over = low > height(b.wx, b.wz) + p.high - 0.08
        // nobody changes sides in the middle of a wall, only round its end or over it
        const kept = was && was.seen >= now - 2 && !b.end && !over && was.sign !== sign
        if (kept) sign = was.sign
        sides.set(line, { sign, seen: now })
        if (over) continue
        if (b.d > 0.05 && !kept) { nx = b.dx / b.d; nz = b.dz / b.d } else { nx = sx * sign; nz = sz * sign }
        const across = nx * cos - nz * sin, along = nx * sin + nz * cos, deep = p.r + W * Math.abs(across) + L * Math.abs(along) - ((x - b.wx) * nx + (z - b.wz) * nz)
        if (deep <= 0) continue
        // the corner that touches, or the middle of a side that lies flat against the wall
        const u = -Math.max(-1, Math.min(1, across * 7)) * W, v = -Math.max(-1, Math.min(1, along * 7)) * L
        out.push({ nx, nz, deep: Math.min(deep, 0.7), lx: u * cos + v * sin, lz: v * cos - u * sin })
      }
      return out
    },
  }
}
