import { dice } from './noise'
import type { Motion } from './physics'
import { coast, GATES, sample, Track, valley, pass, south, type Point } from './track'

/** The other cars. Each follows a closed route in its own lane, turning from one road to another where they meet. */
type Route = Track & { limit: number[] }
export type Other = {
  route: Route
  at: number // where along the route, counted in points
  speed: number; cruise: number
  shove: number // knocked out of its lane, and steering back
  braking: boolean; kind: number; tint: number; spin: number; horn: number; wait: number
} & Point
export const LENGTHS = [4, 4.7, 5]
const LANE = 3.1, PLAYER = { long: 4.5, wide: 2 }, TURN = 9

/** The right-hand lane from one place on a road to another, as points for the route to go through. */
function lane(t: Track, from: number, to: number) {
  const way = t.closed ? 1 : Math.sign(to - from), out: number[][] = []
  return (dir: 1 | -1 = way as 1 | -1) => {
    const long = t.closed ? (((to - from) * dir) % t.count + t.count) % t.count || t.count : Math.abs(to - from), cut = Math.round(TURN / t.step)
    for (let k = cut; k <= long - cut; k += 4) {
      const p = t.pts[t.index(from + k * dir)], off = -LANE * dir
      out.push([p.x + Math.cos(p.yaw) * off, p.z - Math.sin(p.yaw) * off, p.y])
    }
    return out
  }
}
function route(...parts: number[][][]): Route {
  const { pts, length } = sample(parts.flat(), true), t = new Track(pts, true, length) as Route
  // slower through bends, and braking in time for them
  t.limit = pts.map((p, i) => { const q = pts[(i + 3) % pts.length], bend = Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))) / (3 * t.step); return Math.sqrt(3.6 / Math.max(bend, 0.004)) })
  for (let i = pts.length * 2; i > 0; i--) { const a = (i - 1) % pts.length, b = i % pts.length; t.limit[a] = Math.min(t.limit[a], Math.sqrt(t.limit[b] ** 2 + 2 * 2 * t.step)) }
  return t
}
function makeRoutes() {
  const { west, east, north, south: bay } = GATES, end = (t: Track) => t.count - 1
  const onValley = (t: Track) => valley.nearest(t.pts[0].x, t.pts[0].z).index, P = onValley(pass), S = onValley(south)
  return [
    route(lane(coast, 0, 0)(1)),
    route(lane(coast, 0, 0)(-1)),
    route(lane(coast, west, east)(1), lane(valley, end(valley), 0)()),
    route(lane(valley, 0, end(valley))(), lane(coast, east, west)(-1)),
    route(lane(valley, 0, P)(), lane(pass, 0, end(pass))(), lane(coast, north, west)(1)),
    route(lane(coast, east, bay)(-1), lane(south, end(south), 0)(), lane(valley, S, end(valley))()),
  ]
}

export function makeTraffic(count: number): Other[] {
  const roll = dice(4242), routes = makeRoutes(), share = [0, 1, 2, 3, 4, 5, 0, 1, 3, 2, 0, 1, 5, 4], used = routes.map(() => 0)
  return Array.from({ length: count }, (_, i) => {
    const n = share[i % share.length], r = routes[n], cruise = 16 + roll() * 6, at = ((used[n]++ * 0.31 + 0.11 + roll() * 0.06) % 1) * r.count
    return { route: r, at, speed: Math.min(cruise, r.limit[Math.floor(at)]), cruise, shove: 0, braking: false, kind: [1, 1, 0, 0, 2, 2, 1, 0, 0, 1][i % 10], tint: roll(), spin: 0, horn: 0, wait: 0, ...r.spot(at) } as Other
  })
}


/** y is the player's height. care is how much slower everyone goes, from 0 to 1. */
export function stepTraffic(cars: Other[], m: Motion, y: number, care: number, dt: number) {
  let knock = 0, honk = 0
  cars.forEach((c, n) => {
    const size = LENGTHS[c.kind], r = c.route
    let room = Infinity, pace = c.cruise
    /** Something ahead on the route, or about to be, sets the pace. */
    const see = (x: number, z: number, speed: number, long: number, keep: number) => {
      if (Math.abs(x - c.x) > 70 || Math.abs(z - c.z) > 70) return Infinity
      const p = r.nearest(x, z), ahead = r.apart(c.at, p.at)
      if (ahead <= 0.5 || p.far > 2.3 + Math.abs(c.shove)) return Infinity
      const gap = ahead - (size + long) / 2 - keep
      if (gap < room) { room = gap; pace = Math.max(0, speed) }
      return gap
    }
    cars.forEach((o, k) => {
      if (o === c || Math.abs(o.y - c.y) > 4) return
      const with_ = Math.cos(o.yaw - c.yaw)
      // where two roads cross, one of the two waits, though not for ever
      if (with_ > 0.6 || (n > k && c.wait < 5)) see(o.x, o.z, o.speed * with_, LENGTHS[o.kind], 0)
    })
    if (Math.abs(y - c.y) < 3) {
      const theirs = m.vx * Math.sin(c.yaw) + m.vz * Math.cos(c.yaw), behind = Math.cos(m.yaw - c.yaw) > 0.5
      const gap = see(m.x, m.z, theirs, PLAYER.long, behind ? 7 : 1.5) // room for the camera, which rides behind the player
      if (c.speed - theirs > 6 && gap / (c.speed - theirs) < 2 && c.horn <= 0) { honk = Math.max(honk, 1 - gap / 110); c.horn = 9 }
    }
    c.horn -= dt
    const cruise = Math.min(c.cruise * (1 - 0.35 * care), r.limit[Math.floor(c.at) % r.count] * (1 - 0.2 * care)), safe = 3 + c.speed * 1.1
    const goal = room < safe ? Math.min(cruise, Math.max(0, pace + (room - 3) * 0.6)) : room < safe * 2.5 ? Math.min(cruise, pace + (room - safe) * 0.35) : cruise
    const change = Math.max(-9 * dt, Math.min(2.4 * dt, goal - c.speed))
    c.braking = change < -1.2 * dt || c.speed < 0.3
    c.speed = Math.max(0, c.speed + change)
    c.wait = c.speed < 0.5 ? c.wait + dt : 0
    c.shove *= Math.exp(-dt * Math.min(1.4, c.speed * 0.25))
    c.at = (c.at + (c.speed * dt) / r.step) % r.count
    c.spin = (c.spin + (c.speed / 0.32) * dt) % (Math.PI * 2)
    const p = r.spot(c.at)
    Object.assign(c, p)
    c.x += Math.cos(p.yaw) * c.shove
    c.z -= Math.sin(p.yaw) * c.shove

    // a bump: whichever side overlaps least is the side that was hit
    if (Math.abs(y - c.y) > 1.6 || Math.hypot(c.x - m.x, c.z - m.z) > 6) return
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = fz, lz = -fx // ahead of the other car, and to its left
    const along = (c.x - m.x) * fx + (c.z - m.z) * fz, across = (c.x - m.x) * lx + (c.z - m.z) * lz
    const turned = Math.abs(Math.sin(m.yaw - c.yaw)), long = PLAYER.long * (1 - turned) + PLAYER.wide * turned, wide = PLAYER.wide * (1 - turned) + PLAYER.long * turned
    const deep = (long + size) / 2 - Math.abs(along), beside = (wide + 1.8) / 2 - Math.abs(across)
    if (deep <= 0 || beside <= 0) return
    let vf = m.vx * fx + m.vz * fz, vl = m.vx * lx + m.vz * lz
    if (beside < deep * 0.6) {
      const s = Math.sign(across) || 1
      m.x -= lx * s * beside * 0.7
      m.z -= lz * s * beside * 0.7
      c.shove += s * beside * 0.3
      const into = vl * s
      if (into > 0) {
        vl -= s * into * 1.3
        c.shove += s * Math.min(0.5, into * 0.08)
        knock = Math.max(knock, Math.min(1, into / 9))
      }
      vf += (c.speed - vf) * 0.6 * dt
    } else {
      const s = Math.sign(along) || 1, into = (vf - c.speed) * s
      m.x -= fx * s * deep
      m.z -= fz * s * deep
      if (into > 0) { // the player loses most of the difference and the other car is pushed the same way
        vf = s < 0 ? -Math.min(4, into * 0.1) : c.speed - into * 0.12
        c.speed = s > 0 ? c.speed + into * 0.35 : 0
        c.shove += (Math.sign(across) || 1) * Math.min(0.5, into * 0.02)
        knock = Math.max(knock, Math.min(1, into / 16))
      }
    }
    c.shove = Math.max(-1.6, Math.min(1.6, c.shove))
    m.vx = fx * vf + lx * vl
    m.vz = fz * vf + lz * vl
  })
  return { knock, honk }
}
/** The closest car, for the rush of air as it goes by. side runs from -1 on the left to 1 on the right. */
export function passing(cars: Other[], m: Motion) {
  let near = 0, side = 0
  for (const c of cars) {
    const dx = c.x - m.x, dz = c.z - m.z, speed = Math.hypot(m.vx - Math.sin(c.yaw) * c.speed, m.vz - Math.cos(c.yaw) * c.speed)
    const v = Math.max(0, 1 - Math.hypot(dx, dz) / 22) ** 2 * Math.min(1, speed / 45)
    if (v > near) { near = v; side = -Math.sign(dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw)) }
  }
  return { near, side }
}

