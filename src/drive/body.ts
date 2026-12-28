import { ramp } from './noise'
import { drive, type Controls, type Motion } from './physics'
import { EDGE, groundAt, road, type Ground, type Surface } from './track'
import type { Air } from './weather'
import { swell, wind } from './wind'

/** The car on the land: hills, jumps, trees, water, and the few places with walls. */

export type Trunk = { x: number; z: number; r: number }
export type Body = {
  y: number; rise: number // height, and how fast it changes
  air: boolean
  nose: number; side: number // how the ground tilts the car, as slopes: up towards the front, and up towards its left
  ground: Ground
  sunk: number // seconds spent in deep water
}
export const settle = (m: Motion): Body => {
  const ground = groundAt(m.x, m.z, near(m), false)
  return { y: ground.y, rise: 0, air: false, nose: 0, side: 0, ground, sunk: 0 }
}
const near = (m: Motion) => { const g = groundAt(m.x, m.z, -99, false); return g.coast.y }
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const GRIP: Record<Surface, number> = { road: 1, dirt: 0.8, grass: 0.66, sand: 0.6, ice: 0.13, water: 0.4 }
const DRAG: Record<Surface, number> = { road: 0, dirt: 0.012, grass: 0.055, sand: 0.1, ice: 0, water: 0.5 }

/** The depth of water that lifts the car off its wheels, and how long it stays up, in seconds. */
export const AFLOAT = 1
export const SINKS = 3.6

const BLOCK = 24
/** Finds the trees around a place without looking at all of them. */
export function forest(trunks: Trunk[]) {
  const blocks = new Map<number, Trunk[]>(), key = (x: number, z: number) => Math.floor(x / BLOCK) * 4096 + Math.floor(z / BLOCK)
  for (const t of trunks) { const k = key(t.x, t.z); if (!blocks.has(k)) blocks.set(k, []); blocks.get(k)!.push(t) }
  return (x: number, z: number) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => blocks.get(key(x + i * BLOCK, z + j * BLOCK)) ?? []))
}

/** Stops the car moving towards (nx, nz) and says how hard it was stopped. */
function stop(m: Motion, nx: number, nz: number, rub: number) {
  const into = m.vx * nx + m.vz * nz
  if (into <= 0) return 0
  const keep = 1 - Math.min(rub, into * 0.022)
  m.vx = (m.vx - nx * into * 1.12) * keep
  m.vz = (m.vz - nz * into * 1.12) * keep
  return into
}

export function stepBody(m: Motion, b: Body, c: Controls, air: Air, around: (x: number, z: number) => Trunk[], dt: number) {
  let knock = 0, scrape = 0
  const frozen = air.snow > 0.6, trees = around(m.x, m.z)
  const steps = Math.max(1, Math.ceil(dt * 60)), h = dt / steps
  for (let s = 0; s < steps; s++) {
    const was = b.ground, wasX = m.x, wasZ = m.z, on = was.surface, wasAir = b.air
    // at speed the tyres ride up on the water that lies on the road
    const planing = on === 'road' ? 0.28 * air.rain * ramp(38, 75, Math.abs(m.speed)) : 0
    const loose = on === 'road' ? 1 - 0.42 * air.snow - 0.2 * air.rain - planing : on === 'ice' ? 1 : 1 - 0.25 * air.snow - 0.15 * air.rain
    if (b.air) drive(m, { gas: 0, brake: 0, steer: c.steer, hand: false }, { grip: 0.02, drag: 0, hill: 0 }, h)
    else if (was.depth > AFLOAT) { // the wheels only paddle
      drive(m, { ...c, gas: c.gas * 0.22, brake: c.brake * 0.2, hand: false }, { grip: 0.12, drag: 1.1, hill: 0 }, h)
      m.vx *= Math.exp(-0.9 * h)
      m.vz *= Math.exp(-0.9 * h)
      if (was.coast.off < 0) { const push = 1.6 + 1.4 * Math.sin(wind.time * 0.62); m.vx += Math.cos(was.coast.yaw) * push * h; m.vz -= Math.sin(was.coast.yaw) * push * h } // the waves carry it towards the shore
    } else drive(m, was.depth > 0.35 ? { ...c, gas: c.gas * 0.6 } : c, { grip: GRIP[on] * loose, drag: DRAG[on] + (on === 'grass' || on === 'sand' ? 0.05 * air.snow : 0) + (on === 'sand' && was.y < 0.8 ? -0.05 : 0) + was.depth * 0.9, hill: (-7.5 * b.nose) / Math.hypot(1, b.nose) }, h)

    // the wind leans on the side of the car, harder the faster it goes, and most of all in the air or on the open bridge
    if (!was.under) {
      const wx = wind.x - m.vx, wz = wind.z - m.vz, sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), side = (wx * cos - wz * sin) * Math.hypot(wx, wz) * (b.air ? 0.004 : 0.0022) * (1 + road[was.coast.index].bridge)
      if (b.air || Math.abs(m.speed) > 2) { m.vx += side * cos * h; m.vz -= side * sin * h }
      if (!b.air && Math.abs(m.speed) > 8) m.yaw += side * 0.0016 * h * Math.sign(m.speed)
    }

    let g = groundAt(m.x, m.z, b.y, frozen)

    // the sea wall, the tunnel, the bridge and the cliffs
    const p = road[g.coast.index], off = g.coast.off, side = Math.sign(off), lean = turn(m.yaw - g.coast.yaw)
    const limit = EDGE - 1.5 * Math.abs(Math.sin(lean)), walled = (side < 0 && p.beach < 0.5) || g.under || p.gap > 0.01 || p.cliff > 0.25
    if (walled && Math.abs(off) > limit && Math.abs(off) < 18 && Math.abs(was.coast.off) < 9.5 && b.y < g.coast.y + 2.2) {
      const nx = Math.cos(g.coast.yaw) * side, nz = -Math.sin(g.coast.yaw) * side, over = Math.abs(off) - limit
      const back = Math.abs(was.coast.off) > limit + 0.6 ? Math.min(over, 9 * h) : over // slid down onto the road from above
      m.x -= nx * back
      m.z -= nz * back
      knock = Math.max(knock, Math.min(1, stop(m, nx, nz, 0.35) / 14))
      m.vx *= Math.exp(-0.5 * h)
      m.vz *= Math.exp(-0.5 * h)
      // the nose, or the tail when facing the other way, is turned back along the wall
      const along = Math.abs(lean) < Math.PI / 2 ? lean : lean - Math.sign(lean) * Math.PI
      if (along * side > 0) m.yaw -= along * (1 - Math.exp(-5 * h))
      scrape = Math.min(1, Math.abs(m.speed) / 25)
      g = groundAt(m.x, m.z, b.y, frozen)
    } else if (!b.air && g.surface !== 'road') {
      // too steep to climb
      const moved = Math.hypot(m.x - wasX, m.z - wasZ)
      if (g.y - b.y > moved * 0.95 + 0.04) {
        const gx = groundAt(m.x + 0.7, m.z, b.y, frozen).y - groundAt(m.x - 0.7, m.z, b.y, frozen).y, gz = groundAt(m.x, m.z + 0.7, b.y, frozen).y - groundAt(m.x, m.z - 0.7, b.y, frozen).y, l = Math.hypot(gx, gz) || 1
        m.x = wasX - (gx / l) * 0.02
        m.z = wasZ - (gz / l) * 0.02
        knock = Math.max(knock, Math.min(1, stop(m, gx / l, gz / l, 0.3) / 14))
        g = groundAt(m.x, m.z, b.y, frozen)
      }
    }

    // trees and lamp posts
    if (b.y < g.y + 3) for (const t of trees) {
      const dx = t.x - m.x, dz = t.z - m.z
      if (dx * dx + dz * dz > 9) continue
      const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), z = dx * sin + dz * cos, x = dx * cos - dz * sin
      const px = Math.max(-0.95, Math.min(0.95, x)), pz = Math.max(-2.1, Math.min(2.1, z)), gap = Math.hypot(x - px, z - pz)
      if (gap >= t.r) continue
      let nx = x - px, nz = z - pz, deep = t.r - gap
      if (gap < 1e-4) { // the trunk is already inside, so leave by the nearest side
        const a = 0.95 - Math.abs(x), e = 2.1 - Math.abs(z)
        if (a < e) { nx = Math.sign(x) || 1; nz = 0; deep = a + t.r } else { nx = 0; nz = Math.sign(z) || 1; deep = e + t.r }
      } else { nx /= gap; nz /= gap }
      const wx = nx * cos + nz * sin, wz = nz * cos - nx * sin
      m.x -= wx * deep
      m.z -= wz * deep
      knock = Math.max(knock, Math.min(1, stop(m, wx, wz, 0.2) / 12))
    }

    // over a crest the car can leave the ground
    const fall = b.y + b.rise * h - 4.9 * h * h
    const afloat = g.depth > AFLOAT
    b.air = !afloat && fall > g.y + (g.surface === 'road' ? 0.22 : 0.06)
    if (afloat && b.y <= g.y + g.depth + 0.1) { // it floats for a moment, then fills up and goes down
      const top = g.y + g.depth + (g.coast.off < 0 ? swell() : 0) - 0.62 - Math.max(0, b.sunk - 1) ** 2 * 0.22
      b.rise = 0
      b.y += (Math.max(g.y, top) - b.y) * (1 - Math.exp(-4 * h))
    } else if (afloat || b.air) { b.y = fall; b.rise -= 9.8 * h } else {
      const up = Math.max(-40, Math.min(40, (g.y - b.y) / h)), bang = Math.min(up, 6) - b.rise
      if (wasAir && bang > 3.5) knock = Math.max(knock, Math.min(0.8, (bang - 3) / 12))
      b.rise = Math.min(up, Math.max(0, b.nose * m.speed) * 1.15 + 1.2) // an uneven patch of ground does not throw the car
      b.y = g.y
    }
    b.ground = g
    b.sunk = afloat ? b.sunk + h : 0
  }

  if (b.ground.depth > AFLOAT) { // rocking on the waves, nose down as it fills up
    const t = wind.time, k = 1 - Math.exp(-3 * dt)
    b.nose += (0.07 * Math.sin(t * 1.7) - 0.09 * b.sunk - b.nose) * k
    b.side += (0.09 * Math.sin(t * 1.25 + 1) - b.side) * k
  } else if (b.air) { b.nose *= Math.exp(-0.5 * dt); b.side *= Math.exp(-1.2 * dt) } else {
    const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), at = (x: number, z: number) => groundAt(m.x + x * cos + z * sin, m.z + z * cos - x * sin, b.y, frozen).y
    const soft = 1 - Math.exp(-16 * dt), most = (v: number) => Math.max(-0.8, Math.min(0.8, v))
    b.nose += (most((at(0, 1.35) - at(0, -1.35)) / 2.7) - b.nose) * soft
    b.side += (most((at(0.85, 0) - at(-0.85, 0)) / 1.7) - b.side) * soft
  }
  const rough = b.air || b.ground.surface === 'road' || b.ground.surface === 'ice' ? 0 : ramp(0, 30, Math.abs(m.speed)) * (b.ground.surface === 'dirt' ? 0.6 : 1)
  return { knock, scrape, rough }
}
