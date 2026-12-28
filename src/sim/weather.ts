import * as THREE from 'three'
import { daylight } from '../drive/daylight'
import { airUniforms } from '../drive/weather'
import { mood } from './kit'
import { road } from './plan'

export type Sky = 'clear' | 'rain' | 'fog' | 'snow'
export type Hour = 'day' | 'evening' | 'night'
export type Air = { sky: Sky; hour: Hour }
export const SKIES: Record<Sky, string> = { clear: 'Clear', rain: 'Rain', fog: 'Fog', snow: 'Snow' }, HOURS: Record<Hour, string> = { day: 'Day', evening: 'Evening', night: 'Night' }
export const nextOf = <T extends string>(all: Record<T, string>, now: T) => { const l = Object.keys(all) as T[]; return l[(l.indexOf(now) + 1) % l.length] }
export type Picture = 'sky' | 'sky_grey' | 'sky_evening' | 'sky_night'
export type Look = {
  picture: Picture; gain: number; tint: string; sunU: number // where in the picture the sun stands
  sun: THREE.Vector3; power: number; colour: string
  fog: THREE.Color; thick: number; flat: boolean
  night: number; wet: number; snow: number; rain: number; flakes: number; share: number
}
const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize(), NOON = dir(-0.36, 0.74, -0.56), LOW = dir(-0.965, 0.235, 0.12), OVER = dir(-0.2, 0.95, -0.25)
const rgb = (r: number, g: number, b: number, k: number) => new THREE.Color().setRGB(r * k, g * k, b * k)

/** Everything that differs between one kind of weather and hour and another. */
export function lookOf({ sky, hour }: Air): Look {
  const night = { day: 0, evening: 0.55, night: 1 }[hour]
  if (sky === 'clear') {
    const base = { flat: false, wet: 0, snow: 0, rain: 0, flakes: 0, tint: '#fff', night, share: hour === 'night' ? 0.5 : 1 }
    if (hour === 'day') return { ...base, picture: 'sky', gain: 1.15, sunU: 0.595, sun: NOON, power: 5.2, colour: '#fff0da', fog: new THREE.Color('#bccbdb'), thick: 0.00062 }
    if (hour === 'evening') return { ...base, picture: 'sky_evening', gain: 0.44, sunU: 0.6, sun: LOW, power: 3.3, colour: '#ff9a52', fog: rgb(0.8, 0.6, 0.5, 0.44), thick: 0.00085 }
    return { ...base, picture: 'sky_night', gain: 1.9 / 16, sunU: 0.595, sun: NOON, power: 0.05, colour: '#9db8ff', fog: rgb(0.02, 0.022, 0.034, 1), thick: 0.0011 }
  }
  // under clouds the light comes from everywhere, and there is less of it later in the day
  const k = { day: 1, evening: 0.24, night: 0.016 }[hour], gain = { rain: 0.62, fog: 0.8, snow: 0.95 }[sky] * k, tint = hour === 'day' ? '#fff' : '#b9c4ee'
  return {
    picture: 'sky_grey', gain, tint, sunU: 0.58, sun: OVER, power: { rain: 0.25, fog: 0.1, snow: 0.5 }[sky] * k, colour: '#e4ecf4',
    fog: rgb(hour === 'day' ? 0.67 : 0.52, hour === 'day' ? 0.71 : 0.58, hour === 'day' ? 0.77 : 0.78, gain).add(rgb(0.02, 0.016, 0.012, hour === 'night' ? 1 : 0)), thick: { rain: 0.0034, fog: 0.016, snow: 0.0042 }[sky], flat: sky === 'fog' || hour === 'night',
    night: Math.max(night, { rain: 0.3, fog: 0.4, snow: 0.2 }[sky]), wet: { rain: 1, fog: 0.3, snow: 0 }[sky], snow: sky === 'snow' ? 1 : 0, rain: sky === 'rain' ? 1 : 0, flakes: sky === 'snow' ? 1 : 0, share: { rain: 0.35, fog: 0.7, snow: 0.55 }[sky] * (hour === 'night' ? 0.6 : 1),
  }
}
/** Tells the materials, the tyres and whatever falls from the sky. */
export function setAir(l: Look) {
  mood.uNight.value = l.night; mood.uWet.value = l.wet; mood.uSnow.value = l.snow
  road.wet = l.wet; road.snow = l.snow
  airUniforms.uAir.value.set(0, l.flakes, l.rain, l.wet)
  daylight.uNight.value = Math.max(0, l.night * 1.6 - 0.6)
}
