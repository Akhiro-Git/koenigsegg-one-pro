import * as THREE from 'three'
import { dice } from './noise'
import type { Motion } from './physics'
import { BEACH, groundAt, road, valley } from './track'
import { swell, wind } from './wind'

/** Things that can be knocked about: beach balls, parasols and loungers on the sand, and hay bales in the fields. */
export const THINGS = {
  ball: { r: 0.42, heavy: 0.01, bounce: 0.72, roll: 0.35, air: 0.9, rests: false },
  bale: { r: 0.72, heavy: 0.16, bounce: 0.25, roll: 0.7, air: 0.03, rests: false },
  parasol: { r: 0.3, heavy: 0.015, bounce: 0.3, roll: 2.6, air: 0.35, rests: true },
  lounger: { r: 0.45, heavy: 0.03, bounce: 0.2, roll: 3.2, air: 0.1, rests: true },
} as const
export type Thing = { kind: keyof typeof THINGS; x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: THREE.Quaternion; spin: THREE.Vector3; awake: boolean; tint: number }

export function scatterThings(light: boolean): Thing[] {
  const roll = dice(5151), all: Thing[] = [], up = new THREE.Vector3(0, 1, 0)
  const put = (kind: Thing['kind'], x: number, z: number, yaw = roll() * 6.28) => {
    const g = groundAt(x, z, 999, false), t = THINGS[kind]
    all.push({ kind, x, z, y: g.y + (t.rests ? 0 : t.r), vx: 0, vy: 0, vz: 0, turn: new THREE.Quaternion().setFromAxisAngle(up, yaw), spin: new THREE.Vector3(), awake: kind === 'ball', tint: roll() })
  }
  const n = light ? 9 : 18
  for (let k = 0; k < n; k++) {
    const i = Math.round(BEACH[0] + 10 + ((k + roll() * 0.7) / n) * (BEACH[1] - BEACH[0] - 20)), p = road[i], at = (off: number, on: number) => [p.x + Math.cos(p.yaw) * off + Math.sin(p.yaw) * on, p.z - Math.sin(p.yaw) * off + Math.cos(p.yaw) * on] as const
    const off = -48 - roll() * 14
    put('parasol', ...at(off, 0))
    put('lounger', ...at(off - 0.6, 1.3), p.yaw - Math.PI / 2)
    if (k % 2) put('lounger', ...at(off - 0.4, -1.4), p.yaw - Math.PI / 2)
    if (k % 2 === 0) put('ball', ...at(-36 - roll() * 34, 5 + roll() * 6))
  }
  for (let k = 0, tries = 0; k < (light ? 10 : 24) && tries < 400; tries++) {
    const p = valley.pts[20 + Math.floor(roll() * (valley.count - 40))], off = (roll() < 0.5 ? -1 : 1) * (22 + roll() * 45), x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off
    const g = groundAt(x, z, 999, false)
    if (g.surface !== 'grass' || g.place.far < 14 || Math.abs(groundAt(x + 2, z, 999, false).y - g.y) > 0.4 || Math.abs(groundAt(x, z + 2, 999, false).y - g.y) > 0.4) continue
    put('bale', x, z)
    k++
  }
  return all
}

const q = new THREE.Quaternion(), axis = new THREE.Vector3()
/** Returns how hard the car hit something, from 0 to 1. */
export function stepThings(all: Thing[], m: Motion, y: number, frozen: boolean, dt: number) {
  let knock = 0
  const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw)
  for (const o of all) {
    const t = THINGS[o.kind], lift = t.rests ? 0 : t.r, dx = o.x - m.x, dz = o.z - m.z
    if (dx * dx + dz * dz < 12 && Math.abs(o.y - lift - y) < 1.3) {
      const x = dx * cos - dz * sin, z = dx * sin + dz * cos, px = Math.max(-0.95, Math.min(0.95, x)), pz = Math.max(-2.1, Math.min(2.1, z))
      let nx = x - px, nz = z - pz, gap = Math.hypot(nx, nz)
      if (gap < t.r) {
        if (gap < 1e-3) { nx = 0; nz = Math.sign(z) || 1; gap = 1; o.x += (nz * sin * (2.1 - Math.abs(z))); o.z += nz * cos * (2.1 - Math.abs(z)) } else { o.x += ((nx * cos + nz * sin) / gap) * (t.r - gap); o.z += ((nz * cos - nx * sin) / gap) * (t.r - gap) }
        const wx = (nx * cos + nz * sin) / gap, wz = (nz * cos - nx * sin) / gap, into = (m.vx - o.vx) * wx + (m.vz - o.vz) * wz
        if (into > 0) {
          o.awake = true
          const hit = into * (1 + t.bounce) * (1 - t.heavy)
          o.vx += wx * hit
          o.vz += wz * hit
          o.vy += Math.min(9, into * (t.rests ? 0.3 : 0.16)) // the low nose scoops it up
          o.spin.set(wz * hit * 0.8, (o.tint - 0.5) * hit * 0.4, -wx * hit * 0.8)
          m.vx -= wx * into * t.heavy
          m.vz -= wz * into * t.heavy
          knock = Math.max(knock, Math.min(1, into / 14) * Math.min(1, 0.25 + t.heavy * 5))
        }
      }
    }
    if (!o.awake) continue
    const g = groundAt(o.x, o.z, o.y, frozen), low = g.y + (t.rests ? (Math.abs(o.spin.x) + Math.abs(o.spin.z) + 1 - up(o.turn) > 0.3 ? 0.35 : 0) : t.r), sea = g.coast.off < 0
    const water = g.depth > 0 ? g.y + g.depth + (sea ? swell() : 0) + lift * 0.45 : -99
    // the wind takes light things along
    o.vx += (wind.x - o.vx) * t.air * 0.35 * dt
    o.vz += (wind.z - o.vz) * t.air * 0.35 * dt
    o.vy -= 9.8 * dt
    if (o.y < water) { // it floats, and the waves bring it back in
      o.vy += (water - o.y) * 60 * dt
      const slow = Math.exp(-2.2 * dt)
      o.vx *= slow; o.vz *= slow; o.vy *= slow
      if (sea) { o.vx += Math.cos(g.coast.yaw) * 0.9 * dt; o.vz -= Math.sin(g.coast.yaw) * 0.9 * dt }
      if (t.heavy > 0.02 || t.rests) o.vy -= 9 * dt
    }
    o.x += o.vx * dt
    o.y += o.vy * dt
    o.z += o.vz * dt
    const now = groundAt(o.x, o.z, o.y, frozen), floor = now.y + low - g.y
    if (o.y <= floor) {
      const e = 0.6, sx = (groundAt(o.x + e, o.z, o.y, frozen).y - groundAt(o.x - e, o.z, o.y, frozen).y) / (2 * e), sz = (groundAt(o.x, o.z + e, o.y, frozen).y - groundAt(o.x, o.z - e, o.y, frozen).y) / (2 * e)
      const wall = floor - o.y > 0.9 // a cliff or a wall
      if (wall) { o.x -= o.vx * dt * 1.5; o.z -= o.vz * dt * 1.5; o.vx *= -0.4; o.vz *= -0.4 } else o.y = floor
      if (o.vy < 0) o.vy = o.vy < -1 ? -o.vy * t.bounce : 0
      const drag = Math.exp(-t.roll * dt)
      o.vx = (o.vx - 9.8 * 0.6 * sx * dt) * drag
      o.vz = (o.vz - 9.8 * 0.6 * sz * dt) * drag
      if (!t.rests) o.spin.set(o.vz / t.r, 0, -o.vx / t.r)
      else o.spin.multiplyScalar(Math.exp(-5 * dt))
      const still = Math.hypot(o.vx, o.vz) < 0.12 && Math.abs(o.vy) < 0.2
      if (still && t.air < 0.5) { o.awake = false; o.vx = o.vz = o.vy = 0; o.spin.set(0, 0, 0) }
    }
    const rate = o.spin.length()
    if (rate > 0.01) o.turn.premultiply(q.setFromAxisAngle(axis.copy(o.spin).divideScalar(rate), rate * dt)).normalize()
  }
  return knock
}
/** How upright a thing stands: 1 is upright and 0 lies on its side. */
const up = (r: THREE.Quaternion) => 1 - 2 * (r.x * r.x + r.z * r.z)
