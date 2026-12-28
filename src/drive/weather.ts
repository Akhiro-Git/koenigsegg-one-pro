import * as THREE from 'three'

/** The seasons and the weather. Everything that shows them reads the same few numbers, which drift from one weather to the next. */
export type Weather = 'summer' | 'autumn' | 'winter' | 'rain'
export const WEATHERS: Record<Weather, { name: string }> = { summer: { name: 'Summer' }, autumn: { name: 'Autumn' }, winter: { name: 'Snow' }, rain: { name: 'Rain' } }
export const ORDER = Object.keys(WEATHERS) as Weather[]

/** autumn, snow and rain say how much of each there is, cloud how grey the sky is, each from 0 to 1. */
export type Air = { autumn: number; snow: number; rain: number; cloud: number }
type Look = Air & { haze: string; near: number; far: number }
export const LOOKS: Record<Weather, Look> = {
  summer: { autumn: 0, snow: 0, rain: 0, cloud: 0, haze: '#c3d3de', near: 250, far: 4200 },
  autumn: { autumn: 1, snow: 0, rain: 0, cloud: 0.25, haze: '#dccfb8', near: 120, far: 2600 },
  winter: { autumn: 0, snow: 1, rain: 0, cloud: 0.8, haze: '#c6ced6', near: 40, far: 1100 },
  rain: { autumn: 0, snow: 0, rain: 1, cloud: 1, haze: '#7f8a93', near: 30, far: 1000 },
}

const start = LOOKS.summer
export const now: Air & { near: number; far: number } = { autumn: 0, snow: 0, rain: 0, cloud: 0, near: start.near, far: start.far }
/** The same numbers for the shaders. uAir holds autumn, snow, rain and cloud. */
export const airUniforms = { uAir: { value: new THREE.Vector4() }, uHaze: { value: new THREE.Color(start.haze) }, uReach: { value: 1 } }
const haze = new THREE.Color()
/** Moves towards a weather. share is how much of the way to go. */
export function drift(to: Weather, share: number) {
  const goal = LOOKS[to]
  for (const k of ['autumn', 'snow', 'rain', 'cloud', 'near', 'far'] as const) now[k] += (goal[k] - now[k]) * share
  airUniforms.uAir.value.set(now.autumn, now.snow, now.rain, now.cloud)
  airUniforms.uHaze.value.lerp(haze.set(goal.haze), share)
  airUniforms.uReach.value = now.far / start.far
}
