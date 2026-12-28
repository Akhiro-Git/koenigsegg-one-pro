/** Unburnt fuel that catches fire in the exhaust. The bursts follow the crackles in the recording. */
import * as THREE from 'three/webgpu'
import { light, noise, T, type N } from './kit'
const { uniform, vec2, vec3, vec4, float, Fn, If, Loop, Break, mix, smoothstep, exp, rand, uv, time } = T

/** When each crackle comes in the recording, in seconds, and how hard it is. */
const CRACKS = [[0.015, 0.3], [0.085, 0.62], [0.205, 1], [0.345, 0.8], [0.5, 0.42]]
const PIPE = new THREE.Vector3(0, 0.335, -2.12), LONG = 1.7
const power = uniform(0), reach = uniform(1), seed = uniform(0), into = uniform(new THREE.Matrix4()), eye = uniform(new THREE.Vector3())
/** The light it throws on its surroundings: a place, and its strength in w. */
export const FLASH = uniform(new THREE.Vector4())

/** Kinds of fire, from a blue whisper to the big one: how blue, how bright, how long, how wide, how long it lasts, and how wild the driving must be for it (0 to 1). */
const KINDS = [
  { blue: 1.0, glow: 0.34, reach: 0.34, wide: 0.55, last: 0.7, from: 0 }, // a blue whisper
  { blue: 0.62, glow: 0.42, reach: 0.46, wide: 0.62, last: 0.9, from: 0 }, // blue with a reddish tip
  { blue: 0.4, glow: 0.5, reach: 0.6, wide: 0.72, last: 1, from: 0.25 }, // half blue, half orange
  { blue: 0.12, glow: 0.42, reach: 0.5, wide: 0.85, last: 1.25, from: 0.35 }, // short, dark red and lazy
  { blue: 0.24, glow: 0.66, reach: 0.85, wide: 0.62, last: 0.7, from: 0.5 }, // a thin orange spear
  { blue: 0.12, glow: 0.8, reach: 0.85, wide: 0.9, last: 1, from: 0.68 }, // orange
  { blue: 0.1, glow: 1, reach: 1.12, wide: 1, last: 1.1, from: 0.86 }, // the big one
]
type Burst = { at: number; hard: number; long: number; seed: number; kind: (typeof KINDS)[number] }
let clock = 0, queue: Burst[] = []
const cool = uniform(0), broad = uniform(1)
/** The colour of the light it throws. */
export const HUE = uniform(new THREE.Color(1, 0.42, 0.13))
/** `wild` says how hard the car is driven, from 0 to 1. The harder, the bigger the flames can be, but every one is a surprise. */
export function crackle(wild: number, only?: number) {
  const can = KINDS.filter((k) => k.from <= wild)
  for (const [t, hard] of CRACKS) {
    if (only === undefined && hard < 0.7 && Math.random() < 0.35 - 0.3 * wild) continue
    // mostly one of the three biggest that are possible now
    const kind = only !== undefined ? KINDS[only] : can[Math.max(0, can.length - 1 - Math.floor(Math.random() ** 1.3 * Math.min(can.length, 4)))]
    queue.push({ at: clock + t, hard: hard * (0.75 + Math.random() * 0.45), long: (0.055 + Math.random() * 0.05) * kind.last, seed: Math.random() * 50, kind })
  }
}
/** The first flicker when the engine catches, a moment after the starter began to turn. */
export function ignite() {
  for (const [t, hard, k] of [[0.84, 0.9, 1], [0.98, 0.6, 0], [1.27, 0.8, Math.random() < 0.5 ? 2 : 1], [1.52, 0.45, 0]]) queue.push({ at: clock + t + Math.random() * 0.03, hard, long: 0.06 + Math.random() * 0.05, seed: Math.random() * 50, kind: KINDS[k] })
}
const at = new THREE.Vector3(), m = new THREE.Matrix4()
export function burn(car: THREE.Object3D, cam: THREE.Camera, dt: number, expose: number) {
  clock += dt
  queue = queue.filter((b) => clock < b.at + b.long * 3)
  let most = 0
  for (const b of queue) {
    const age = clock - b.at
    if (age < 0) continue
    const v = b.hard * b.kind.glow * (age < 0.016 ? 0.75 : 1) * Math.exp(-Math.max(0, age - b.long * 0.6) / (b.long * 0.55))
    if (v > most) { most = v; seed.value = b.seed; reach.value = (0.45 + 0.75 * b.hard) * b.kind.reach * (0.55 + 0.45 * Math.min(1, age / 0.04)); cool.value = b.kind.blue; broad.value = b.kind.wide }
  }
  power.value = most > 0.03 ? most : 0
  if (!power.value) { FLASH.value.w = 0; return }
  HUE.value.setRGB(1 - 0.75 * cool.value ** 1.5, 0.42, 0.13 + 0.87 * cool.value ** 1.5)
  car.updateMatrixWorld()
  into.value.copy(m.copy(car.matrixWorld).invert()); eye.value.copy(cam.position).applyMatrix4(m)
  at.copy(PIPE); at.z -= 0.35 * reach.value; at.y += 0.05; car.localToWorld(at); FLASH.value.set(at.x, at.y, at.z, (most * 3.2 * (1 - 0.6 * cool.value)) / expose)
}

/** The fire as seen along a ray from the camera. `far` is how far away the first solid thing on that ray is. */
export const fire = Fn(([way, far]: N[]) => {
  const sum = vec3(0).toVar()
  If(power.greaterThan(0.01), () => {
    const d = into.mul(vec4(way, 0)).xyz.normalize().toVar(), o = eye.sub(vec3(PIPE.x, PIPE.y, PIPE.z)).toVar(), inv = vec3(1).div(d.abs().max(1e-4).mul(d.greaterThanEqual(0).select(vec3(1), vec3(-1))))
    const a = vec3(-0.42, -0.32, -LONG).sub(o).mul(inv), b = vec3(0.42, 0.55, 0.0).sub(o).mul(inv), lo = a.min(b), hi = a.max(b), from = lo.x.max(lo.y).max(lo.z).max(0).toVar(), to = hi.x.min(hi.y).min(hi.z).min(far).toVar()
    // a soft glow in the air around it
    const mid = vec3(0, 0.05, reach.mul(-0.4)).sub(o), near = mid.sub(d.mul(mid.dot(d).clamp(0, far))).length()
    sum.addAssign(HUE.mul(exp(near.mul(-3.2)).mul(0.10).mul(power)).mul(mid.dot(d).lessThan(far.add(0.4)).select(1, 0.15)))
    If(to.greaterThan(from), () => {
      const n = 26, step = to.sub(from).div(n), t = from.add(step.mul(rand(uv().add(time.fract())))).toVar(), left = float(1).toVar(), run = light.time.mul(7).add(seed)
      Loop(n, () => {
        const p = o.add(d.mul(t)).toVar(), z = p.z.negate(), k = z.div(reach).toVar()
        If(k.lessThan(1.15).and(k.greaterThan(0)), () => {
          const n1 = noise(vec2(z.mul(0.55).sub(run.mul(0.35)), p.x.mul(0.8).add(seed))).level(0), n2 = noise(vec2(z.mul(0.9).sub(run.mul(0.55)), p.y.mul(1.1).add(seed.mul(1.7)))).level(0)
          const q = p.xy.sub(vec2(n2.x.sub(0.5).mul(0.3), n1.y.sub(0.45).mul(0.32).add(0.10)).mul(k.mul(1.1))).div(vec2(1.35, 1)), r = q.length(), wide = mix(0.055, 0.17, smoothstep(0, 0.55, k)).mul(smoothstep(1.15, 0.45, k).mul(0.95).add(0.05)).mul(broad)
          const body = smoothstep(1, 0.15, r.div(wide).add(n1.z.add(n2.w).sub(1).mul(k.mul(1.5).add(0.25)))).toVar(), hot = body.mul(k.mul(-0.75).add(1.05)).clamp(0, 1)
          const tone = mix(mix(vec3(1.0, 0.13, 0.012), vec3(1.0, 0.42, 0.06), smoothstep(0.08, 0.45, hot)), vec3(1.0, 0.82, 0.48), smoothstep(0.45, 0.95, hot).mul(cool.mul(-0.8).add(1))), blue = mix(vec3(0.10, 0.22, 1.0), vec3(0.30, 0.55, 1.0), hot)
          const thick = body.mul(step).mul(8)
          sum.addAssign(mix(tone.mul(hot.mul(hot).mul(3.2).add(0.75)), blue.mul(2.2), smoothstep(cool.mul(1.15).add(0.12), cool.mul(0.55).sub(0.05), k.add(n1.z.sub(0.5).mul(0.35))).mul(0.92)).mul(thick).mul(left).mul(power))
          left.mulAssign(exp(thick.mul(-0.7)))
        })
        t.addAssign(step)
        If(left.lessThan(0.03), () => { Break() })
      })
    })
  })
  return sum
})
