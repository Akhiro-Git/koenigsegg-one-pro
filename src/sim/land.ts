/** The country around the town: a lake, a mountain with a pass over it, a road along the cliffs, the sea all round, and a test track. Metres. */
type P = [number, number]
export const HALF = 4.7, SEA = -3.4
/** The flat rectangle in which the town stands. */
export const TOWN = { x0: -116, x1: 465, z0: -82, z1: 464 }
export const inTown = (x: number, z: number) => x > TOWN.x0 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1
/** The proving ground on the inland side, reached through the avenue that leads out of the underpass. */
export const TRACK = { x0: 560, x1: 1010, z0: -330, z1: 210, gate: -60, half: 7 }
/** Where the pass opens into the lane that leads to the test track. */
export const MOUTH = { x0: 474, x1: 496 }

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b }
export const fbm = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.27 + noise(x * 4.4, z * 4.4) * 0.13 + noise(x * 9, z * 9) * 0.05
const ramp = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

// ---- the lake
export const LAKE = { x: -285, z: 132, wide: 122, long: 212, level: -0.32, island: { x: -318, z: 60, r: 9 } }
/** How far a place is from the shore of the lake; below 0 it is in the water. */
export function shore(x: number, z: number) {
  const u = (x - LAKE.x) / LAKE.wide, v = (z - LAKE.z) / LAKE.long, p = Math.hypot(u, v)
  if (p > 1.7) return (p - 1) * LAKE.wide
  if (p < 0.02) return -60
  const a = Math.atan2(v, u), k = 1 + 0.075 * Math.sin(2 * a + 2.4) + 0.055 * Math.sin(3 * a + 0.6) + 0.028 * Math.sin(5 * a + 1.9), i = Math.hypot(x - LAKE.island.x, z - LAKE.island.z) - LAKE.island.r
  return Math.max((p - k) / Math.hypot(u / p / LAKE.wide, v / p / LAKE.long), -i)
}
/** The bank falls gently to the water, and on below it. */
export const BANK = 0.14
export const bed = (d: number) => { const t = Math.max(0, Math.min(1, (7 - d) / 24)); return BANK - 3 * t * t * (3 - 2 * t) - 0.06 * ramp(13, 18, d) }

// ---- the roads
/** Places a road goes through, with its height. `rest` marks a viewpoint: its middle, its side (1 is left), and its length. */
type Way = { pts: [number, number, number][]; /** climbs evenly from the first of these places to the second and down to the third */ climb?: { from: P; over: P; to: P; high: number }; rest?: { x: number; z: number; side: number; long: number }[] }
const WAYS: Record<'pass' | 'shore' | 'south' | 'meadow', Way> = {
  pass: {
    pts: [[-90, -82, 0], [-90, -120, 0], [-92, -190, 0], [-104, -320, 0], [-150, -428, 0], [-128, -536, 0], [-22, -582, 0], [92, -562, 0], [156, -612, 0], [104, -690, 0], [-22, -696, 0], [-78, -764, 0], [-2, -830, 0], [130, -800, 0], [240, -842, 0], [288, -930, 0], [226, -1012, 0], [252, -1100, 0], [372, -1114, 0], [484, -1040, 0], [566, -930, 0], [652, -858, 0], [668, -742, 0], [584, -650, 0], [548, -540, 0], [506, -400, 0], [494, -230, 0], [485, -120, 0], [485, -68, 0]],
    climb: { from: [-104, -320], over: [252, -1100], to: [493, -170], high: 116 },
    rest: [{ x: 40, z: -697, side: 1, long: 54 }, { x: 226, z: -1016, side: -1, long: 48 }],
  },
  shore: { // along the lake, and on over the cliffs
    pts: [[-104, -320, 0], [-180, -304, 0], [-272, -262, 0], [-374, -178, 0], [-432, -60, 0], [-447, 100, 0], [-440, 280, 0], [-422, 390, 0], [-420, 440, 0], [-420, 480, 0.3], [-431, 545, 4], [-411, 620, 10], [-436, 700, 16], [-414, 780, 21], [-424, 860, 25], [-370, 925, 27], [-300, 905, 28], [-285, 835, 30], [-240, 800, 33], [-190, 845, 35], [-150, 915, 33], [-70, 935, 28], [5, 880, 24], [90, 905, 25], [170, 950, 21], [265, 930, 15], [335, 865, 11], [345, 780, 9], [405, 715, 7], [425, 630, 5], [396, 550, 2], [400, 480, 0.3], [400, 440, 0]],
    rest: [{ x: -196, z: 840, side: 1, long: 40 }],
  },
  meadow: { pts: [[230, -82, 0], [232, -140, 0], [206, -214, 0], [122, -268, 0], [14, -300, 0], [-104, -320, 0]] },
  south: { pts: [[-112, 400, 0], [-170, 401, 0], [-250, 410, 0], [-330, 420, 0], [-421, 422, 0]] },
}
/** The places where two of these roads meet, and where they leave the town: the ground there is flat and all tar. */
export const MEETS = [{ x: -104, z: -320, r: 15 }, { x: -421, z: 422, r: 14 }, { x: 485, z: -76, r: 13 }]
export type Mark = { x: number; y: number; z: number; dx: number; dz: number; bank: number; s: number; /** extra room to the left and to the right */ l: number; r: number; /** what stands on each side: nothing, a rail, a wall */ left: 0 | 1 | 2; right: 0 | 1 | 2 }
export type Road = { name: keyof typeof WAYS; marks: Mark[] }

let pass: Mark[] | undefined
/** The mountain and the hills, before the roads are cut into them. */
function wild(x: number, z: number): number {
  // it is an island, so on every side the land ends in the sea
  const west = -486 - 52 * (1 - ramp(380, 520, z)) - 40 * ramp(-200, -700, z), coast = ramp(west + 16 * Math.sin(z / 61) + 12 * noise(x / 19, z / 23), west + 34, x) * (1 - ramp(966, 992 + 14 * Math.sin(x / 83), z)) * ramp(-1262 - 30 * Math.sin(x / 97), -1200 - 22 * Math.sin(x / 61), z) * (1 - ramp(1085 + 20 * Math.sin(z / 71), 1150, x))
  const south = (6 + fbm(x / 130, z / 130) * 58) * ramp(470, 640, z) * (1 - 0.75 * ramp(250, 520, x)) + fbm(x / 21, z / 21) * 3 * ramp(470, 540, z)
  const ridge = 1 - Math.abs(2 * fbm(x / 95 + 7, z / 95) - 1), hill = (cx: number, cz: number, high: number, wide: number, long: number) => { const d = Math.hypot((x - cx) / wide, (z - cz) / long); return high * Math.exp(-(d ** 1.6) * 1.1) * (0.68 + 0.5 * ridge) }
  // the mountain grows out of the road that climbs it, so that the slopes between its bends are even
  let north = 0
  if (z < -190 && pass) {
    let sum = 0, all = 0, close = 1e9
    for (const m of pass) { const d = (m.x - x) ** 2 + (m.z - z) ** 2, w = 1 / (d + 2200) ** 2; sum += m.y * w; all += w; if (d < close) close = d }
    close = Math.sqrt(close)
    const free = ramp(10, 120, close)
    north = ramp(-190, -330, z) * (sum / all) * Math.exp(-((close / 190) ** 2)) + free * (hill(80, -955, 178, 120, 100) + hill(-250, -790, 96, 190, 170) + hill(770, -590, 86, 170, 150) + hill(330, -760, 40, 130, 90) + hill(420, -1180, 30, 200, 60)) + ramp(-350, -560, z) * (4 + 16 * fbm(x / 120 + 3, z / 120)) * free + ramp(-420, -620, z) * ramp(14, 70, close) * (16 * (ridge - 0.45) + 13 * (fbm(x / 33, z / 33) - 0.5))
  }
  // meadows between the town and the mountain, rolling a little
  const meadow = 0.1 + ramp(-130, -330, z) * 3.4 * fbm(x / 74, z / 74) * ramp(18, 90, shore(x, z))
  let y = z > 300 ? Math.max(0.1, south) : meadow + north
  if (x > 440) { // the plain around the track is flat, and hills close it off
    const T = TRACK, out = Math.max(T.x0 - 30 - x, x - T.x1 - 25, T.z0 - 25 - z, z - T.z1 - 25), rise = Math.max(0, out)
    y = Math.max(z > 470 ? south : 0, ramp(0, 150, rise) * (8 + 40 * fbm(x / 110, z / 110)) * ramp(-60, 60, z) * (z > 470 ? ramp(440, 600, x) : ramp(465, 540, x))) + (z < -40 ? (meadow + north) * ramp(0, 90, rise) : 0)
    if (rise === 0) y = -0.06
  }
  return y * coast + (-9 - 6 * noise(x / 30, z / 30)) * (1 - coast)
}

const spline = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
function layRoad(name: Road['name'], { pts, climb, rest }: Way): Road {
  const raw: { x: number; z: number; y: number }[] = []
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 40; k++) {
    const w = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]], t = k / 40
    const [px, py, pz] = [0, 2, 1].map((j) => spline(w[0][j], w[1][j], w[2][j], w[3][j], t)); raw.push({ x: px, z: pz, y: py })
  }
  const e = pts.at(-1)!
  raw.push({ x: e[0], z: e[1], y: e[2] })
  // even steps of 3 metres
  const out: Mark[] = []
  let s = 0, next = 0
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1], b = raw[i], l = Math.hypot(b.x - a.x, b.z - a.z)
    while (next <= s + l) { const t = (next - s) / l, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; out.push({ x, z, y: a.y + (b.y - a.y) * t, dx: 0, dz: 1, bank: 0, s: next, l: 0, r: 0, left: 0, right: 0 }); next += 3 }
    s += l
  }
  const n = out.length
  if (climb) {
    const place = ([x, z]: P) => out.reduce((p, m) => ((m.x - x) ** 2 + (m.z - z) ** 2 < (p.x - x) ** 2 + (p.z - z) ** 2 ? m : p)).s, a = place(climb.from) + 30, b = place(climb.over), c = place(climb.to), W = 0.1
    // an even slope that starts and ends softly
    const even = (t: number) => { const u = Math.max(0, Math.min(1, t)), k = 1 / (1 - W); return u < W ? (k * u * u) / (2 * W) : u > 1 - W ? 1 - (k * (1 - u) ** 2) / (2 * W) : k * (u - W / 2) }
    for (const m of out) m.y = climb.high * (m.s < b ? even((m.s - a) / (b - a)) : 1 - even((m.s - b) / (c - b)))
  }
  out.forEach((m, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); m.dx = (b.x - a.x) / l; m.dz = (b.z - a.z) / l })
  // the road leans into its bends a little, but not where another road joins
  const lean = out.map((m, i) => { if (MEETS.some((q) => Math.hypot(q.x - m.x, q.z - m.z) < 42)) return 0; const a = out[Math.max(0, i - 4)], b = out[Math.min(n - 1, i + 4)], turn = Math.atan2(a.dz * b.dx - a.dx * b.dz, a.dx * b.dx + a.dz * b.dz); return Math.max(-0.05, Math.min(0.05, -turn * 0.09)) })
  out.forEach((m, i) => { let c = 0, v = 0; for (let k = -5; k <= 5; k++) if (lean[i + k] !== undefined) { v += lean[i + k]; c++ } m.bank = (v / c) * Math.min(1, i / 12, (n - 1 - i) / 12) })
  for (const q of rest ?? []) {
    let mid = 0, d = 1e9
    out.forEach((m, i) => { const f = (m.x - q.x) ** 2 + (m.z - q.z) ** 2; if (f < d) { d = f; mid = i } })
    out.forEach((m, i) => { const w = 9 * (1 - ramp(q.long / 2 - 8, q.long / 2 + 8, Math.abs(i - mid) * 3)); if (w > 0.01) { if (q.side > 0) m.l = w; else m.r = w; m.bank *= 1 - w / 9 } })
  }
  return { name, marks: out }
}
export const roads: Road[] = (Object.keys(WAYS) as Road['name'][]).map((k) => layRoad(k, WAYS[k]))
pass = roads[0].marks.filter((_, i) => i % 5 === 0)
export const roadOf = (n: Road['name']) => roads.find((r) => r.name === n)!

const CELL = 30, near = new Map<number, [Road, number][]>(), key = (x: number, z: number) => Math.floor(x / CELL + 500) * 2000 + Math.floor(z / CELL + 500)
for (const r of roads) r.marks.forEach((m, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(m.x + a * CELL, m.z + b * CELL), l = near.get(k); if (l) l.push([r, i]); else near.set(k, [[r, i]]) } })
export type On = { y: number; off: number; m: Mark; i: number; road: Road }
/** Where a place is along the nearest road: the height there, and how far it is to the left of the middle. */
export function onRoad(x: number, z: number): On | undefined {
  const l = near.get(key(x, z))
  if (!l) return
  let best = 2500, road: Road | undefined, at = -1
  for (const [r, i] of l) { const m = r.marks[i], d = (m.x - x) ** 2 + (m.z - z) ** 2; if (d < best) { best = d; at = i; road = r } }
  if (!road) return
  const marks = road.marks, m = marks[at], t = (x - m.x) * m.dx + (z - m.z) * m.dz, o = marks[Math.max(0, Math.min(marks.length - 1, at + Math.sign(t)))], k = Math.min(1, Math.abs(t) / 3), dx = m.dx + (o.dx - m.dx) * k, dz = m.dz + (o.dz - m.dz) * k, mx = m.x + (o.x - m.x) * k, mz = m.z + (o.z - m.z) * k
  const off = (x - mx) * dz - (z - mz) * dx
  return { y: m.y + (o.y - m.y) * k + off * (m.bank + (o.bank - m.bank) * k), off, m, i: at, road }
}
/** The shape of the land, away from the streets. */
function landAt(x: number, z: number): number {
  if (inTown(x, z)) return -2.5 // under the streets
  let y = wild(x, z)
  // by the cliffs the ground falls away, so that the water can be seen from the road
  if (z > 470) {
    const c = onRoad(x, z), k = ramp(470, 540, z)
    if (c) {
      const toWest = x < -380 ? c.m.x - x : 0, toNorth = z - c.m.z, a = 1 - ramp(900, 960, z), b = ramp(868, 898, z), fall = Math.max(ramp(8, 26, toWest) * a, ramp(8, 26, toNorth) * b) * k
      y += (Math.min(y, c.y - 1.2) - y) * Math.max(ramp(0, 7, toWest) * a, ramp(0, 7, toNorth) * b) * k
      y -= fall * (y + 9)
      return (c.y - 0.45) + (y - c.y + 0.45) * ramp(7.5, fall > 0 ? 24 : 58, Math.abs(c.off) - (c.off > 0 ? c.m.l : c.m.r))
    } else if (x < -440 || z > 960) y -= (y + 9) * k
  }
  const s = shore(x, z)
  if (s < 60) y += (BANK - 0.04 - y) * (1 - ramp(16, 60, s))
  // every road nearby pulls the ground to its own height, the closest one the most
  let sum = 0, all = 0, open = 1, sink = 0
  for (const [r, i] of near.get(key(x, z)) ?? []) {
    if (i % 2) continue
    const m = r.marks[i], ax = x - m.x, az = z - m.z, off = ax * m.dz - az * m.dx, d = Math.max(0, Math.hypot(ax, az) - (off > 0 ? m.l : m.r)), w = 1 / (d * d + 4) ** 3
    if (d > 32) continue
    sum += (m.y + Math.max(-9, Math.min(9, off)) * m.bank) * w; all += w
    sink = Math.max(sink, Math.max(m.l, m.r) / 30)
    open = Math.min(open, ramp(10.5, 32, d))
  }
  if (all) { const to = sum / all; const down = to - 0.14 - 0.22 * ramp(1, 5, to) - sink; y = down + (y - down) * open }
  // the tar where roads meet lies on top of the land
  for (const m of MEETS) { const d = Math.hypot(m.x - x, m.z - z); y = Math.min(y, -0.2 + ramp(m.r + 8, m.r + 40, d) * 999) }
  return y
}

/** The land as a net of points, which is what is drawn and what the wheels roll on. */
export const NET = { step: 7, x0: -697, z0: -1356, nx: 270, nz: 348 }
let net: Float32Array | undefined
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
const meets = (x: number, z: number) => MEETS.some((m) => (m.x - x) ** 2 + (m.z - z) ** 2 < m.r * m.r)
/** The widening where the avenue leaves the town for the mountain. */
const apron = (x: number, z: number) => z <= TOWN.z0 && z > TOWN.z0 - 24 && Math.abs(x + 90) < 9.4 - ((TOWN.z0 - z) / 24) * 4.7
const gate = (x: number, z: number) => x >= TOWN.x1 && x < TRACK.x0 + 5 && Math.abs(z - TRACK.gate) < TRACK.half + 1.5
/** The ground outside the town, and whether it is tar. */
export function openGround(x: number, z: number): { y: number; tar: boolean } {
  if (meets(x, z) || apron(x, z) || gate(x, z) || (x > TRACK.x0 - 5 && x < TRACK.x1 + 5 && z > TRACK.z0 - 5 && z < TRACK.z1 + 5)) return { y: 0, tar: true }
  const c = onRoad(x, z)
  if (c) {
    const o = Math.abs(c.off) - (c.off > 0 ? c.m.l : c.m.r) - HALF
    if (o < 0.3 && c.i > 0 && c.i < c.road.marks.length - 1) return { y: c.y, tar: true }
    if (o < 1.4) return { y: Math.max(c.y - ((o - 0.3) / 1.1) * 0.32, landHeight(x, z)), tar: false }
  }
  const s = shore(x, z)
  return { y: s < 18 ? bed(s) : landHeight(x, z), tar: false }
}

// where a road runs along a slope it gets a rail on the side that falls, and a wall on the side that rises
for (const { marks } of roads) for (const side of ['left', 'right'] as const) {
  const s = side === 'left' ? 1 : -1, want = marks.map((m): 0 | 1 | 2 => {
    if (inTown(m.x, m.z) || m.y < 0.05 && Math.abs(m.z) < 470 || MEETS.some((q) => Math.hypot(q.x - m.x, q.z - m.z) < 30)) return 0
    const w = HALF + (s > 0 ? m.l : m.r), diff = (d: number) => landAt(m.x + m.dz * s * d, m.z - m.dx * s * d) - m.y
    const steep = m.y > 9 ? 0.5 : 1
    return diff(w + 9) < -steep || diff(w + 18) < -2.6 * steep ? 1 : diff(w + 14) > 2.6 ? 2 : 0
  })
  // no gaps shorter than 30 metres, and nothing shorter than 15
  for (const [gap, least] of [[true, 10], [false, 5]] as const) for (let i = 0; i < want.length;) { let e = i; while (e < want.length && !want[e] === !want[i]) e++; if (!want[i] === gap && e - i < least && i > 0 && e < want.length) for (let k = i; k < e; k++) want[k] = gap ? want[i - 1] : 0; i = Math.max(e, i + 1) }
  marks.forEach((m, i) => { m[side] = want[i] })
}

type Wall = { nx: number; nz: number; deep: number }
/** What the car cannot get through outside the town: rails, walls, barriers and deep water. */
export function openWall(x: number, z: number, room: number): Wall | undefined {
  const T = TRACK, a = z - T.gate, away = Math.abs(a)
  if (x > TOWN.x1 - 4 && x < T.x0) {
    const gap = a < 0 && x > MOUTH.x0 && x < MOUTH.x1
    if (!gap && away > T.half - room && away < T.half + 0.6 + room) return away < T.half + 0.3 ? { nx: 0, nz: -Math.sign(a), deep: away - T.half + room } : { nx: 0, nz: Math.sign(a), deep: T.half + 0.6 + room - away }
    if (away <= T.half) return
  }
  if (x > T.x0 - 0.6 - room && x < T.x1 + 0.6 + room && z > T.z0 - 0.6 - room && z < T.z1 + 0.6 + room) {
    const list: [number, number, number][] = [[1, 0, x - T.x0], [-1, 0, T.x1 - x], [0, 1, z - T.z0], [0, -1, T.z1 - z]], [nx, nz, d] = list.reduce((p, q) => (q[2] < p[2] ? q : p))
    if (nx === 1 && away < T.half - room) return
    if (d > -0.3) return d < room ? { nx, nz, deep: room - d } : undefined
    return { nx: -nx, nz: -nz, deep: d + 0.6 + room }
  }
  const c = onRoad(x, z)
  if (c && (c.off > 0 ? c.m.left : c.m.right)) {
    const s = Math.sign(c.off), o = Math.abs(c.off), most = HALF + (s > 0 ? c.m.l : c.m.r) + 0.75
    if (o > most - room && o < most + 1 + room) return o < most + 0.5 ? { nx: -c.m.dz * s, nz: c.m.dx * s, deep: o - most + room } : { nx: c.m.dz * s, nz: -c.m.dx * s, deep: most + 1 + room - o }
  }
  const e = 0.5, uphill = (h: (x: number, z: number) => number, deep: number): Wall => { const gx = h(x + e, z) - h(x - e, z), gz = h(x, z + e) - h(x, z - e), l = Math.hypot(gx, gz) || 1; return { nx: gx / l, nz: gz / l, deep } }
  const s = shore(x, z)
  if (s < room - 5) return uphill(shore, room - 5 - s) // the car can wade in a little, no further
  if (s > 30) { const h = landHeight(x, z); if (h < SEA - 0.5) return uphill(landHeight, Math.min(3, (SEA - 0.5 - h) * 3)) }
}
export type { P }
