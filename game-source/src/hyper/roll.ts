/** What each wheel does to the ground it rolls over, and what it throws up. */
import type { CarState } from '../sim/chassis'
import { CENTRE } from '../sim/chassis'
import type { Loose } from './loose'
import { mark } from './tracks'
import { footing, height, lush, puddle, road } from './world'

type V3 = [number, number, number]
const LEAF: V3[] = [[0.62, 0.40, 0.05], [0.60, 0.24, 0.03], [0.42, 0.13, 0.03], [0.5, 0.42, 0.10], [0.26, 0.15, 0.06]]
const any = (k = 1) => (Math.random() - 0.5) * 2 * k, ramp = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** `canopy` tells how much of a place lies under trees, from 0 to 1. */
export function rolling(loose: Loose, canopy: (x: number, z: number) => number) {
  const last = Array.from({ length: 5 }, () => ({ x: 0, z: 0, on: false, v: [0, 0, 0, 0], long: Math.random() * 100, dirt: 0, bite: 0 })), due = [0, 0, 0, 0, 0]
  let still = 0
  /** Leaves a strip from where this wheel was to where it is now. */
  const leave = (i: number, x: number, z: number, half: number, skirt: number, v: number[]) => {
    const l = last[i], d = Math.hypot(x - l.x, z - l.z)
    if (!l.on || d > 6) { Object.assign(l, { x, z, on: true, v }); return }
    if (d < 0.12) return
    if (Math.max(...v, ...l.v) > 0.03) mark(l.x, l.z, x, z, half, skirt, l.long, i * 3.7, l.v, v)
    l.long += d; l.x = x; l.z = z; l.v = v
  }
  return {
    cut() { for (const l of last) l.on = false },
    step(m: CarState, dt: number) {
      const [qx, qy, qz, qw] = m.q, sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), pace = Math.hypot(m.v[0], m.v[2]), wx = pace > 0.5 ? m.v[0] / pace : sin, wz = pace > 0.5 ? m.v[2] / pace : cos
      // the way the car goes, as a number from 1.02 to 1.98
      const heading = 1.02 + 0.96 * (((Math.atan2(wx, wz) / (Math.PI * 2)) % 1 + 1) % 1)
      let soil = 0
      m.wheels.forEach((w, i) => {
        const y = w.r - CENTRE.y, x = m.p[0] + w.x * (1 - 2 * (qy * qy + qz * qz)) + y * 2 * (qx * qy - qw * qz) + w.z * 2 * (qx * qz + qw * qy), z = m.p[2] + w.x * 2 * (qx * qz - qw * qy) + y * 2 * (qy * qz + qw * qx) + w.z * (1 - 2 * (qx * qx + qy * qy)), l = last[i], half = i < 2 ? 0.133 : 0.172
        if (w.load < 150) { l.on = false; return }
        const f = footing(x, z), slide = Math.min(1, w.slide / 4), snow = road.snow, wet = road.wet, mud = f.mud
        soil += f.out / 4
        // wheels carry mud onto the road and lose it again over the next turns
        l.dirt = Math.max(l.dirt * Math.exp((-pace * dt) / 16), Math.min(1, mud * 1.1 + f.out * wet * 0.6 + f.out * 0.10) * (f.out > 0.5 ? 1 : 0))
        const tar = 1 - f.out, bite = l.bite = Math.max(l.bite * Math.exp(-7 * dt), m.brake > 0.55 && pace > 5 ? ramp(0.4, 1, w.use) * 0.78 * m.brake : 0), load = Math.min(1.15, 0.55 + w.load / 9000)
        const rubber = tar * Math.min(1, Math.max(bite, ramp(0.35, 2.6, w.slide)) * load) * (1 - 0.8 * wet) * (1 - snow)
        const torn = f.out * ramp(1, 5, w.slide) * 0.9, press = Math.min(1, f.out * (0.8 + 0.2 * Math.max(mud, wet)) + slide * 0.2 * f.out + snow * 0.95)
        leave(i, x, z, half, f.out > 0.5 && mud < 0.35 ? 0.17 : 0.13, [Math.max(rubber, torn), press, tar > 0.5 && snow < 0.5 ? Math.min(0.9, l.dirt) : f.out * (mud > 0.35 || snow > 0.5 ? 0.9 : heading) + tar * snow, f.out])

        // ---- what flies: smoke from rubber, dust from dry ground, mud, torn grass, spray and powder
        const floor = height(x, z), hot = tar * (1 - wet) * (1 - snow), side = Math.max(0.2, Math.abs(w.spin * w.r)), rate = (n: number) => { due[i] += n * dt; const k = Math.min(6, Math.floor(due[i])); due[i] -= k; return k }
        const smoke = hot * Math.max(ramp(1.6, 7, w.slide), bite > 0.45 ? 0.16 : 0)
        const puff = (c: V3, a: number, size: number, grow: number, life: number, lift: number, share: number) => loose.add({ x: x + any(0.12), y: floor + 0.1, z: z + any(0.12), vx: m.v[0] * share + any(0.7), vy: lift * (0.5 + Math.random()), vz: m.v[2] * share + any(0.7), size, grow, life: life * (0.7 + Math.random() * 0.6), a, c, kind: 'smoke', pull: -0.25, hold: 1.7, floor })
        if (smoke > 0.03) { for (let k = rate(75 * smoke); k > 0; k--) puff([0.78, 0.79, 0.82], 0.10 + 0.30 * smoke, 0.16, 1.5, 1.9, 0.9, 0.24); return }
        if (pace < 1.5 && side < 3) return
        const go = Math.min(1, Math.max(pace, side) / 26)
        if (f.out > 0.4) {
          const dry = (1 - mud) * (1 - wet) * (1 - snow), green = lush(x, z)
          const n = rate(16 * go + 46 * slide + 40 * mud * go + (snow ? 26 * go : 0))
          for (let k = 0; k < n; k++) {
            const q = Math.random(), up = 0.8 + Math.random() * Math.min(4.6, Math.max(pace, side) * 0.24), share = 0.42 + Math.random() * 0.4
            const fly = (kind: 'clod' | 'blade' | 'leaf', c: V3, size: number, pull = 9.8, hold = 0.25) => loose.add({ x: x + any(half), y: floor + 0.06, z: z + any(half), vx: m.v[0] * share - wx * slide * 3 + any(0.9), vy: up, vz: m.v[2] * share - wz * slide * 3 + any(0.9), size, grow: 0, life: 1.1 + Math.random() * 0.8, a: 1, c, kind, pull, hold, floor })
            if (snow > 0.5) { puff([0.93, 0.95, 1], 0.34, 0.14, 1.2, 0.95, 1.3 + go, 0.45); continue }
            if (q < mud * 0.9 + wet * 0.45) fly('clod', [0.10, 0.07, 0.042], 0.012 + Math.random() ** 2 * 0.045)
            else if (q < 0.35 && slide + go > 0.3) fly('blade', green > 0.5 ? [0.13, 0.17, 0.035] : [0.55, 0.40, 0.17], 0.05 + Math.random() * 0.07, 6, 1.6)
            else if (q < 0.5) fly('clod', [0.21, 0.16, 0.10], 0.008 + Math.random() ** 2 * 0.02)
            else if (dry > 0.4) puff([0.55, 0.43, 0.28], (0.05 + 0.12 * go + 0.16 * slide) * dry * (1 - 0.6 * green), 0.2, 1.35, 1.7, 0.7, 0.36)
          }
          return
        }
        if (snow > 0.5) { for (let k = rate(34 * go); k > 0; k--) puff([0.93, 0.95, 1], 0.26, 0.13, 1.35, 1, 0.9 + go, 0.5); return }
        // a wheel throws the water of a puddle out to both sides
        const pool = pace > 2.5 ? puddle(x, z) : 0
        if (pool > 0.05) {
          for (let k = rate(330 * Math.min(1, pace / 16) * Math.min(1, pool * 2.5) + 0.6 / Math.max(dt, 0.004)); k > 0; k--) { const s = Math.random() < 0.72 ? Math.sign(w.x) || 1 : -(Math.sign(w.x) || 1), out = (1.2 + Math.random() * 3.6) * Math.min(1, 0.35 + pace / 22), up = (0.7 + Math.random() * 2.6) * Math.min(1, 0.3 + pace / 22), share = 0.35 + Math.random() * 0.4, vx = m.v[0] * share + cos * s * out, vz = m.v[2] * share - sin * s * out
            if (Math.random() < 0.55) loose.add({ x: x + cos * s * 0.14, y: floor + 0.05, z: z - sin * s * 0.14, vx, vy: up, vz, size: 0.006 + Math.random() ** 2 * 0.018, grow: 0, life: 0.9, a: 0.75, c: [0.72, 0.78, 0.82], kind: 'clod', pull: 9.8, hold: 0.5, floor })
            else loose.add({ x: x + cos * s * 0.14, y: floor + 0.08, z: z - sin * s * 0.14, vx, vy: up * 0.8, vz, size: 0.09, grow: 1.1, life: 0.55 + Math.random() * 0.3, a: 0.34, c: [0.8, 0.85, 0.9], kind: 'smoke', pull: 3.5, hold: 1.4, floor }) }
        }
        // on the wet road each wheel pulls a fan of fine spray behind it
        if (wet > 0.6 && pace > 7) { for (let k = rate((i < 2 ? 14 : 34) * go); k > 0; k--) puff([0.80, 0.85, 0.90], 0.07 + 0.13 * go, 0.16, 1.9, 0.85, 1.0 + 1.3 * go, 0.52); return }
        if (l.dirt > 0.35) for (let k = rate(22 * l.dirt * go); k > 0; k--) loose.add({ x, y: floor + 0.1, z, vx: m.v[0] * 0.6 + any(0.8), vy: 1 + Math.random() * 3, vz: m.v[2] * 0.6 + any(0.8), size: 0.008 + Math.random() ** 2 * 0.026, grow: 0, life: 1.4, a: 1, c: [0.10, 0.07, 0.042], kind: 'clod', pull: 9.8, hold: 0.2, floor })
      })
      // the flat floor of the car bends the tall grass under it
      if (soil > 0.4) leave(4, m.p[0], m.p[2], 0.72, 0.16, [0, 0, heading, 0.55]); else last[4].on = false
      // fallen leaves are drawn up behind the car where trees stand
      still -= dt
      if (pace > 7 && road.snow < 0.5 && still < 0) {
        // only under the crowns: as many leaves as there are trees close by, and none on open land
        const n = canopy(m.p[0], m.p[2]) * (1 - 0.7 * road.wet) * Math.min(1, pace / 34)
        still = 0.02
        if (Math.random() < n * 0.75) {
          const s = any(1.15), b = -2.2 - Math.random() * 1.4, x = m.p[0] + sin * b + cos * s, z = m.p[2] + cos * b - sin * s, y = height(x, z)
          loose.add({ x, y: y + 0.05, z, vx: m.v[0] * (0.3 + Math.random() * 0.3) + cos * s * 1.3, vy: 1.1 + Math.random() * (0.8 + pace * 0.045), vz: m.v[2] * (0.3 + Math.random() * 0.3) - sin * s * 1.3, size: 0.028 + Math.random() * 0.03, grow: 0, life: 2.2 + Math.random() * 1.6, a: 1, c: LEAF[Math.floor(Math.random() * LEAF.length)], kind: 'leaf', pull: 2.6, hold: 1.25, floor: y + 0.02 })
        }
      }
    },
  }
}
