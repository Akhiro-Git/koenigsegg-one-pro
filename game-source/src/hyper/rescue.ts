/** Where the car stands again after a reset: on the nearest road, in its own lane, looking the way it was going. */
import { climb, COUNT, LONG, marks } from './world'

type Other = { s: number; way: number; half: number }
const LANE = 1.9, BEHIND = 34, AHEAD = 12 // room for those who come from behind to brake, and to the one in front

export function nearestRoad(x: number, y: number, z: number, yaw: number, traffic: Other[]) {
  // a road far above or below is not near, even when it is close on the map
  const away = (m: { x: number; y: number; z: number }) => (m.x - x) ** 2 + (m.z - z) ** 2 + (2 * (m.y - y)) ** 2
  let at = 0, up = 0
  marks.forEach((m, i) => { if (away(m) < away(marks[at])) at = i })
  climb.forEach((m, i) => { if (away(m) < away(climb[up])) up = i })
  const fx = Math.sin(yaw), fz = Math.cos(yaw)
  if (away(climb[up]) < away(marks[at])) {
    const a = climb[Math.max(0, up - 1)], b = climb[Math.min(climb.length - 1, up + 1)], dir = (b.x - a.x) * fx + (b.z - a.z) * fz < 0 ? -1 : 1
    return { x: climb[up].x, z: climb[up].z, yaw: Math.atan2((b.x - a.x) * dir, (b.z - a.z) * dir) }
  }
  const dir = marks[at].dx * fx + marks[at].dz * fz < 0 ? -1 : 1
  // the other cars only drive on the main road: go along it, both ways, until there is room between them
  const free = (i: number) => traffic.every((o) => { const d = ((((o.s - marks[i].s) * dir) % LONG) + LONG * 1.5) % LONG - LONG / 2; return o.way !== dir || d < -BEHIND - o.half || d > AHEAD + o.half })
  if (at < COUNT) for (let k = 0; k < 120; k++) { const i = [at + k, at - k].map((n) => (n + COUNT) % COUNT).find(free); if (i !== undefined) { at = i; break } }
  const m = marks[at]
  return { x: m.x - m.dz * LANE * dir, z: m.z + m.dx * LANE * dir, yaw: Math.atan2(m.dx * dir, m.dz * dir) }
}
