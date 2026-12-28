import * as THREE from 'three/webgpu'
import { T } from './kit'
import { LIGHT } from './level'
const { uniform } = T
/** The headlights that are near: place and direction, with their strength in b.w. */
export const LAMPS = Array.from({ length: 6 }, () => ({ a: uniform(new THREE.Vector4()), b: uniform(new THREE.Vector4(0, 0, 1, 0)) })), TAIL = { a: uniform(new THREE.Vector4()), b: uniform(new THREE.Vector3(0, 0, 1)), c: uniform(new THREE.Vector3(1, 0, 0)) }

/** Lights that stand somewhere for good: street lights, lanterns, a fire. `down` is 1 for one that only shines to the ground, `day` how much of it is on in daylight. */
export type Glow = { x: number; y: number; z: number; color: [number, number, number]; power: number; reach: number; down: number; day: number; flicker: number }
export const GLOWS: Glow[] = []
export const glow = (x: number, y: number, z: number, color: [number, number, number], power: number, reach: number, o: { down?: number; day?: number; flicker?: number } = {}) => { const g = { x, y, z, color, power, reach, down: 0, day: 0, flicker: 0, ...o }; GLOWS.push(g); return g }
/** The nearest of them, for the shader: place and reach, then colour times power and `down`. */
export const NEAR = Array.from({ length: LIGHT ? 6 : 10 }, () => ({ a: uniform(new THREE.Vector4(0, -999, 0, 1)), b: uniform(new THREE.Vector4()) })), ANY = uniform(0)
const best: { g: Glow; d: number }[] = []
export function gatherGlows(eye: THREE.Vector3, night: number, t: number) {
  best.length = 0
  const dark = Math.min(1, Math.max(0, (night - 0.3) / 0.3))
  for (const g of GLOWS) { const d = Math.hypot(g.x - eye.x, g.z - eye.z); if (d < 230 && g.power * Math.max(dark, g.day) > 0) best.push({ g, d }) }
  best.sort((a, b) => a.d - b.d)
  // the last ones fade, so that none jumps on or off
  const end = Math.min(230, best[NEAR.length]?.d ?? 230)
  NEAR.forEach(({ a, b }, i) => {
    const o = best[i]
    if (!o) { b.value.set(0, 0, 0, 0); a.value.set(0, -999, 0, 1); return }
    const { g, d } = o, k = g.power * Math.max(dark, g.day) * Math.min(1, Math.max(0, (end - d) / 26)) * (1 - g.flicker * (0.5 + 0.28 * Math.sin(t * 11.3 + g.x) + 0.22 * Math.sin(t * 23.7 + g.z)))
    a.value.set(g.x, g.y, g.z, g.reach); b.value.set(g.color[0] * k, g.color[1] * k, g.color[2] * k, g.down)
  })
  ANY.value = best.length
}
