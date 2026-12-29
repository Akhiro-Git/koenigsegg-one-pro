/**
 * The land of the realistic simulator: one closed road of about four kilometres. It runs under old trees beside a lake,
 * through golden hills, over a mountain pass with larches, and back down to the lake. Metres; y is up.
 */
import type { Ground } from '../sim/chassis'

export const HALF = 3.85, LEVEL = 0
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b }
export const fbm = (x: number, z: number, n = 5) => { let v = 0, a = 0.5, s = 0; for (let k = 0; k < n; k++) { v += a * noise(x, z); s += a; a *= 0.5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 5.3; x = t } return v / s }
export const ramp = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Random numbers that are the same on every visit. */
export function dice(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// ---- the lake
export const LAKE = { x: -322, z: -92, wide: 232, long: 392 }
/** How far a place is from the shore; below 0 it is in the water. */
export function shore(x: number, z: number) {
  const u = (x - LAKE.x) / LAKE.wide, v = (z - LAKE.z) / LAKE.long, p = Math.hypot(u, v)
  if (p > 2.2) return (p - 1) * LAKE.wide
  if (p < 0.03) return -200
  const a = Math.atan2(v, u), k = 1 + 0.07 * Math.sin(2 * a + 2.4) + 0.05 * Math.sin(3 * a + 0.6) + 0.025 * Math.sin(5 * a + 1.9)
  return (p - k) / Math.hypot(u / p / LAKE.wide, v / p / LAKE.long)
}

// ---- the road
type Part = 'avenue' | 'fields' | 'climb' | 'pass' | 'down' | 'shore' | 'round'
/** Places the road goes through: x, z, height, and what the land around is like from there on. */
const WAY: [number, number, number, Part][] = [
  [-52, -250, 3.4, 'avenue'], [-44, -130, 5.2, 'avenue'], [-46, 0, 3.0, 'avenue'], [-50, 130, 5.6, 'avenue'], [-42, 260, 3.6, 'avenue'],
  [10, 390, 5, 'fields'], [130, 470, 9, 'fields'], [270, 480, 14, 'fields'], [390, 420, 17, 'fields'], [490, 330, 18, 'fields'], [610, 280, 22, 'fields'],
  [735, 225, 30, 'climb'], [790, 115, 41, 'climb'], [730, 20, 51, 'climb'], [610, 10, 61, 'climb'], [545, -70, 70, 'climb'], [600, -160, 79, 'climb'], [720, -190, 89, 'climb'],
  [775, -280, 98, 'pass'], [715, -375, 105, 'pass'], [590, -395, 108, 'pass'], [480, -440, 106, 'pass'],
  [400, -540, 97, 'down'], [280, -560, 85, 'down'], [215, -480, 74, 'down'], [270, -385, 63, 'down'], [255, -285, 52, 'down'], [150, -255, 41, 'down'], [85, -330, 31, 'down'], [75, -440, 21, 'down'],
  [0, -515, 13, 'shore'], [-105, -500, 7, 'shore'], [-130, -410, 4, 'shore'], [-85, -330, 3, 'shore'],
]
export type Mark = { x: number; y: number; z: number; dx: number; dz: number; bank: number; s: number; part: Part; /** 0 nothing, 1 a rail, 2 a concrete parapet, 3 a stone wall */ left: number; right: number; bend: number; /** Another road joins here, on the right */ mouth?: boolean; /** How far the water is, on the lake road */ sea?: number; /** What runs along further out: 0 nothing, 1 a wooden fence, 2 a wall of field stones */ lineL: number; lineR: number }
export const STEP = 2
export const marks: Mark[] = []
{
  const n = WAY.length, sp = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
  const raw: { x: number; z: number; y: number; p: Part }[] = []
  for (let i = 0; i < n; i++) for (let k = 0; k < 60; k++) { const w = [-1, 0, 1, 2].map((q) => WAY[(i + q + n) % n]), t = k / 60, f = (j: 0 | 1 | 2) => sp(w[0][j], w[1][j], w[2][j], w[3][j], t); raw.push({ x: f(0), z: f(1), y: f(2), p: WAY[i][3] }) }
  let total = 0
  const at = raw.map((p, i) => { const q = raw[(i + 1) % raw.length], s = total; total += Math.hypot(q.x - p.x, q.z - p.z); return s })
  const count = Math.round(total / STEP), step = total / count
  for (let k = 0, i = 0; k < count; k++) {
    const s = k * step
    while (i < raw.length - 1 && at[i + 1] <= s) i++
    const a = raw[i], b = raw[(i + 1) % raw.length], t = (s - at[i]) / ((at[i + 1] ?? total) - at[i])
    marks.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t), dx: 0, dz: 1, bank: 0, s, part: a.p, left: 0, right: 0, bend: 0, lineL: 0, lineR: 0 })
  }
  const get = (i: number) => marks[(i + count) % count]
  const ys = marks.map((_, i) => { let v = 0, w = 0; for (let k = -14; k <= 14; k++) { const g = 1 - Math.abs(k) / 15; v += get(i + k).y * g; w += g } return v / w })
  marks.forEach((m, i) => { m.y = ys[i]; const a = get(i - 1), b = get(i + 1), l = Math.hypot(b.x - a.x, b.z - a.z); m.dx = (b.x - a.x) / l; m.dz = (b.z - a.z) / l })
  const turn = marks.map((_, i) => { const a = get(i - 5), b = get(i + 5); return Math.atan2(a.dz * b.dx - a.dx * b.dz, a.dx * b.dx + a.dz * b.dz) / (10 * step) })
  marks.forEach((m, i) => { let v = 0; for (let k = -8; k <= 8; k++) v += turn[(i + k + count) % count] / 17; m.bend = v; m.bank = Math.max(-0.055, Math.min(0.055, -v * 2.6)) })
}
/** The main road is a loop of so many marks. The marks after those belong to the lake road, which has two ends. */
export const COUNT = marks.length, LONG = marks[COUNT - 1].s + STEP
export const START = { ...marks[70], yaw: Math.atan2(marks[70].dx, marks[70].dz) }

/** The road runs through deep woods here, on the last way down before the lake: from `from` to `to` metres along the main road. */
export const GROVE = { from: 3236, to: 3672, wide: 72 }

const CELL = 24, near = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / CELL + 500) * 2000 + Math.floor(z / CELL + 500)
const enter = (m: Mark, i: number) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = key(m.x + a * CELL, m.z + b * CELL), l = near.get(k); if (l) { if (l.at(-1) !== i) l.push(i) } else near.set(k, [i]) } }
marks.forEach(enter)
/** The mark `n` steps on from `i` along the same road. */
export const hop = (i: number, n: number) => i < COUNT ? (((i + n) % COUNT) + COUNT) % COUNT : Math.max(COUNT, Math.min(marks.length - 1, i + n))
export type On = { y: number; off: number; i: number; s: number; m: Mark; far: number }
/** The nearest place on the road: its height there, and how far away it is; plus is to the left. */
export function onRoad(x: number, z: number): On | undefined {
  const l = near.get(key(x, z))
  if (!l) return
  let best = 1e9, at = -1, main = 1e9, own = -1
  for (const i of l) { const m = marks[i], d = (m.x - x) ** 2 + (m.z - z) ** 2; if (d < best) { best = d; at = i } if (i < COUNT && d < main) { main = d; own = i } }
  // where two roads meet, the main road goes first
  if (at >= COUNT && own >= 0) { const m = marks[own]; if (Math.abs((x - m.x) * m.dz - (z - m.z) * m.dx) < HALF && main < 25) at = own }
  const m = marks[at], t = (x - m.x) * m.dx + (z - m.z) * m.dz, o = marks[hop(at, t < 0 ? -1 : 1)], k = Math.min(1, Math.abs(t) / STEP), dx = lerp(m.dx, o.dx, k), dz = lerp(m.dz, o.dz, k)
  const off = (x - lerp(m.x, o.x, k)) * dz - (z - lerp(m.z, o.z, k)) * dx, bank = lerp(m.bank, o.bank, k)
  return { y: lerp(m.y, o.y, k) + Math.max(-9, Math.min(9, off)) * bank, off, i: at, s: m.s + t, m, far: Math.abs(off) }
}

// ---- the land
const coarse = marks.filter((_, i) => i % 6 === 0)
const ridge = (x: number, z: number, n = 5) => { let v = 0, a = 0.5, w = 1; for (let k = 0; k < n; k++) { let r = 1 - Math.abs(noise(x, z) * 2 - 1); r *= r; v += r * a * w; w = Math.min(1, r * 1.6); a *= 0.5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 3.1; x = t } return v }
/** The mountains that close the valley, seen from far away. */
export function peaks(x: number, z: number) {
  const r = Math.hypot(x - 150, z + 20), a = Math.atan2(z + 20, x - 150), out = ramp(900, 3400, r), low = 0.55 + 0.45 * Math.sin(a * 2 + 2.6) * Math.sin(a + 0.7)
  return out * (120 + 760 * low * ridge(x / 1500 + 4, z / 1500 + 9, 6) + 330 * ridge(x / 640, z / 640, 5) * low) + ramp(620, 1500, r) * 50 * fbm(x / 210, z / 210)
}
/** Two summits. The slopes beside the pass rise towards them and fall away on the other side. */
const pull = (x: number, z: number) => 270 * Math.exp(-Math.hypot(x - 940, z + 230) / 250) + 230 * Math.exp(-Math.hypot(x - 430, z + 730) / 230) + 90 * Math.exp(-Math.hypot(x - 330, z + 130) / 150)
const pulls = coarse.map((m) => pull(m.x, m.z))
/** The land before the road is cut into it. */
function wild(x: number, z: number) {
  let sum = 0, all = 0, close = 1e9, own = 0
  coarse.forEach((m, i) => { const d = (m.x - x) ** 2 + (m.z - z) ** 2, w = 1 / (d + 260) ** 2; sum += m.y * w; own += pulls[i] * w; all += w; if (d < close) close = d })
  close = Math.sqrt(close)
  const base = sum / all, free = ramp(14, 150, close), high = ramp(26, 80, base)
  // golden hills around the fields, a real mountain above the pass
  let y = base * (1 - 0.3 * ramp(150, 500, close)) + free * (13 + 20 * high) * (fbm(x / 170 + 3, z / 170) - 0.36) * 2 + ramp(8, 60, close) * (fbm(x / 34, z / 34) - 0.5) * (3 + 11 * high)
  y += (pull(x, z) - own / all) * ramp(14, 45, base) * 1.15
  const top = Math.hypot((x - 640) / 330, (z + 150) / 330)
  y += free * 95 * Math.exp(-(((x - 905) / 190) ** 2) - ((z + 190) / 320) ** 2) * (0.6 + 0.8 * ridge(x / 190, z / 190, 5)) + ramp(30, 130, close) * high * 26 * ridge(x / 90, z / 90, 4) * (1 - 0.4 * ramp(0.6, 1.4, top))
  y += ramp(70, 260, close) * ramp(250, 620, z) * 34 * fbm(x / 230 + 8, z / 230)
  return y + peaks(x, z)
}
/** The land with the road in it, but without the tracks and level places. */
function land0(x: number, z: number) {
  let y = wild(x, z)
  const s = shore(x, z)
  if (s < 90) { const to = s > 0 ? LEVEL + 0.25 + s * 0.055 : LEVEL - Math.min(14, -s * 0.16) - 0.1; y = lerp(to, y, ramp(6, 90, s)) }
  let sum = 0, all = 0, open = 1
  const l = near.get(key(x, z))
  if (l) {
    for (const i of l) {
      const m = marks[i], ax = x - m.x, az = z - m.z, d = Math.hypot(ax, az)
      if (d > 34) continue
      const off = ax * m.dz - az * m.dx, w = 1 / (d * d + 3) ** 3
      sum += (m.y + Math.max(-7, Math.min(7, off)) * m.bank) * w; all += w
      open = Math.min(open, m.sea !== undefined && s < m.sea ? ramp(5, Math.max(9, Math.min(30, m.sea)), d) : ramp(5.8, m.y > 24 ? 21 : 30, d))
    }
    if (all) {
      const c = onRoad(x, z)!, to = sum / all, edge = c.far - HALF
      // a ditch beside the road, then the slope
      const down = to - 0.1 - 0.34 * ramp(0.6, 2.4, edge) * (1 - 0.7 * ramp(2.6, 5, edge)) - (edge < 0.4 ? 0.12 : 0)
      y = lerp(down, y, open)
    }
  }
  return y
}
// ---- the lake road: it leaves the main road at the southern end, follows the shore all the way round, and comes back at the northern end
{
  const sp = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), P: [number, number][] = []
  const on = (z: number, x: number) => { let m = marks[0]; for (let i = 0; i < COUNT; i++) if ((marks[i].z - z) ** 2 + (marks[i].x - x) ** 2 < (m.z - z) ** 2 + (m.x - x) ** 2) m = marks[i]; P.push([m.x, m.z]) }
  on(150, -50); on(178, -49); P.push([-55, 204], [-71, 227], [-100, 243], [-139, 246], [-185, 252], [-222, 262])
  // the road swings a little nearer to the water and away from it
  for (let a = 1.36; a < 4.72; a += 0.084) {
    const want = 14.5 + 4 * Math.sin(a * 6.1 + 1) + 1.5 * Math.sin(a * 13 + 2); let lo = 100, hi = 700
    for (let k = 0; k < 30; k++) { const r = (lo + hi) / 2; if (shore(LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r) < want) lo = r; else hi = r }
    P.push([LAKE.x + Math.cos(a) * lo, LAKE.z + Math.sin(a) * lo])
  }
  P.push([-246, -495], [-204, -476], [-166, -443]); on(-392, -124); on(-362, -106); on(-330, -85)
  const raw: { x: number; z: number }[] = []
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 40; k++) { const w = [-1, 0, 1, 2].map((q) => P[i + q]), f = (j: 0 | 1) => sp(w[0][j], w[1][j], w[2][j], w[3][j], k / 40), o = { x: f(0), z: f(1) }, l = raw.at(-1); if (!l || Math.hypot(o.x - l.x, o.z - l.z) > 0.05) raw.push(o) }
  // even steps, from where it has left the middle of the main road to where it reaches it again
  const even: { x: number; z: number }[] = [raw[0]]; let left = STEP
  for (let i = 1; i < raw.length; i++) { let a = raw[i - 1]; const b = raw[i]; let d = Math.hypot(b.x - a.x, b.z - a.z); while (d >= left) { a = { x: lerp(a.x, b.x, left / d), z: lerp(a.z, b.z, left / d) }; even.push(a); d = Math.hypot(b.x - a.x, b.z - a.z); left = STEP } left -= d }
  const away = even.map((p) => { const c = onRoad(p.x, p.z); return c ? c.far : 99 }), from = away.findIndex((d) => d > 0.3), to = away.findLastIndex((d) => d > 0.3), way = even.slice(from, to + 1), n = way.length, pick = <T,>(l: T[], i: number) => l[Math.max(0, Math.min(n - 1, i))]
  const wide = (l: number[], r: number) => l.map((_, i) => { let v = 0, w = 0; for (let k = -r; k <= r; k++) { const g = 1 - Math.abs(k) / (r + 1); v += pick(l, i + k) * g; w += g } return v / w })
  const ys = wide(wide(way.map((p) => Math.max(2.9, Math.min(7, land0(p.x, p.z) + 0.25))), 22), 10)
  const turn = way.map((_, i) => { const p = pick(way, i - 5), m = pick(way, i), q = pick(way, i + 5), ax = m.x - p.x, az = m.z - p.z, bx = q.x - m.x, bz = q.z - m.z; return i < 5 || i > n - 6 ? 0 : Math.atan2(az * bx - ax * bz, ax * bx + az * bz) / (5 * STEP) }), bend = wide(turn, 8)
  const made = way.map((p, i): Mark => {
    const a = pick(way, i - 1), b = pick(way, i + 1), l = Math.hypot(b.x - a.x, b.z - a.z), c = onRoad(p.x, p.z), k = c ? 1 - ramp(9, 42, c.far) : 0, bank = Math.max(-0.05, Math.min(0.05, -bend[i] * 2.4))
    return { x: p.x, z: p.z, y: c ? lerp(ys[i], c.m.y + Math.max(-9, Math.min(9, c.off)) * c.m.bank, k) : ys[i], dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, bank: c ? lerp(bank, c.m.bank, 1 - ramp(6, 24, c.far)) : bank, s: LONG + 100 + i * STEP, part: 'round', sea: shore(p.x, p.z), left: 0, right: 0, bend: bend[i], lineL: 0, lineR: 0 }
  })
  for (const m of made) { marks.push(m); enter(m, marks.length - 1) }
  for (let i = 0; i < COUNT; i++) { const m = marks[i]; if (made.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < HALF * 2 && Math.abs((o.x - m.x) * m.dx + (o.z - m.z) * m.dz) < STEP)) m.mouth = true }
}
/** Pieces of road for the graphics card: the marks of each piece, one after the other. */
export const stretches: number[][] = []
for (let i = 0; i < COUNT; i += 100) stretches.push(Array.from({ length: Math.min(COUNT, i + 100) - i + 1 }, (_, k) => i + k === COUNT ? -1 : i + k)) // -1 is the first mark once more, where the loop closes
for (let i = COUNT; i < marks.length - 1; i += 100) stretches.push(Array.from({ length: Math.min(marks.length - 1, i + 100) - i + 1 }, (_, k) => i + k))
/** Whether a place beside mark `i` lies on, or close to, the other road. */
export const meets = (i: number, x: number, z: number, room: number) => { for (const j of near.get(key(x, z)) ?? []) if (j < COUNT !== i < COUNT) { const m = marks[j]; if ((m.x - x) ** 2 + (m.z - z) ** 2 < (HALF + room) ** 2) return true } return false }

// ---- wooden ramps to jump from
/** `x, z` is the middle of the end where the car takes off, `yaw` the way it flies, `high` how far that end is above the land. */
export type Ramp = { x: number; z: number; yaw: number; long: number; wide: number; high: number }
export const RAMPS: Ramp[] = [
  { x: -61.6, z: 89.1, yaw: 0, long: 12, wide: 5, high: 1.35 }, // the first straight, above the lake
  { x: 229.7, z: 464.3, yaw: 4.71, long: 15, wide: 6, high: 2.1 }, // the golden fields
  { x: 555.3, z: -88.8, yaw: 5.89, long: 14, wide: 5.4, high: 1.9 }, // from the mountain road over the bend below it
  { x: 592.3, z: -382.1, yaw: 4.71, long: 13, wide: 5, high: 1.6 }, // on the pass
  { x: -106.5, z: -513.6, yaw: 5.1, long: 15, wide: 6, high: 2 }, // down to the shore
  { x: -100.1, z: -374.5, yaw: 0.39, long: 12, wide: 5, high: 1.5 },
]
/** Where a place is as seen from a ramp: how far past its end, and how far to the left. */
export const seen = (r: Ramp, x: number, z: number) => { const dx = x - r.x, dz = z - r.z, s = Math.sin(r.yaw), c = Math.cos(r.yaw); return { on: dx * s + dz * c, off: dx * c - dz * s } }
/** The way up to a ramp and the place to land have to stay free. */
export const clear = (x: number, z: number, room: number) => RAMPS.some((r) => { const p = seen(r, x, z); return p.on > -64 && p.on < 105 && Math.abs(p.off) < room + Math.max(0, p.on) * 0.05 })


// ---- a small village between the lake and the mountain, best seen from the viewpoint. It is switched off: with `true` it comes back as it was
export const VILLAGE: boolean = false
/** The street through it. */
export const STREET: [number, number][] = [[-36, 45], [4, 52], [38, 66], [64, 92], [78, 126], [74, 162], [52, 194], [20, 214], [-14, 222], [-40, 224]]
export type Home = { x: number; z: number; yaw: number; wide: number; long: number; tall: number; seed: number }
export const CHURCH = { x: 104, z: 120, yaw: -Math.PI / 2 }
export const HOMES: Home[] = []
if (VILLAGE) {
  const r = dice(515), all: { x: number; z: number; dx: number; dz: number }[] = []
  for (let i = 1; i < STREET.length - 2; i++) { const [a, b] = [STREET[i], STREET[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0; d < l; d += 1) all.push({ x: a[0] + ((b[0] - a[0]) * d) / l, z: a[1] + ((b[1] - a[1]) * d) / l, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }) }
  for (const [out, gap, share] of [[11.5, 15, 0.92], [29, 18, 0.7], [47, 22, 0.42]] as const) for (const side of [-1, 1]) for (let i = 4; i < all.length; i += gap) {
    const p = all[Math.min(all.length - 1, i + Math.floor((r() - 0.5) * 5))], o = out + (r() - 0.3) * 3.5, x = p.x + p.dz * o * side, z = p.z - p.dx * o * side, turn = r() < 0.3 ? Math.PI / 2 : 0, h = { x, z, yaw: Math.atan2(-p.dz * side, p.dx * side) + turn + (r() - 0.5) * 0.16, wide: 6.6 + r() * 2, long: 8.6 + r() * 3.4, tall: 4.7 + r() * 1.2, seed: Math.floor(r() * 1e6) }
    if (r() > share || all.some((q) => Math.hypot(q.x - x, q.z - z) < 9.8) || HOMES.some((q) => Math.hypot(q.x - x, q.z - z) < 14.5) || Math.hypot(CHURCH.x - x, CHURCH.z - z) < 24 || marks.some((m) => Math.hypot(m.x - x, m.z - z) < 26)) continue
    HOMES.push(h)
  }
}
/** Whether something as wide as this would stand in or close to a house of the village. */
export const inVillage = (x: number, z: number, room: number) => VILLAGE && x > -60 && x < 170 && z > 0 && z < 280 && (HOMES.some((h) => Math.hypot(h.x - x, h.z - z) < room + 5) || Math.hypot(CHURCH.x - x, CHURCH.z - z) < room + 14)

/** Whether something this high would stand between the viewpoint and the village. */
export function inTheWay(x: number, z: number, top: number) {
  const dx = x - VIEW.x, dz = z - VIEW.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, -dx)
  return VILLAGE && d > 60 && d < 640 && a > 0.24 && a < 0.6 && top > VIEW.y + 2 - (VIEW.y - 11) * (d / 790)
}

// ---- gravel tracks and level places away from the road
type Flat = { x: number; z: number; y: number; half: number; to?: { x: number; z: number; y: number } }
/** Points every two metres along the tracks, and the middles of the level places. */
export const flats: Flat[] = []
/** The stop high on the mountain, and the ground the house stands on. `yaw` is the way each of them looks. */
export const VIEW = { x: 823, z: -160, y: 180.5, r: 11.5, yaw: -Math.PI / 2 - 0.12 }, HOUSE = { x: -93, z: 158, y: 5.0, r: 12.5, yaw: 1.15 }, JETTY = { x: -156, z: 161, yaw: -2.2 }
/** A place beside the house, `a` across and `b` towards its front, and the way back. */
const HS = Math.sin(HOUSE.yaw), HC = Math.cos(HOUSE.yaw), byHouse = (a: number, b: number): [number, number] => [HOUSE.x + a * HC + b * HS, HOUSE.z - a * HS + b * HC]
/** The workshop on the ground floor of the house by the lake. One drives in at the front and out at the back, along its own z axis. */
export const SHOP = { x: byHouse(0, -2)[0], z: byHouse(0, -2)[1], y: HOUSE.y, yaw: HOUSE.yaw, wide: 8.6, long: 10.6, high: 4.4, gate: 3.6, tall: 2.25 }
/** Seen from the middle of the workshop: how far across, and how far towards the front. */
export const inShop = (x: number, z: number): [number, number] => { const dx = x - SHOP.x, dz = z - SHOP.z; return [dx * HC - dz * HS, dx * HS + dz * HC] }
export const fromShop = (a: number, b: number): [number, number] => byHouse(a, b - 2)
export const climb: { x: number; z: number; y: number }[] = []
{
  const sp = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
  const lay = (p: [number, number, number][], half: number, keep?: { x: number; z: number; y: number }[]) => {
    for (let i = 0; i < p.length - 1; i++) {
      const w = [-1, 0, 1, 2].map((q) => p[Math.max(0, Math.min(p.length - 1, i + q))]), n = Math.max(1, Math.round(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 2)), f = (j: 0 | 1 | 2, t: number) => sp(w[0][j], w[1][j], w[2][j], w[3][j], t)
      for (let k = 0; k < n; k++) { const o = { x: f(0, k / n), z: f(1, k / n), y: f(2, k / n) }; const last = flats.at(-1); if (last && (i || k)) last.to = o; flats.push({ ...o, half }); keep?.push(o) }
    }
  }
  const from = (x: number, z: number, out: number): [number, number, number] => { let m = marks[0]; for (const q of marks) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (m.x - x) ** 2 + (m.z - z) ** 2) m = q; const s = Math.sign((x - m.x) * m.dz - (z - m.z) * m.dx) || 1, o = (HALF + out) * s; return [m.x + m.dz * o, m.z - m.dx * o, m.y + o * m.bank - 0.03] }
  // up the mountain: along the slope, round a hairpin, and on to the stop
  lay([from(790, -296, 0.2), from(792, -300, 5), [793, -328, 104.5], [808, -362, 111], [823, -394, 119.2], [838, -417, 125.4], [853, -426, 127.7], [863, -414, 129.9], [858, -392, 134.2], [846, -358, 141.9], [836, -322, 150.4], [833, -288, 156.8], [830, -254, 163.8], [827, -220, 170.6], [825, -188, 177.2], [824, -171, 180.3], [VIEW.x, VIEW.z + 4, VIEW.y]], 2.7, climb)
  for (const f of flats) f.half += 1.1 * (1 - ramp(12, 26, Math.hypot(f.x - 852, f.z + 414))) // room to turn in the hairpin
  flats.push({ x: VIEW.x, z: VIEW.z, y: VIEW.y, half: VIEW.r })
  // to the house by the lake, and from there down to the water
  const own = (x: number, z: number): [number, number, number] => [x, z, land0(x, z)]
  // straight from the road to its front, through the workshop, and round the house back to the front
  const by = (a: number, b: number, y?: number): [number, number, number] => { const [x, z] = byHouse(a, b); return [x, z, y ?? HOUSE.y] }, lane = by(0, 40)
  lay([from(lane[0], lane[1], 0.2), from(lane[0], lane[1], 5), by(0, 27, 5.1), by(0, 18), by(0, 8), by(0, -8), by(0, -11.5), by(-2.6, -15.2), by(-7, -15.4), by(-10.6, -11.6), by(-11.8, -5), by(-11.4, 4), by(-8, 12), by(-3, 18.5), by(0, 27, 5.1)], 2.7)
  flats.push({ x: HOUSE.x, z: HOUSE.z, y: HOUSE.y, half: HOUSE.r })
  lay([by(-7, -15.4), by(-8, -18.5, 4.75), own(-121, 161), own(-131, 162), own(JETTY.x + 9, JETTY.z + 2), [JETTY.x + 1.6, JETTY.z + 1.2, land0(JETTY.x + 1.6, JETTY.z + 1.2)]], 0.85)
  // the village street: off the avenue, through the houses and back to the road
  if (VILLAGE) lay([from(STREET[0][0], STREET[0][1], 0.2), from(STREET[0][0], STREET[0][1], 5), ...STREET.slice(1, -1).map(([x, z]) => own(x, z)), from(STREET.at(-1)![0], STREET.at(-1)![1], 5), from(STREET.at(-1)![0], STREET.at(-1)![1], 0.2)], 2.9)
  // a track leads up to every ramp
  for (const r of RAMPS) {
    const at = (d: number): [number, number, number] => own(r.x + Math.sin(r.yaw) * d, r.z + Math.cos(r.yaw) * d), [x, z] = at(-58), start = from(x, z, 0.2)
    lay([...(Math.hypot(start[0] - x, start[1] - z) < 14 ? [start, from(x, z, 4)] : []), at(-40), at(-26), at(-r.long), at(2)], 2.5)
  }
}
const flatNear = new Map<number, Flat[]>()
for (const f of flats) { const n = Math.ceil((f.half + 11) / CELL); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const k = key(f.x + a * CELL, f.z + b * CELL), l = flatNear.get(k); if (l) l.push(f); else flatNear.set(k, [f]) } }
/** Kept free around the jetty, so that people can walk and boats can turn. */
export const quay = (x: number, z: number, room = 0) => Math.hypot(x - JETTY.x - Math.sin(JETTY.yaw) * 8, z - JETTY.z - Math.cos(JETTY.yaw) * 8) < 13 + room
/** The nearest track or level place: how far outside its edge a place is (below 0 it is on it), and how high the track lies. */
export function flat(x: number, z: number) {
  const l = flatNear.get(key(x, z))
  if (!l) return
  let d = 1e9, sum = 0, all = 0
  for (const f of l) {
    // a track runs in a straight line to its next point; its slope goes on a little past both ends, so that there are no steps
    let away = 0, y = f.y
    if (f.to) { const ax = f.to.x - f.x, az = f.to.z - f.z, u = ((x - f.x) * ax + (z - f.z) * az) / (ax * ax + az * az), k = Math.max(0, Math.min(1, u)); away = Math.hypot(f.x + ax * k - x, f.z + az * k - z); y += (f.to.y - f.y) * Math.max(-0.7, Math.min(1.7, u)) } else { if (f.half < 5) continue; away = Math.hypot(f.x - x, f.z - z) }
    const o = away - f.half
    if (o < d) d = o
    const w = 1 / (Math.max(0, f.half < 5 ? away : o) ** 2 + 0.6) ** 3 * (f.half < 5 ? 1 : 400); sum += y * w; all += w
  }
  if (!all) return
  return d < 11 ? { d, y: sum / all } : undefined
}
/** The same, but the ground around the house is a lawn: only the house itself and the tracks are bare. */
export function bare(x: number, z: number) {
  const f = flat(x, z), [across, along] = inShop(x, z), hall = Math.max(Math.abs(across) - SHOP.wide / 2, Math.abs(along) - SHOP.long / 2)
  if (hall < 0.6) return hall - 1.4 // nothing grows in the workshop
  if (!f) return
  const dx = x - HOUSE.x, dz = z - HOUSE.z
  if (dx * dx + dz * dz > (HOUSE.r + 1) ** 2) return f.d
  // the house, and the terrace at its side
  let d = Math.min(hall - 0.4, Math.max(Math.abs(across - 6.2) - 1.9, Math.abs(along - 0.6) - 3))
  for (const q of flatNear.get(key(x, z)) ?? []) if (q.half < 5) d = Math.min(d, Math.hypot(q.x - x, q.z - z) - q.half)
  return d
}
export function landAt(x: number, z: number) {
  const y = land0(x, z), f = flat(x, z)
  if (!f) return y
  const c = onRoad(x, z), k = (1 - ramp(0.2, 8.5, f.d)) * (c ? ramp(HALF + 0.3, HALF + 3.5, c.far) : 1)
  return y + (f.y - y) * k
}
export const NET = { step: 4, x0: -760, z0: -900, nx: 451, nz: 426 }
/** Where the map ends for the car. The land goes on a little further. */
export const LIMITS = { x0: NET.x0 + 60, z0: NET.z0 + 60, x1: NET.x0 + (NET.nx - 1) * NET.step - 60, z1: NET.z0 + (NET.nz - 1) * NET.step - 60 }
/** How far it is to the nearest end of the map, and the way back from there. */
export function border(x: number, z: number) {
  const w = x - LIMITS.x0, e = LIMITS.x1 - x, s = z - LIMITS.z0, n = LIMITS.z1 - z, d = Math.min(w, e, s, n)
  return { d, nx: d === w ? 1 : d === e ? -1 : 0, nz: d === w || d === e ? 0 : d === s ? 1 : -1 }
}
let net: Float32Array | undefined
/** Takes over a net that was worked out somewhere else. */
export const useNet = (n: Float32Array) => { net = n }
export function landNet() {
  if (net) return net
  const { step, x0, z0, nx, nz } = NET
  net = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) net[j * nx + i] = landAt(x0 + i * step, z0 + j * step)
  return net
}
export function landHeight(x: number, z: number) {
  const h = landNet(), { step, x0, z0, nx, nz } = NET, u = Math.max(0, Math.min(nx - 1.001, (x - x0) / step)), v = Math.max(0, Math.min(nz - 1.001, (z - z0) / step)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * nx + i
  return f + g < 1 ? h[k] + (h[k + 1] - h[k]) * f + (h[k + nx] - h[k]) * g : h[k + nx + 1] + (h[k + nx] - h[k + nx + 1]) * (1 - f) + (h[k + 1] - h[k + nx + 1]) * (1 - g)
}
export const steep = (x: number, z: number) => Math.hypot(landHeight(x + 3, z) - landHeight(x - 3, z), landHeight(x, z + 3) - landHeight(x, z - 3)) / 6

// what stands beside the road: a rail or a stone wall where the land falls away, concrete where the road runs over the water
{
  const run = (side: 'left' | 'right', s: number) => {
    const want = marks.map((m, i) => {
      if (clear(m.x + m.dz * s * HALF, m.z - m.dx * s * HALF, 7)) return 0
      if ([0.4, 3, 6].some((o) => meets(i, m.x + m.dz * s * (HALF + o), m.z - m.dx * s * (HALF + o), 2.5))) return 0
      // here and there a low wall of stones, where the lake road comes close to the water
      if (m.part === 'round') return s < 0 === (shore(m.x + m.dz * 5, m.z - m.dx * 5) > shore(m.x, m.z)) && shore(m.x, m.z) < 10.8 ? 3 : 0
      const far = (d: number) => landAt(m.x + m.dz * s * d, m.z - m.dx * s * d) - m.y
      if (m.part === 'shore' && shore(m.x, m.z) < 60) return shore(m.x + m.dz * s * 16, m.z - m.dx * s * 16) < shore(m.x, m.z) ? 2 : 0
      return m.y > 24 && (far(12) < -1.6 || far(20) < -3.2) ? (m.part === 'pass' || m.part === 'climb' ? 3 : 1) : 0
    })
    for (const [gap, least] of [[true, 14], [false, 9]] as const) for (let i = 0; i < marks.length;) { let e = i; while (e < marks.length && want[e] === want[i]) e++; if (!want[i] === gap && e - i < least && i > 0 && e < COUNT) for (let k = i; k < e; k++) want[k] = gap ? want[i - 1] : 0; i = e }
    marks.forEach((m, i) => { m[side] = meets(i, m.x + m.dz * s * (HALF + 1), m.z - m.dx * s * (HALF + 1), 2.5) ? 0 : want[i] })
  }
  run('left', 1); run('right', -1)
}
/** How far out the fences and field walls run. */
export const OUT = HALF + 4.7
{
  // they come and go in long pieces, with a gate now and then, and only where the land beside the road is fairly level
  const want = (m: Mark, side: 'left' | 'right', s: number, i: number) => {
    if (clear(m.x + m.dz * s * OUT, m.z - m.dx * s * OUT, 7)) return 0
    { const f = flat(m.x + m.dz * s * OUT, m.z - m.dx * s * OUT); if (f && f.d < 1.4) return 0 }
    if (m[side] || meets(i, m.x + m.dz * s * OUT, m.z - m.dx * s * OUT, 3)) return 0
    if (i < COUNT && m.s > GROVE.from - 4 && m.s < GROVE.to + 4) return 0
    const block = Math.floor(m.s / 170 + (s > 0 ? 0.5 : 0)), r = hash(block * 3.1 + s * 7.7, 4.2), x = m.x + m.dz * s * OUT, z = m.z - m.dx * s * OUT, part = m.part, gate = (m.s / 170 + (s > 0 ? 0.5 : 0)) % 1
    if (gate < 0.05 || Math.abs(landAt(x, z) - m.y) > 2.2 || shore(x, z) < 14) return 0
    if (part === 'round') return shore(x, z) < shore(m.x, m.z) ? 0 : r < 0.3 ? 1 : r < 0.5 ? 2 : 0
    if (part === 'fields') return r < 0.55 ? 1 : r < 0.75 ? 2 : 0
    // the side of the lake stays open
    if (part === 'avenue') return s < 0 ? 0 : r < 0.4 ? 2 : r < 0.6 ? 1 : 0
    return part === 'climb' || part === 'down' ? (r < 0.6 ? 1 : 0) : 0
  }
  const first = marks.map((m, i) => [want(m, 'left', 1, i), want(m, 'right', -1, i)])
  marks.forEach((m, i) => {
    // short pieces and holes look like a mistake
    const calm = (k: 0 | 1) => { let n = 0; for (let j = -7; j <= 7; j++) if (first[hop(i, j)][k] === first[i][k]) n++; return n >= 8 ? first[i][k] : 0 }
    m.lineL = calm(0); m.lineR = calm(1)
  })
}
/** How far from the middle of the road the rails and walls stand. */
export const EDGE = HALF + 0.75

const bumps = (x: number, z: number) => 0.0028 * Math.sin(x * 0.9 + z * 0.61) * Math.sin(z * 0.83 - x * 0.35) + 0.0016 * Math.sin(z * 2.9 + Math.sin(x * 1.7) * 2) + 0.0009 * Math.sin(z * 7.3 + x * 4.1)
export const road = { wet: 0, snow: 0 }
/** The same random number as the graphics card makes for a whole number. */
const chip = (n: number) => { const a = (Math.imul(n, 747796405) + 2891336453) >>> 0, w = Math.imul(((a >>> ((a >>> 28) + 4)) ^ a) >>> 0, 277803737) >>> 0; return (((w >>> 22) ^ w) >>> 0) / 4294967296 }
/** Water that is left standing on the road, one place in every so many metres at most. The shader draws the same ones. */
export const PUDDLE = 23
export function puddle(x: number, z: number) {
  const c = onRoad(x, z)
  if (!c || c.far > HALF + 0.3 || road.snow > 0.5) return 0
  const n = Math.floor(c.s / PUDDLE), h = (k: number) => chip(n * 8 + 3000 + k)
  if (h(0) < 0.6) return 0
  const s0 = (n + 0.25 + 0.5 * h(1)) * PUDDLE, x0 = (HALF - 0.6 - h(2) * 1.3) * (h(3) < 0.5 ? -1 : 1), d = ((c.off - x0) / (0.35 + 0.6 * h(4))) ** 2 + ((c.s - s0) / (0.7 + 2.3 * h(5))) ** 2
  return d < 1 ? 1 - d : 0
}
/** The strip beside the road is modelled finely; further out the land is a coarser net. */
export const VERGE = 18
export const height = (x: number, z: number) => {
  const f = flat(x, z)
  if (!f || f.d > 9) return ground0(x, z)
  const c = onRoad(x, z)
  if (c && c.far < HALF + 3.5) return ground0(x, z)
  if (f.d < 0.2) return f.y
  const y = landAt(x, z)
  return f.d < 6 ? y : lerp(y, ground0(x, z), ramp(6, 9, f.d))
}
const ground0 = (x: number, z: number) => {
  const c = onRoad(x, z)
  if (!c || c.far >= VERGE) return landHeight(x, z)
  if (c.far < HALF + 0.3) return c.y
  const o = c.far - HALF - 0.3, side = landAt(x, z), y = c.far > 12 ? lerp(side, landHeight(x, z), ramp(12, VERGE, c.far)) : side
  return o < 0.9 ? lerp(c.y, y, o / 0.9) : y
}
/** Where it is damp enough for green grass, from 0 to 1. */
export const lush = (x: number, z: number, y = landHeight(x, z)) => Math.min(1, Math.max(0, 0.95 * (1 - ramp(10, 150, shore(x, z))) + 0.35 * (1 - ramp(3, 9, y)) + (fbm(x / 60 + 20, z / 60, 3) - 0.5) * 0.9 - 0.12 + 0.35 * ramp(40, 80, y)))
const inside = marks.filter((m, i) => i < COUNT && i % 3 === 0 && m.s > GROVE.from && m.s < GROVE.to)
/** The land those woods can cover. */
export const PLOT = { x0: Math.min(...inside.map((m) => m.x)) - GROVE.wide - 14, x1: Math.max(...inside.map((m) => m.x)) + GROVE.wide + 14, z0: Math.min(...inside.map((m) => m.z)) - GROVE.wide - 14, z1: Math.max(...inside.map((m) => m.z)) + GROVE.wide + 14 }
/** How deep a place is in those woods, from 0 to 1. The rim is ragged, and a few clearings let the light in. */
export function grove(x: number, z: number) {
  if (x < PLOT.x0 || x > PLOT.x1 || z < PLOT.z0 || z > PLOT.z1) return 0
  let d = 1e9, at = inside[0]
  for (const m of inside) { const q = (m.x - x) ** 2 + (m.z - z) ** 2; if (q < d) { d = q; at = m } }
  d = Math.sqrt(d)
  if (d > GROVE.wide + 14) return 0
  const rim = (fbm(x / 26 + 3, z / 26 + 11, 3) - 0.5) * 38, end = Math.min(at.s - GROVE.from, GROVE.to - at.s)
  return ramp(GROVE.wide, GROVE.wide - 16, d + rim) * ramp(-6, 20, end - Math.max(0, d - 12) * 0.25 + rim * 0.5) * (1 - 0.85 * ramp(0.6, 0.72, fbm(x / 30 + 51, z / 30 + 17, 3)))
}
/** How thickly the trees stand, from 0 to 1. The golden fields stay open. */
export function woods(x: number, z: number, y = landHeight(x, z)) {
  const c = onRoad(x, z), deep = grove(x, z) * (c ? ramp(HALF + 0.6, HALF + 3.2, c.far) : 1)
  return deep > 0 ? Math.max(deep, thicket(x, z, y)) : thicket(x, z, y)
}
/** The same without the deep woods. */
export function thicket(x: number, z: number, y = landHeight(x, z)) {
  const s = shore(x, z), c = onRoad(x, z), f = fbm(x / 95 + 31, z / 95 + 7, 4), up = ramp(24, 42, y)
  if (s < 5) return 0
  const field = ramp(230, 330, z) * (1 - up) * (1 - ramp(740, 800, z)), lake = 1 - ramp(20, 120, s)
  let v = ramp(0.5, 0.62, f + 0.1 * up + 0.05 * lake - 0.2 * field - (steep(x, z) > 0.75 ? 0.3 : 0))
  if (c) v *= ramp(7, 17, c.far)
  // the view over the water stays open
  if (c && c.m.part === 'round' && s < shore(c.m.x, c.m.z)) v *= 0.12
  const t = flat(x, z)
  if (t) v *= ramp(1.5, 7, t.d)
  return v
}
/** How soft the ground is, from 0 to 1: mud on the shore, and how far a place is from the tar. */
export function footing(x: number, z: number) {
  const c = onRoad(x, z), out = c ? ramp(HALF + 0.15, HALF + 1.1, c.far) : 1
  if (!out) return { out: 0, mud: 0, under: 0 }
  const t = flat(x, z), firm = t && t.d < 0 ? 0.3 : 1
  if (firm < 1) return { out: out * firm, mud: 0, under: 0 }
  const s = shore(x, z)
  if (s > 34) return { out, mud: 0, under: 0 }
  const y = landHeight(x, z)
  return { out, mud: out * ramp(1.5, 0.75, y), under: Math.max(0, -y) }
}
/** How high the boards of a ramp lie here, if there is one. They bend up gently and end in the air. */
export function deck(x: number, z: number) {
  for (const r of RAMPS) {
    if ((x - r.x) ** 2 + (z - r.z) ** 2 > 300) continue
    const { on, off } = seen(r, x, z)
    if (on < -r.long || on > 0 || Math.abs(off) > r.wide / 2) continue
    return plank(r, on)
  }
}
const ends = new Map<Ramp, [number, number]>()
/** The height of a ramp's boards so far (0 or less) from its end. */
export function plank(r: Ramp, on: number) {
  let e = ends.get(r)
  if (!e) { const y = (d: number) => height(r.x + Math.sin(r.yaw) * d, r.z + Math.cos(r.yaw) * d); e = [y(-r.long), y(0)]; ends.set(r, e) }
  const t = 1 + on / r.long
  return e[0] + (e[1] - e[0]) * t + r.high * t ** 1.35 + 0.03
}
const rough = (x: number, z: number) => 0.011 * Math.sin(x * 1.13 + z * 0.47) * Math.sin(z * 0.97 - x * 0.29) + 0.006 * Math.sin(x * 2.3 - z * 1.7)
const land = (x: number, z: number) => { const c = onRoad(x, z), out = c ? ramp(HALF + 0.3, HALF + 2.5, c.far) : 1; return height(x, z) + bumps(x, z) + (out && out * ((flat(x, z)?.d ?? 1) < 0 ? 0.35 : 1) * rough(x, z)) }
export const ground: Ground = {
  height: (x, z) => { const up = deck(x, z), y = land(x, z); return up !== undefined && up > y ? up : y },
  launch: (x, z) => deck(x, z) !== undefined,
  soft: (x, z) => {
    if (deck(x, z) !== undefined) return { sink: 0.02 * road.snow, drag: 0.02 * road.snow }
    const f = footing(x, z), wet = road.wet * (1 - f.mud)
    return { sink: f.out * (0.008 + 0.02 * wet) + 0.05 * f.mud + 0.03 * road.snow * (f.out * 0.8 + 0.2), drag: f.out * (0.03 + 0.03 * wet) + 0.11 * f.mud + 0.03 * road.snow + Math.min(0.5, f.under * 0.7), off: f.out }
  },
  grip: (x, z, tyre, speed) => {
    if (deck(x, z) !== undefined) return 0.9 * (1 - 0.25 * road.wet) * (1 - 0.45 * (1 - tyre.snow) * road.snow)
    const c = onRoad(x, z)
    // slowly, the tyres dig in and hold better than at speed, so that the car can pull away on a slope too
    if (!c || c.far > HALF + 0.3) return ((flat(x, z)?.d ?? 1) < 0 ? 0.8 : 0.6) * (1 + 0.5 * (1 - ramp(4, 15, speed))) * (1 - 0.32 * footing(x, z).mud) * (1 - 0.3 * road.wet) * (1 - 0.45 * (1 - tyre.snow) * road.snow)
    const g = 1 - (1 - tyre.wet) * road.wet
    return road.snow ? g + (tyre.snow - g) * road.snow : g
  },
}
export type Wall = { nx: number; nz: number; deep: number }
/** The water and the edge of the map. */
export function wallAt(x: number, z: number, room: number): Wall | undefined {
  const e = 0.5, s = shore(x, z)
  if (s < room - 3) { const gx = shore(x + e, z) - shore(x - e, z), gz = shore(x, z + e) - shore(x, z - e), l = Math.hypot(gx, gz) || 1; return { nx: gx / l, nz: gz / l, deep: room - 3 - s } }
  const b = border(x, z)
  if (b.d < room - 0.1) return { nx: b.nx, nz: b.nz, deep: room - 0.1 - b.d }
}

/**
 * What the wheel would have to do to follow the road from here, in radians. It only counts at speed, on the tar and when the
 * car looks along the road. While a key is held it helps with the bend; with the hands off it also straightens the car.
 */
export function guide(x: number, z: number, yaw: number, speed: number, steer: number) {
  const k = ramp(18, 34, speed), o = k ? onRoad(x, z) : undefined
  if (!o || o.far > HALF + 0.4) return 0
  const at = marks[hop(o.i, Math.round((speed * 0.12) / STEP))], m = marks[hop(o.i, -Math.round((speed * 0.12) / STEP))]
  let off = Math.atan2(o.m.dx, o.m.dz) - yaw
  off = Math.atan2(Math.sin(off), Math.cos(off))
  const way = Math.abs(off) > Math.PI / 2 ? -1 : 1
  if (way < 0) off = off > 0 ? off - Math.PI : off + Math.PI
  if (Math.abs(off) > 0.5) return 0
  const bend = way > 0 ? at.bend : -m.bend, turn = speed * bend * 0.92 + off * (steer ? 0.5 : 2.2)
  return Math.atan((turn * 2.754 * (1 + (speed * speed) / 3200)) / speed) * k * (1 - ramp(0.3, 0.5, Math.abs(off)))
}

/** Street lights: tall ones on the way up the mountain and by the house, low lanterns along the track to the viewpoint. `yaw` is where the arm points. */
export type Post = { x: number; z: number; y: number; yaw: number; low: boolean }
export const POSTS: Post[] = []
{
  const put = (x: number, z: number, y: number, yaw: number, low: boolean) => { if (clear(x, z, 5)) return; if (!low && POSTS.some((p) => Math.hypot(p.x - x, p.z - z) < 22)) return; POSTS.push({ x, z, y, yaw, low }) }
  const along = (from: number, to: number, gap: number, side: number, out: number) => {
    for (let s = from; s <= to; s += gap) { const i = Math.round(s / STEP) % COUNT, m = marks[i], x = m.x + m.dz * side * (HALF + out), z = m.z - m.dx * side * (HALF + out), f = flat(x, z); if (meets(i, x, z, 2) || (f && f.d < 1)) continue; put(x, z, m.y, Math.atan2(-m.dz * side, m.dx * side), false) }
  }
  along(1510, 2326, 92, 1, 2.05)
  along(352, 470, 117, -1, 1.7)
  // in the village
  if (VILLAGE) for (let i = 1; i < STREET.length - 1; i++) { const [x, z] = STREET[i], [ax, az] = STREET[i - 1], [bx, bz] = STREET[i + 1], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, k = i % 2 ? 1 : -1, X = x + dz * k * 4.3, Z = z - dx * k * 4.3; put(X, Z, landAt(x, z), Math.atan2(-dz * k, dx * k), false) }
  for (let i = 12; i < climb.length - 9; i += 32) {
    const a = climb[i - 1], b = climb[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, k = i % 64 === 12 ? 1 : -1
    // on the side that is free, a little outside the gravel
    for (const s of [k, -k]) { const o = 3.4 + 1.1 * (1 - ramp(12, 26, Math.hypot(climb[i].x - 852, climb[i].z + 414))), x = climb[i].x + dz * s * o, z = climb[i].z - dx * s * o, c = onRoad(x, z); if ((c && c.far < HALF + 1.5) || flat(x, z)!.d < 0.4) continue; put(x, z, climb[i].y, Math.atan2(-dz * s, dx * s), true); break }
  }
}
