/** Drives the car one step and keeps it out of everything solid. At speed the step is cut up, so that nothing is jumped over. */
import { CENTRE, driveCar, knock, type CarState, type Input, type Setup } from '../sim/chassis'
import { watcher } from './barrier'
import { ground, wallAt } from './world'

export type Thing = { x: number; z: number; r: number }
/** Half as wide and half as long as the car. */
export const HALF_W = 1.0, HALF_L = 2.2
const CORNERS = [[HALF_W, HALF_L], [-HALF_W, HALF_L], [HALF_W, -HALF_L], [-HALF_W, -HALF_L]]

export function solid(near: (x: number, z: number) => Thing[]) {
  const walls = watcher(HALF_W, HALF_L)
  let last: CarState | undefined
  /** Gives back how hard the car was hit, and how much it rubs along something, from 0 to 1. */
  return (m: CarState, input: Input, setup: Setup, dt: number) => {
    if (m !== last) { walls.forget(); last = m }
    const parts = Math.max(1, Math.min(10, Math.ceil((Math.hypot(m.v[0], m.v[2]) * dt) / 0.45)))
    let bump = 0, scrape = 0
    for (let k = 0; k < parts; k++) {
      driveCar(m, input, setup, ground, dt / parts)
      bump = Math.max(bump, m.thump * 0.4); scrape = Math.max(scrape, m.scrape)
      const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw)
      let x = m.p[0] - CENTRE.z * sin, z = m.p[2] - CENTRE.z * cos
      const push = (nx: number, nz: number, deep: number, lx: number, lz: number) => {
        const hard = knock(m, nx, nz, deep, lx - CENTRE.z * sin, lz - CENTRE.z * cos)
        x += nx * deep; z += nz * deep; bump = Math.max(bump, hard)
        if (hard && Math.hypot(m.v[0], m.v[2]) > 4) scrape = Math.max(scrape, 0.6)
      }
      // the shore and the edge of the map
      for (const [a, b] of CORNERS) { const lx = a * cos + b * sin, lz = b * cos - a * sin, w = wallAt(x + lx, z + lz, 0.1); if (w) push(w.nx, w.nz, w.deep, lx, lz) }
      for (const p of near(x, z)) {
        const dx = p.x - x, dz = p.z - z
        if (dx * dx + dz * dz > 14 + p.r * p.r) continue
        const a = dx * cos - dz * sin, b = dx * sin + dz * cos
        let ca = Math.max(-HALF_W, Math.min(HALF_W, a)), cb = Math.max(-HALF_L, Math.min(HALF_L, b)), na: number, nb: number, deep: number
        const d = Math.hypot(a - ca, b - cb)
        if (d > 1e-4) { deep = p.r - d; na = (ca - a) / d; nb = (cb - b) / d } else {
          // its middle is already under the car: out by the shortest way
          const over = HALF_W - Math.abs(a), long = HALF_L - Math.abs(b)
          if (over < long) { na = -Math.sign(a) || 1; nb = 0; deep = over + p.r; ca = Math.sign(a) * HALF_W } else { na = 0; nb = -Math.sign(b) || 1; deep = long + p.r; cb = Math.sign(b) * HALF_L }
        }
        if (deep > 0) push(na * cos + nb * sin, nb * cos - na * sin, Math.min(deep, 0.7), ca * cos + cb * sin, cb * cos - ca * sin)
      }
      // twice, because being pushed out of one wall can lead into another
      const low = m.p[1] - CENTRE.y + (ground.launch?.(m.p[0], m.p[2]) ? 0.7 : 0) // on a ramp its own sides don't count
      for (let n = 0; n < 2; n++) for (const h of walls.hits(x, z, sin, cos, low)) push(h.nx, h.nz, h.deep, h.lx, h.lz)
    }
    return { bump, scrape }
  }
}
