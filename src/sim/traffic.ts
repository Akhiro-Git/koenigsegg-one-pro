import { CENTRE, knock, type CarState } from './chassis'
import { MEETS, onRoad, roadOf, type Mark } from './land'
import { AVENUE, dive, edges, LANE, nodes, TUNNEL, wallAt, WIDE, type Edge, type Node } from './plan'
import { lightFor } from './signals'

/** Sizes of a kind of vehicle, from the middle: metres to the nose and to the tail, half its width, and its weight. */
export type Size = { front: number; back: number; wide: number; axles: [number, number][]; mass: number; big: boolean }
type Spot = { x: number; z: number; yaw: number }
/** A line that vehicles follow, as points at even steps. */
type Way = { X: Float32Array; Z: Float32Array; step: number; long: number; pace: Float32Array; cars: Vehicle[]; low: boolean; open: boolean }
export type Lane = Way & { kind: 'lane'; a: Node; b: Node; /** the street it ends in, and the one it starts from */ edge?: Edge; out?: Edge; /** the open road it belongs to */ road?: number; index: number; stop: number; turns: Turn[]; most: number }
type Turn = Way & { kind: 'turn'; way: 'left' | 'right' | 'straight'; from: Lane; into: Lane; node: Node; foes: Turn[]; claims: number }
export type Vehicle = Spot & {
  id: number; model: number; size: Size; tint: number; y: number; pitch: number; live: boolean
  on: Lane | Turn; was?: Lane | Turn; next?: Turn; s: number; v: number; go: boolean; since: number; temper: number
  spin: number; steer: number; brake: number; blink: number; stuck: number; honk: boolean
  /** After a crash it slides on its own, until it stands still. */
  loose: boolean; vx: number; vz: number; w: number; rest: number
  pick: number
}

const make = (pts: [number, number][], pace: number, sharp = 2.4): Pick<Way, 'X' | 'Z' | 'step' | 'long' | 'pace' | 'cars'> => {
  const run = [0]
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const long = Math.max(0.02, run.at(-1)!), n = Math.max(2, Math.ceil(long / 2)), step = long / n, X = new Float32Array(n + 1), Z = new Float32Array(n + 1), top = new Float32Array(n + 1).fill(pace)
  let j = 1
  for (let i = 0; i <= n; i++) { const d = Math.min(run.at(-1)!, i * step); while (j < pts.length - 1 && run[j] < d) j++; const k = (d - run[j - 1]) / Math.max(1e-6, run[j] - run[j - 1]); X[i] = pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * k; Z[i] = pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * k }
  for (let i = 2; i < n - 1; i++) { const a = Math.atan2(X[i] - X[i - 2], Z[i] - Z[i - 2]), b = Math.atan2(X[i + 2] - X[i], Z[i + 2] - Z[i]), turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / (2 * step); top[i] = Math.min(pace, Math.sqrt(sharp / Math.max(turn, 1e-4))) }
  return { X, Z, step, long, pace: top, cars: [] }
}
const at = (w: Way, s: number, o: { x: number; z: number }) => {
  const f = Math.max(0, Math.min(w.X.length - 1.0001, s / w.step)), i = Math.floor(f), k = f - i
  o.x = w.X[i] + (w.X[i + 1] - w.X[i]) * k; o.z = w.Z[i] + (w.Z[i + 1] - w.Z[i]) * k
}

/** All lanes of the town and of the roads around it, and every way across its junctions. */
export function buildLanes() {
  const lanes: Lane[] = [], into = new Map<Node, Lane[]>(), from = new Map<Node, Lane[]>()
  const add = (l: Lane) => { lanes.push(l); (into.get(l.b) ?? into.set(l.b, []).get(l.b)!).push(l); (from.get(l.a) ?? from.set(l.a, []).get(l.a)!).push(l) }
  for (const e of edges) if (!e.stub) for (const back of [false, true]) {
    const a = back ? e.b : e.a, b = back ? e.a : e.b, dx = back ? -e.dir[0] : e.dir[0], dz = back ? -e.dir[1] : e.dir[1], arm = (n: Node) => n.arms.find((m) => m.edge === e)!.cut
    const off = e.half === AVENUE ? [2.44, 6.8] : e.half === WIDE ? [2.35] : e.half === LANE ? [1.75] : [2.45], c0 = arm(a), c1 = e.long - arm(b), zebra = !b.under && b.arms.length > 2 && e.half > LANE
    off.forEach((o, index) => {
      const pts: [number, number][] = []
      for (let t = c0; ; t = Math.min(c1, t + 4)) {
        const x = a.x + dx * t, dug = e.tunnel ? Math.min(1, Math.max(0, (x - 74) / 20), Math.max(0, (396 - x) / 20)) : 0, w = o + (index ? -1.35 : -0.45) * dug
        pts.push([x - dz * w, a.z + dz * t + dx * w])
        if (t >= c1) break
      }
      const w = make(pts, e.half === AVENUE ? 14.5 : e.half === WIDE ? 13 : e.half === LANE ? 6.5 : 11)
      add({ ...w, kind: 'lane', a, b, edge: e, out: e, index, stop: w.long - (zebra ? 4.9 : 0.8), turns: [], low: e.tunnel, open: false, most: Math.max(1, Math.floor(w.long / (e.half === AVENUE ? 24 : 30))) })
    })
  }
  // the open roads, from one place where they meet to the next
  const node = (x: number, z: number): Node => ({ x, z, arms: [], under: false, signals: false }), town = (x: number, z: number) => nodes.find((n) => n.x === x && n.z === z)!, pass = roadOf('pass').marks, coast = roadOf('shore').marks, south = roadOf('south').marks, meadow = roadOf('meadow').marks
  const fork = node(MEETS[0].x, MEETS[0].z), bay = node(MEETS[1].x, MEETS[1].z), from_ = (l: Mark[], n: Node) => l.reduce((p, m) => ((m.x - n.x) ** 2 + (m.z - n.z) ** 2 < (p.x - n.x) ** 2 + (p.z - n.z) ** 2 ? m : p)).s
  const cut = (l: Mark[], a?: Node, b?: Node) => l.filter((m) => (!a || m.s > from_(l, a) + 14) && (!b || m.s < from_(l, b) - 14)), gate = { ...pass.at(-1)!, x: 474, z: -60, dx: -1, dz: 0 }
  const stretches: [Node, Node, Mark[]][] = [[town(-90, -60), fork, cut(pass, undefined, fork)], [fork, town(400, -60), [...cut(pass, fork).slice(0, -3), gate]], [fork, bay, cut(coast, undefined, bay).slice(5)], [bay, town(400, 400), cut(coast, bay)], [town(-90, 400), bay, cut(south, undefined, bay)], [town(230, -60), fork, cut(meadow, undefined, fork)]]
  stretches.forEach(([p, q, list], road) => { for (const back of [false, true]) {
    const a = back ? q : p, b = back ? p : q, s = back ? -1 : 1, o = 2.35, pts = (back ? [...list].reverse() : list).map((m): [number, number] => [m.x - m.dz * o * s, m.z + m.dx * o * s]), arm = (n: Node) => n.arms.find((m) => m.edge.stub), first = arm(a), last = arm(b)
    if (first) pts.unshift([a.x + first.out[0] * first.cut - first.out[1] * o, a.z + first.out[1] * first.cut + first.out[0] * o])
    if (last) pts.push([b.x + last.out[0] * last.cut + last.out[1] * o, b.z + last.out[1] * last.cut - last.out[0] * o])
    const w = make(pts, 19, 3.2)
    add({ ...w, kind: 'lane', a, b, edge: last?.edge, out: first?.edge, road, index: 0, stop: w.long - (last ? 4.9 : 0.8), turns: [], low: false, open: true, most: Math.max(1, Math.floor(w.long / 80)) })
  } })
  for (const n of [...nodes, fork, bay]) {
    const all: Turn[] = []
    for (const p of into.get(n) ?? []) for (const q of from.get(n) ?? []) {
      if ((p.edge && p.edge === q.out) || (p.road !== undefined && p.road === q.road)) continue
      const i = p.X.length - 1, x0 = p.X[i], z0 = p.Z[i], x1 = q.X[0], z1 = q.Z[0], ax = p.X[i] - p.X[i - 1], az = p.Z[i] - p.Z[i - 1], bx = q.X[1] - q.X[0], bz = q.Z[1] - q.Z[0], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz)
      const bend = Math.atan2(az * bx - ax * bz, ax * bx + az * bz), way = Math.abs(bend) < 0.5 ? 'straight' : bend > 0 ? 'left' : 'right'
      if (n.under && way !== 'straight') continue
      const two = (l: Lane) => !l.open && l.edge?.half === AVENUE
      if (two(p) && n.arms.length > 2 && way !== 'straight' && p.index !== (way === 'left' ? 0 : 1)) continue
      if (two(q) && (way === 'straight' ? two(p) && q.index !== p.index : q.index !== (way === 'left' ? 0 : 1))) continue
      const d = Math.hypot(x1 - x0, z1 - z0) * (way === 'straight' ? 0.33 : 0.4), pts: [number, number][] = []
      for (let k = 0; k <= 16; k++) { const t = k / 16, u = 1 - t, c = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]; pts.push([c[0] * x0 + c[1] * (x0 + (ax / la) * d) + c[2] * (x1 - (bx / lb) * d) + c[3] * x1, c[0] * z0 + c[1] * (z0 + (az / la) * d) + c[2] * (z1 - (bz / lb) * d) + c[3] * z1]) }
      const t: Turn = { ...make(pts, Math.min(p.pace[0], 12), 2.8), kind: 'turn', way, from: p, into: q, node: n, foes: [], claims: 0, low: p.low && q.low, open: p.open && q.open }
      p.turns.push(t); all.push(t)
    }
    for (const a of all) for (const b of all) {
      if (a.from === b.from) continue
      search: for (let i = 0; i < a.X.length; i++) for (let j = 0; j < b.X.length; j++) if ((a.X[i] - b.X[j]) ** 2 + (a.Z[i] - b.Z[j]) ** 2 < 5.6) { a.foes.push(b); break search }
    }
  }
  return lanes
}

/** What else stands or moves on the road: the player's car and cars that have crashed. */
type Block = Spot & { front: number; back: number; wide: number; v: number; me?: boolean; own?: Vehicle }
export type Crossings = { busy: (n: Node, e: Edge | undefined) => boolean; people: { live: boolean; state: string; x: number; z: number; yaw: number }[] }

/** Drives all other vehicles. `count` of them live around the player. */
export function makeTraffic(sizes: Size[], weights: number[], count: number) {
  const lanes = buildLanes(), cars: Vehicle[] = [], long = lanes.reduce((a, l) => a + l.long, 0), o = { x: 0, z: 0 }, sum = weights.reduce((a, b) => a + b, 0)
  const kind = (max = 9) => { let r = Math.random() * sum, i = 0; for (; i < weights.length - 1; i++) if ((r -= weights[i]) < 0) break; return sizes[i].front > max ? 0 : i }
  for (let i = 0; i < count; i++) { const model = kind(); cars.push({ id: i, model, size: sizes[model], tint: Math.random(), x: 0, y: -50, z: 0, yaw: 0, pitch: 0, live: false, on: lanes[0], s: 0, v: 0, go: false, since: 0, temper: 0.85 + Math.random() * 0.3, spin: 0, steer: 0, brake: 0, blink: 0, stuck: 0, honk: false, loose: false, vx: 0, vz: 0, w: 0, rest: 0, pick: Math.random() }) }

  const leave = (c: Vehicle) => { const l = c.on.cars, i = l.indexOf(c); if (i >= 0) l.splice(i, 1); if (c.go && c.next) c.next.claims--; if (c.on.kind === 'turn') c.on.claims--; else if (c.was?.kind === 'turn') c.was.claims--; c.go = false; c.next = c.was = undefined; c.live = false }
  const choose = (c: Vehicle) => {
    const l = c.on as Lane, fit = l.turns.filter((t) => !c.size.big || !t.into.out || t.into.out.half >= WIDE), list = fit.length ? fit : l.turns
    let r = Math.random() * list.reduce((a, t) => a + (t.way === 'straight' ? 3 : 1), 0)
    c.next = list.find((t) => (r -= t.way === 'straight' ? 3 : 1) < 0) ?? list[0]
    c.blink = 0
  }
  const place = (c: Vehicle, me: Spot, first: boolean, look: number) => {
    for (let n = 0; n < 24; n++) {
      let r = Math.random() * long, i = 0
      for (; i < lanes.length - 1; i++) if ((r -= lanes[i].long) < 0) break
      const l = lanes[i], s = 1 + Math.random() * (l.stop - c.size.front - 2)
      if (s < 1 || l.cars.length >= l.most || (c.size.big && !l.open && l.edge!.half < WIDE)) continue
      at(l, s, o)
      const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz), seen = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - look), Math.cos(Math.atan2(dx, dz) - look))) < 0.75
      if (d > 260 || d < (first ? 20 : seen ? 215 : 80) || l.cars.some((b) => Math.abs(b.s - s) < 10 + b.size.back + c.size.front)) continue
      Object.assign(c, { on: l, was: undefined, s, v: l.pace[0] * 0.7, live: true, loose: false, go: false, stuck: 0, honk: false, rest: 0, w: 0 })
      l.cars.push(c)
      choose(c)
      return
    }
  }

  /** The place `d` metres further along, over the end of the present stretch if need be. */
  const ahead = (c: Vehicle, d: number) => {
    let s = c.s + d
    if (s < 0) { if (c.was) { s += c.was.long; return s < 0 && c.was.kind === 'turn' ? at(c.was.from, c.was.from.long + s, o) : at(c.was, s, o) } at(c.on, 0, o); const x = o.x, z = o.z; at(c.on, 1, o); const k = -s; o.x = x - (o.x - x) * k; o.z = z - (o.z - z) * k; return }
    if (s <= c.on.long) return at(c.on, s, o)
    s -= c.on.long
    const n = c.on.kind === 'lane' ? c.next : c.on.into
    if (!n) return at(c.on, c.on.long, o)
    if (s <= n.long || n.kind === 'lane') return at(n, s, o)
    at(n.into, s - n.long, o)
  }
  const speedAt = (c: Vehicle, d: number) => {
    let s = c.s + d, w: Lane | Turn | undefined = c.on
    while (w && s > w.long) { s -= w.long; w = w === c.on ? (c.on.kind === 'lane' ? c.next : c.on.into) : w.kind === 'turn' ? w.into : undefined }
    return w ? w.pace[Math.min(w.pace.length - 1, Math.floor(s / w.step))] : 99
  }
  const mayGo = (c: Vehicle, n: Turn, far: number, t: number, crossings?: Crossings) => {
    const l = n.from, light = l.edge && n.node.signals ? lightFor(n.node, l.edge, t) : 'green'
    if (light === 'red' || (light === 'amber' && far > (c.v * c.v) / 7 && !(n.way === 'left' && c.since && t - c.since > 5))) return false
    for (const f of n.foes) {
      if (f.claims) return false
      const lit = f.from.edge && n.node.signals ? lightFor(n.node, f.from.edge, t) : 'green'
      if (lit === 'red') continue
      for (const b of f.from.cars) {
        if (b.next !== f || b.loose) continue
        const d = f.from.stop - b.s - b.size.front
        // who turns left lets the others pass; without lights, whoever came first goes first
        if (n.node.signals ? n.way === 'left' && f.way !== 'left' && d < 34 && b.v > 1.5 && d > -2 : d < 9 && b.since && c.since && b.since < c.since - 0.05) return false
      }
    }
    const last = n.into.cars.reduce((a, b) => Math.min(a, b.s - b.size.back - (b.v > 4 ? -6 : 0)), 99)
    if (last < c.size.front + c.size.back + 2.5) return false
    return !crossings || (!crossings.busy(n.node, l.edge) && (n.way === 'straight' || !crossings.busy(n.node, n.into.out)))
  }

  /** One car for this many metres of lane, so that a lonely road in the mountains stays lonely. */
  const APART = 210
  let started = false, room = 0, later = 0
  const spots = lanes.flatMap((l) => Array.from({ length: Math.ceil(l.long / 12) }, (_, i) => { at(l, Math.min(l.long, i * 12), o); return [o.x, o.z] as const }))
  const measure = (x: number, z: number) => { let n = 0; for (const p of spots) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 260 * 260) n += 12; return n / APART }
  const things: Block[] = []
  return {
    cars, lanes,
    /** Clears the roads, for a new start somewhere else. */
    reset() { for (const c of cars) { if (c.live) leave(c); c.y = -50 } started = false },
    update(me: CarState, dt: number, t: number, look = me.yaw, wet = 0, crossings?: Crossings) {
      const spot: Spot = { x: me.p[0], z: me.p[2], yaw: me.yaw }
      things.length = 0
      things.push({ ...spot, front: 2.35, back: 2.45, wide: 1.02, v: me.speed, me: true })
      for (const c of cars) if (c.loose) things.push({ x: c.x, z: c.z, yaw: c.yaw, front: c.size.front, back: c.size.back, wide: c.size.wide, v: 0, own: c })
      if (crossings) for (const p of crossings.people) if (p.live && p.state === 'cross') things.push({ x: p.x, z: p.z, yaw: p.yaw, front: 0.5, back: 0.3, wide: 0.3, v: 0 })
      if (t > later || t < later - 1) { later = t + 0.5; room = measure(spot.x, spot.z) }
      for (const c of cars) {
        if (!c.live) { if (c.id < room) place(c, spot, !started, look); if (!c.live) continue }
        const away = Math.hypot(c.x - spot.x, c.z - spot.z)
        const off = Math.atan2(c.x - spot.x, c.z - spot.z) - look, hidden = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 1
        if (started && c.y > -40 && (away > 285 || (c.id >= room + 1 && away > (hidden ? 45 : 200)))) { leave(c); c.y = -50; continue }
        if (c.loose) { slide(c, dt, away); continue }
        const { size } = c, low = dt * 1
        // how fast the road ahead allows
        let want = 99
        const easy = 1.7 - 0.6 * wet
        for (let d = 0; d < 44; d += 4) want = Math.min(want, Math.sqrt((speedAt(c, d) * c.temper * (1 - 0.18 * wet)) ** 2 + 2 * easy * d))
        // the next one in front
        let gap = 999, theirs = 0
        const see = (b: number, v: number) => { if (b < gap) { gap = b; theirs = v } }
        const scan = (w: Way, base: number, own: boolean) => { for (const b of w.cars) if (b !== c && !b.loose && (!own || b.s > c.s || (b.s === c.s && b.id > c.id))) see(base + b.s - b.size.back - size.front, b.v) }
        scan(c.on, -c.s, true)
        // cars that left the same lane for another street and are not out of the way yet
        const beside = (n: Turn, base: number) => { for (const u of n.from.turns) if (u !== n) for (const b of u.cars) if (b.s - b.size.back < 5.5 && base + b.s > 0) see(base + b.s - b.size.back - size.front, b.v) }
        if (c.on.kind === 'lane') {
          const n = c.next!, far = c.on.stop - c.s - size.front
          if (!c.go) {
            if (far < 14 && !c.since) c.since = t
            if (far < 6 + (c.v * c.v) / 5 && mayGo(c, n, far, t, crossings)) { c.go = true; n.claims++ }
            else see(Math.max(0.05, far + 2), 0)
          }
          if (c.on.long - c.s < 60 && c.go) { beside(n, c.on.long - c.s); scan(n, c.on.long - c.s, false); scan(n.into, c.on.long - c.s + n.long, false) }
          c.blink = c.on.long - c.s < 45 && n.way !== 'straight' ? (n.way === 'left' ? 1 : -1) : 0
        } else { beside(c.on, -c.s); scan(c.on.into, c.on.long - c.s, false) }
        // whatever else is in the way
        let mine = false
        for (const b of things) {
          if (Math.abs(b.x - c.x) + Math.abs(b.z - c.z) > 80) continue
          const s = Math.sin(b.yaw), k = Math.cos(b.yaw)
          for (let d = size.front - 1; d < Math.min(gap + size.front, 8 + c.v * 3.2); d += 1.6) {
            ahead(c, d)
            const dx = o.x - b.x, dz = o.z - b.z, a = dx * k - dz * s, l = dx * s + dz * k
            if (Math.abs(a) < b.wide + size.wide * 0.92 && l < b.front + 0.3 && l > -b.back - 0.3) {
              const was = gap
              see(Math.max(0.05, d - size.front - 0.6), b.v * Math.cos(b.yaw - c.yaw)); mine = gap < was && !!b.me
              break
            }
          }
        }
        const A = size.big ? 1.3 : 2.1 * c.temper, B = 2.8, keep = 2.1 + Math.max(0, c.v * (1.05 + 0.5 * wet) + (c.v * (c.v - theirs)) / (2 * Math.sqrt(A * B)))
        const a = Math.max(-7.5, Math.min(A, A * (1 - (c.v / Math.max(0.5, want)) ** 4 - (gap < 200 ? (keep / Math.max(0.2, gap)) ** 2 : 0))))
        const v = Math.max(0, c.v + a * low)
        c.brake += ((a < -0.7 || v < 0.15 ? 1 : 0) - c.brake) * Math.min(1, dt * 14)
        c.stuck = v < 0.3 && mine && gap < 7 ? c.stuck + dt : 0
        c.honk = c.stuck > 4 && (c.stuck + c.pick * 3) % 5 < 0.9
        c.s += ((c.v + v) / 2) * dt
        c.v = v
        if (c.s > c.on.long) {
          const l = c.on.cars, n = c.on.kind === 'lane' ? c.next! : c.on.into
          l.splice(l.indexOf(c), 1)
          c.s -= c.on.long
          if (n.kind === 'turn' && !c.go) n.claims++
          c.was = c.on; c.on = n; c.go = false; c.since = 0
          n.cars.push(c)
          if (n.kind === 'lane') choose(c)
          else c.next = undefined
        }
        // the junction is free again once the tail has left it
        if (c.on.kind === 'lane' && c.was?.kind === 'turn' && c.s > size.back + 0.5) { c.was.claims--; c.was = undefined }
        const [zf] = size.axles[0], [zr] = size.axles[1]
        ahead(c, zr); const rx = o.x, rz = o.z
        ahead(c, zf); const fx = o.x, fz = o.z, yaw = Math.atan2(fx - rx, fz - rz), ry = high(c.on, rx, rz), fy = high(c.on, fx, fz), k = -zr / (zf - zr)
        ahead(c, zf + 1.6)
        const turn = Math.atan2(o.x - fx, o.z - fz) - yaw
        c.steer += (Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.5)) - c.steer) * Math.min(1, dt * 8)
        c.x = rx + (fx - rx) * k; c.z = rz + (fz - rz) * k; c.y = ry + (fy - ry) * k; c.yaw = yaw
        c.pitch += (Math.atan2(ry - fy, zf - zr) - Math.max(-0.02, Math.min(0.015, a * 0.004)) - c.pitch) * Math.min(1, dt * 7)
        c.spin = (c.spin + (c.v * dt) / size.axles[0][1]) % (Math.PI * 2)
      }
      started = true
    },
    /** Keeps the player's car and the others apart. Gives how hard they hit, 0 to 1. */
    collide(m: CarState): number {
      let hard = 0
      const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), x = m.p[0] - CENTRE.z * sin, z = m.p[2] - CENTRE.z * cos
      for (const c of cars) {
        if (!c.live || Math.abs(c.x - x) + Math.abs(c.z - z) > 14 || Math.abs(c.y - m.p[1] + CENTRE.y) > 2.5) continue
        const h = touch(x, z, sin, cos, c)
        if (!h) continue
        const [nx, nz, deep, px, pz] = h, s0 = Math.sin(c.yaw), c0 = Math.cos(c.yaw)
        if (!c.loose) { c.vx = s0 * c.v; c.vz = c0 * c.v; c.w = 0 }
        const share = c.size.mass / (c.size.mass + 1480), v0 = m.v[0], v2 = m.v[2], w0 = m.w[1]
        m.v[0] -= c.vx; m.v[2] -= c.vz
        const bang = knock(m, nx, nz, deep * 0.6, px - m.p[0], pz - m.p[2]), dx = m.v[0] + c.vx - v0, dz = m.v[2] + c.vz - v2
        m.v[0] = v0 + dx * share; m.v[2] = v2 + dz * share; m.w[1] = w0 + (m.w[1] - w0) * share
        c.x -= nx * deep * 0.45; c.z -= nz * deep * 0.45
        const jx = -dx * share * 1480, jz = -dz * share * 1480, rx = px - c.x, rz = pz - c.z, I = (c.size.mass * ((c.size.front + c.size.back) ** 2 + (c.size.wide * 2) ** 2)) / 12
        if (Math.hypot(dx, dz) > 0.25) {
          c.vx += jx / c.size.mass; c.vz += jz / c.size.mass; c.w = Math.max(-4, Math.min(4, c.w + (rz * jx - rx * jz) / I))
          c.loose = true; c.rest = 0; c.go = c.go || false
        }
        hard = Math.max(hard, bang)
      }
      return hard
    },
  }

  function slide(c: Vehicle, dt: number, away: number) {
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
    let f = c.vx * s + c.vz * k, l = c.vx * k - c.vz * s
    const cut = (v: number, a: number) => Math.sign(v) * Math.max(0, Math.abs(v) - a * dt)
    f = cut(f, 4.2); l = cut(l, 7.5); c.w = cut(c.w * Math.exp(-0.8 * dt), 1.6)
    c.vx = f * s + l * k; c.vz = f * k - l * s
    c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.w * dt
    c.spin += (f * dt) / c.size.axles[0][1]
    c.brake = 1; c.blink = 2; c.honk = false
    for (const e of [c.size.front - 0.4, 0, 0.4 - c.size.back]) {
      const w = wallAt(c.x + Math.sin(c.yaw) * e, c.z + Math.cos(c.yaw) * e, c.size.wide, c.y)
      if (!w) continue
      c.x += w.nx * w.deep; c.z += w.nz * w.deep
      const into = c.vx * w.nx + c.vz * w.nz
      if (into < 0) { c.vx -= w.nx * into * 1.2; c.vz -= w.nz * into * 1.2; c.w *= 0.7 }
    }
    c.v = f
    c.rest = Math.hypot(f, l) < 0.15 ? c.rest + dt : 0
    if (c.rest < 3) return
    // a light touch: it drives on when it still stands in its lane
    let best = 9, bs = c.s
    for (let d = -9; d < 9; d += 0.5) { const q = c.s + d; if (q < 0 || q > c.on.long) continue; at(c.on, q, o); const e = Math.hypot(o.x - c.x, o.z - c.z); if (e < best) { best = e; bs = q } }
    at(c.on, bs + 1, o); const x = o.x, z = o.z; at(c.on, bs, o)
    const turn = Math.atan2(x - o.x, z - o.z) - c.yaw
    if (best < 0.45 && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.12) { c.loose = false; c.s = bs; c.v = 0; c.blink = 0; return }
    if (away > 130 && c.rest > 20) { leave(c); c.y = -50 }
  }
}
const high = (w: Way, x: number, z: number) => (w.low ? dive(x) : w.open ? onRoad(x, z)?.y ?? 0 : Math.abs(z - TUNNEL.z) < 5 && x > TUNNEL.from && x < TUNNEL.down ? dive(x) : 0)

/** Whether the player's box and a vehicle overlap: the way out for the player, how deep, and where they touch. */
function touch(x: number, z: number, sin: number, cos: number, c: Vehicle): [number, number, number, number, number] | undefined {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw), mid = (c.size.front - c.size.back) / 2, bx = c.x + s * mid, bz = c.z + k * mid, L = (c.size.front + c.size.back) / 2, W = c.size.wide, PL = 2.25, PW = 1.0
  const dx = x - bx, dz = z - bz
  let deep = 1e9, nx = 0, nz = 0
  for (const [ax, az] of [[sin, cos], [cos, -sin], [s, k], [k, -s]]) {
    const d = dx * ax + dz * az, r = PL * Math.abs(sin * ax + cos * az) + PW * Math.abs(cos * ax - sin * az) + L * Math.abs(s * ax + k * az) + W * Math.abs(k * ax - s * az), o = r - Math.abs(d)
    if (o <= 0) return
    if (o < deep) { deep = o; const g = Math.sign(d) || 1; nx = ax * g; nz = az * g }
  }
  // the touching place: corners of each that lie inside the other
  let px = 0, pz = 0, n = 0
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const qx = x + cos * PW * a + sin * PL * b, qz = z - sin * PW * a + cos * PL * b, ex = qx - bx, ez = qz - bz
    if (Math.abs(ex * k - ez * s) < W + 0.05 && Math.abs(ex * s + ez * k) < L + 0.05) { px += qx; pz += qz; n++ }
    const ux = bx + k * W * a + s * L * b, uz = bz - s * W * a + k * L * b, fx = ux - x, fz = uz - z
    if (Math.abs(fx * cos - fz * sin) < PW + 0.05 && Math.abs(fx * sin + fz * cos) < PL + 0.05) { px += ux; pz += uz; n++ }
  }
  return n ? [nx, nz, deep, px / n, pz / n] : [nx, nz, deep, (x + bx) / 2, (z + bz) / 2]
}
