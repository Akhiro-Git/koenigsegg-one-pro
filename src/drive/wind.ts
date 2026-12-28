import * as THREE from 'three'
import { noise } from './noise'
import type { Air } from './weather'

/** The wind over the island, in metres per second. It turns slowly and comes in gusts, and is strongest in the rain. */
export const wind = { x: 0, z: 0, time: 0 }
export const windUniform = { uWind: { value: new THREE.Vector3() } } // z holds the time, so that nothing jumps when the wind changes

export function blow(air: Air, dt: number) {
  wind.time += dt
  const t = wind.time, strength = (3 + 4.5 * air.autumn + 3 * air.snow + 10 * air.rain) * (0.45 + 1.1 * noise(t * 0.33, 4.1) * noise(t * 1.1, 9.3) ** 0.4)
  const way = 0.9 + (noise(t * 0.025, 17.7) - 0.5) * 2.4 // mostly in from the sea
  wind.x = Math.sin(way) * strength
  wind.z = Math.cos(way) * strength
  windUniform.uWind.value.set(wind.x, wind.z, t)
}
/** How high the waves lift the water at the shore. */
export const swell = () => 0.16 * Math.sin(wind.time * 0.62) + 0.05 * Math.sin(wind.time * 1.37)
