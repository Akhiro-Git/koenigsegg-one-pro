/** How the car drives. Metres, seconds and radians. The nose points along +z when yaw is 0, and a positive yaw turns left. */

export type Controls = { gas: number; brake: number; steer: number; hand: boolean } // steer: 1 is full left
export type Motion = {
  x: number; z: number; yaw: number
  vx: number; vz: number // velocity over the ground
  turn: number // yaw speed
  wheel: number // angle of the front wheels
  speed: number // along the nose, negative in reverse
  slip: number // sideways, positive to the left
  push: number // forward acceleration, for the body's pitch
}

const BASE = 2.66 // between the axles
const POWER = 700, PULL = 10.5 // watts per kilo, and the most the tyres can put down
const TOP = 122 // 440 km/h
const DRAG = POWER / TOP ** 3
const REVERSE = 14
export const TOP_SPEED = TOP
/** What the tyres stand on. grip is 1 on dry road, drag slows the car, and hill pulls it forwards or back. */
export type Feel = { grip: number; drag: number; hill: number }

const toward = (from: number, to: number, step: number) => from + Math.max(-step, Math.min(step, to - from))

export const still = (x: number, z: number, yaw: number): Motion => ({ x, z, yaw, vx: 0, vz: 0, turn: 0, wheel: 0, speed: 0, slip: 0, push: 0 })

export function drive(m: Motion, c: Controls, feel: Feel, dt: number) {
  const steps = Math.max(1, Math.ceil(dt * 120))
  for (let i = 0; i < steps; i++) step(m, c, feel, dt / steps)
}

function step(m: Motion, c: Controls, { grip, drag, hill }: Feel, dt: number) {
  const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw)
  let v = m.vx * sin + m.vz * cos, side = m.vx * cos - m.vz * sin
  const pace = Math.abs(v), pull = grip ** 0.7 // four driven wheels still get away on a loose surface

  // less lock at speed, so a tap of the key is a lane change and not a spin
  const lock = 0.56 / (1 + (pace / 17) ** 1.45)
  const rate = (c.steer === 0 || c.steer * m.wheel < 0 ? 5 : 2.6) * (0.25 + lock)
  m.wheel = toward(m.wheel, c.steer * lock, rate * dt)

  let a = 0
  const slowing = (c.brake > 0 && v > 0.3) || (c.gas > 0 && v < -0.3)
  if (slowing) a = -Math.sign(v) * 15 * grip * Math.max(c.brake, c.gas)
  else if (c.gas > 0) a = c.gas * Math.min(PULL * pull, POWER / Math.max(pace, 1))
  else if (c.brake > 0) a = v > -REVERSE ? -5 * c.brake : 0
  else a = -Math.sign(v) * Math.min(2.2, pace * 2) // engine braking
  if (c.hand) a = -Math.sign(v) * Math.min(12 * grip, pace * 8)
  a -= v * pace * DRAG
  a -= v * drag
  // parked on a slope, the brakes hold
  if (pace > 0.4 || c.gas > 0) a += hill
  const next = v + a * dt
  v = slowing && next * v < 0 ? 0 : next
  m.push += (a - m.push) * (1 - Math.exp(-dt * 7))

  // the tyres can only turn the car so quickly before they run wide
  const hold = 17 * grip * (1 + Math.min(0.55, pace * pace * 0.00011)) // the wings press harder the faster it goes
  const most = hold / Math.max(pace, 4)
  let want = (v * Math.tan(m.wheel)) / BASE
  want = Math.max(-most, Math.min(most, want))
  if (c.hand && pace > 6) want *= 1.35
  m.turn += (want - m.turn) * (1 - Math.exp(-dt * 9))

  // turning the nose leaves the car moving the old way until the tyres pull it round
  const swing = m.turn * dt
  m.yaw += swing
  const fwd = v * Math.cos(swing) + side * Math.sin(swing)
  side = side * Math.cos(swing) - v * Math.sin(swing)
  const bite = (c.hand && pace > 6 ? 1.7 : 8) * grip
  const kept = side * Math.exp(-bite * dt)
  // most of the sideways speed is turned into forward speed, the rest is scrubbed off
  v = Math.sign(fwd || 1) * Math.sqrt(fwd * fwd + (side * side - kept * kept) * 0.85)
  side = kept
  if (c.gas === 0 && c.brake === 0 && Math.abs(v) < 0.05) v = 0

  const s = Math.sin(m.yaw), k = Math.cos(m.yaw)
  m.vx = v * s + side * k
  m.vz = v * k - side * s
  m.x += m.vx * dt
  m.z += m.vz * dt
  m.speed = v
  m.slip = side
}
