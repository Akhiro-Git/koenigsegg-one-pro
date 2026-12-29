/** Hours and weather: what the sky, the light, the air and the ground are like in each. */
import { light } from './kit'
import { road } from './world'

export type Sky = 'clear' | 'rain' | 'snow'
export type Hour = 'morning' | 'day' | 'evening' | 'night'
export type Air = { sky: Sky; hour: Hour }
export const SKY: Record<Sky, string> = { clear: 'Clear', rain: 'Rain', snow: 'Snow' }, HOUR: Record<Hour, string> = { morning: 'Morning', day: 'Day', evening: 'Evening', night: 'Night' }
export const after = <K extends string>(all: Record<K, string>, now: K) => { const l = Object.keys(all) as K[]; return l[(l.indexOf(now) + 1) % l.length] }

type V = [number, number, number]
export type Look = {
  file: string; max: number; u: number; tint: V // the photograph of the sky, how bright it is drawn and where its sun stands
  elev: number; sun: V; sky: V; disc: number // the light on the land
  expose: number; mist: number; fog: V // the picture and the air
  moon: number // whether the moon stands where the light comes from
  night: number; wet: number; snow: number; rain: number; flakes: number
  veil: number // the mist that lies over the lake
  cloud: number // how much of the sky the drifting clouds cover
}
const DAY: Look = { file: 'sky_day', max: 24, u: 0.6007, tint: [1, 1, 1], elev: 29.05, sun: [9.509, 8.506, 7.079], sky: [0.545, 0.929, 1.585], disc: 1, expose: 0.64, mist: 0, fog: [0.3, 0.4, 0.55], night: 0, wet: 0, snow: 0, rain: 0, flakes: 0, veil: 0, cloud: 0.46, moon: 0 }
const EVENING: Look = { ...DAY, cloud: 0.52, file: 'sky_low', u: 0.5995, tint: [0.66, 0.50, 0.47], elev: 7, sun: [5.6, 2.75, 1.0], sky: [0.60, 0.62, 0.86], disc: 0.3, expose: 0.95, night: 0.6, fog: [0.42, 0.3, 0.26] }
const MORNING: Look = { ...DAY, cloud: 0.4, file: 'sky_low', u: 0.5995, tint: [1.0, 0.84, 0.74], elev: 9.5, sun: [9.4, 5.9, 2.9], sky: [0.66, 0.76, 1.02], disc: 0.5, expose: 0.80, fog: [0.5, 0.42, 0.36], veil: 1 }
const NIGHT: Look = { ...DAY, cloud: 0.45, file: 'sky_night', u: 0.558, tint: [0.0155, 0.019, 0.031], elev: 12, sun: [0.175, 0.244, 0.394], sky: [0.04, 0.051, 0.083], disc: 0, expose: 3.1, night: 1, fog: [0.01, 0.0132, 0.0215], moon: 1 }
const GREY: Look = { ...DAY, cloud: 0, file: 'sky_grey', max: 6.67, u: 0.5819, elev: 48, sky: [3.732, 4.05, 4.77], sun: [0.9, 0.88, 0.84], disc: 0, expose: 0.5 }
const scale = (v: V, k: number, t: V = [1, 1, 1]): V => [v[0] * k * t[0], v[1] * k * t[1], v[2] * k * t[2]]

export function lookOf({ sky, hour }: Air): Look {
  if (sky === 'clear') return { morning: MORNING, day: DAY, evening: EVENING, night: NIGHT }[hour]
  const k = { morning: 0.55, day: 1, evening: 0.2, night: 0.011 }[hour] * { rain: 0.55, snow: 0.8 }[sky], t: V = hour === 'day' ? [1, 1, 1] : [0.82, 0.88, 1.12]
  return {
    ...GREY, tint: scale([1, 1, 1], k, t), sky: scale(GREY.sky, k, t), sun: scale(GREY.sun, k * (sky === 'snow' ? 1 : 0.5), t), expose: { morning: 0.9, day: 0.62, evening: 1.35, night: 3 }[hour],
    night: Math.max({ morning: 0.1, day: 0, evening: 0.6, night: 1 }[hour], 0.35), fog: scale([1.05, 1.13, 1.27], k, t), mist: { rain: 0.0016, snow: 0.0024 }[sky],
    wet: { rain: 1, snow: 0 }[sky], snow: sky === 'snow' ? 1 : 0, rain: sky === 'rain' ? 1 : 0, flakes: sky === 'snow' ? 1 : 0,
  }
}
/** Tells the materials, and the tyres. */
export function setAir(l: Look) {
  light.wet.value = l.wet; light.snow.value = l.snow; light.night.value = l.night
  road.wet = l.wet; road.snow = l.snow
}
