/**
 * The car as a body on four sprung wheels. Metres, seconds, radians, newtons.
 * Car axes: x to the left, y up, z forwards. Wheels in order: front left, front right, rear left, rear right.
 * The numbers are the Koenigsegg One:1's where they are known, and the usual ones for such a car where they are not.
 */
export type Vec = [number, number, number]
export type Help = 0 | 1 | 2 // off, sport, full
export type Tyre = 'road' | 'cup' | 'slick' | 'winter' | 'chain'
export type Setup = {
  rideF: number; rideR: number // millimetres above or below normal
  spring: number; damper: number; bars: number // 1 is normal
  barSplit: number // share of the anti-roll bars at the front
  gearing: number // 1 is normal, more is shorter gears
  wing: number // 0 to 1
  bias: number // share of the braking at the front
  tyre: Tyre; help: Help; auto: boolean
}
export const SETUP: Setup = { rideF: 0, rideR: 0, spring: 1, damper: 1, bars: 1, barSplit: 0.42, gearing: 1, wing: 0.5, bias: 0.61, tyre: 'cup', help: 2, auto: true }
export const HELPS = [{ label: 'No help', note: 'Nothing between you and 1360 horsepower' }, { label: 'Sport', note: 'Lets the tail step out a little' }, { label: 'Full help', note: 'Anti-lock, grip and stability control' }] as const
/** grip on a dry road, the temperature they like best, how quickly they wear, and the share of the grip that is left in rain and on snow */
export const TYRES: Record<Tyre, { label: string; note: string; grip: number; best: number; wear: number; wet: number; snow: number }> = {
  road: { label: 'Road tyres', note: 'Warm up quickly, last long, best in rain', grip: 1.3, best: 60, wear: 0.6, wet: 0.82, snow: 0.3 },
  cup: { label: 'Cup tyres', note: 'What the car was made for', grip: 1.56, best: 80, wear: 1, wet: 0.66, snow: 0.2 },
  slick: { label: 'Slicks', note: 'Most grip when hot, none in the wet', grip: 1.76, best: 95, wear: 1.8, wet: 0.38, snow: 0.13 },
  winter: { label: 'Winter tyres', note: 'Soft with deep grooves, made for snow', grip: 1.12, best: 40, wear: 1.3, wet: 0.88, snow: 0.5 },
  chain: { label: 'Snow chains', note: 'Steel that bites into snow and ice', grip: 1.3, best: 40, wear: 0.6, wet: 0.8, snow: 0.8 },
}

/** With help the tyres hold more to the side than real ones, and the car follows the steering wheel more eagerly. Without help nothing is added. */
const SIDE = [1, 1.3, 1.62], EAGER = [0, 5, 11], RUSH = [0, 0.45, 1.05]
/** How much stronger the brakes slow the car than the tyres alone could. */
const BITE = 0.45

const G = 9.81, MASS = 1440 // with a driver and some fuel
const UNSPRUNG = [43, 43, 52, 52], SPRUNG = MASS - 190
export const BASE = 2.754, FRONT = 0.44, LF = BASE * (1 - FRONT), LR = BASE * FRONT // from the centre of gravity to each axle of the model
const HIGH = 0.43, ROLL_CENTRE = [0.04, 0.04, 0.07, 0.07]
const INERTIA: Vec = [1700, 1950, 430] // pitch, yaw, roll
const SPRING = [58e3, 58e3, 78e3, 78e3], THIRD = 34e3 // the third damper only works when both rear wheels move together
const DAMP = [4300, 4300, 5900, 5900], BARS = 62e3
const BUMP = 0.062, DROOP = -0.075, STOP = 420e3
const TYRE_K = 315e3, TYRE_D = 420, SPIN_I = [1.35, 1.35, 1.95, 1.95]
const SLIP_X = 0.085, SLIP_Y = [0.125, 0.125, 0.112, 0.112], RELAX_X = 0.16, RELAX_Y = 0.38
const AIR = 1.2, DRAG = 0.47 * 1.91
export const LIMIT = 8250, IDLE = 900
const RPM = 60 / (2 * Math.PI), ENGINE_I = 0.13, CLUTCH = 2300
/** Engine turns for one turn of the wheel, with the final drive. */
export const RATIOS = [11.3, 7.5, 5.45, 4.2, 3.34, 2.79, 2.44], REVERSE = 10.2
export const TOP = 122 // 440 km/h
export const LOCK = 0.58
/** The centre of gravity on the car model: its height, and how far it is from the model's middle. */
export const CENTRE = { y: HIGH, z: 1.273 - LF }
/** Places under the car that touch first, and how low they are. */
const BELLY: Vec[] = [[0.7, 0.08, 2.35], [-0.7, 0.08, 2.35], [0.75, 0.066, 0.4], [-0.75, 0.066, 0.4], [0.7, 0.07, -1.75], [-0.7, 0.07, -1.75]]

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const at = (table: number[][], x: number) => {
  let i = 0
  while (i < table.length - 2 && x > table[i + 1][0]) i++
  const [x0, y0] = table[i], [x1, y1] = table[i + 1]
  return y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1)
}
/** What the engine gives with the turbos asleep, and what they add at full pressure. */
const ASLEEP = [[600, 330], [2000, 470], [4000, 560], [6500, 560], [8250, 470], [8600, 300]]
const BOOSTED = [[1500, 0], [2500, 300], [3500, 640], [5000, 790], [6000, 811], [7500, 740], [8250, 640]]

export type Input = { gas: number; brake: number; steer: number; hand: boolean; up?: boolean; down?: boolean; exact?: boolean; guide?: number; /** In the air: 1 lifts the nose, -1 lowers it. */ tilt?: number } // exact: the steering comes from a real wheel or a stick
export type Ground = { height: (x: number, z: number, y?: number) => number; grip: (x: number, z: number, tyre: { wet: number; snow: number }, speed: number) => number; soft?: (x: number, z: number) => { sink: number; drag: number; /** 1 on open ground, 0 on a road */ off?: number }; /** On a ramp, from where the car may fly. */ launch?: (x: number, z: number) => boolean }

export type Wheel = {
  x: number; z: number; r: number // place on the car, and size
  h: number; v: number // height of the hub over the world, and its speed
  travel: number // up from its normal place
  load: number; spin: number; angle: number // on the road, rad/s, and how far it has turned
  k: number; a: number // slip, along and across
  fx: number; fy: number; use: number // force, and the share of the grip that is used (above 1 it slides)
  heat: number; wear: number; disc: number // degrees, 0 to 1, degrees
  abs: number; steer: number; slide: number // m/s that the rubber slides over the road
  sink: number; drag: number // metres that it stands in soft ground, and how much that holds it back
}

export function makeCar(x: number, z: number, yaw: number, ground: Ground, sizes = { trackF: 0.9, trackR: 0.888, rF: 0.321, rR: 0.349 }) {
  const wheels: Wheel[] = [0, 1, 2, 3].map((i) => {
    const front = i < 2, r = front ? sizes.rF : sizes.rR, wx = (i % 2 ? -1 : 1) * (front ? sizes.trackF : sizes.trackR), wz = front ? LF : -LR
    return { x: wx, z: wz, r, h: ground.height(x + wx * Math.cos(yaw) + wz * Math.sin(yaw), z + wz * Math.cos(yaw) - wx * Math.sin(yaw)) + r - 0.01, v: 0, travel: 0, load: 3500, spin: 0, angle: 0, k: 0, a: 0, fx: 0, fy: 0, use: 0, heat: 55, wear: 0, disc: 60, abs: 1, steer: 0, slide: 0, sink: 0, drag: 0 }
  })
  return {
    p: [x, ground.height(x, z) + HIGH, z] as Vec, v: [0, 0, 0] as Vec, w: [0, 0, 0] as Vec, // w: turning speed in the car's own axes
    q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] as [number, number, number, number],
    wheels, wheel: 0, ask: 0, gas: 0, brake: 0,
    revs: IDLE / RPM, boost: 0, gear: 1, next: 1, shifting: 0, since: 9, hold: 1, cut: 0, limit: 0, clutch: 0, // gear -1 is reverse
    speed: 0, slip: 0, yaw, push: 0, side: 0, // along the nose, sideways to the left, and the g-forces
    wing: 0, downF: 0, downR: 0, drag: 0, scrape: 0, thump: 0,
    fly: 0, // above 0 from a ramp until the car is safely back on the ground
    working: { abs: false, tc: false, esc: false },
    tilt: 0, // how far the driver has tipped the car in the air, in radians
  }
}
export type CarState = ReturnType<typeof makeCar>

const STEP = 1 / 600
export function driveCar(c: CarState, input: Input, set: Setup, ground: Ground, dt: number) {
  const n = Math.max(1, Math.round(dt / STEP)), h = dt / n
  c.scrape = c.thump = 0
  c.working.abs = c.working.tc = c.working.esc = false
  gearbox(c, input, set, dt)
  const up = ground.launch?.(c.p[0], c.p[2]) ?? false
  if (up) { if (c.speed > 6) c.fly = 1 } else if (c.fly && c.wheels.filter((w) => w.load > 0).length > 2) c.fly = Math.max(0, c.fly - dt * 3)
  if (!up && !c.fly) upright(c, ground, dt)
  const loose = !up && !c.fly
  const high = c.wheels.every((w) => w.load <= 0) && !up, tilt = high ? input.tilt ?? 0 : 0
  c.tilt = high ? clamp(c.tilt * Math.exp(-(tilt ? 0 : 0.9) * dt) + tilt * 1.9 * dt, -0.95, 0.95) : 0
  if (loose) steep(c, ground, dt)
  for (let i = 0; i < n; i++) { step(c, input, set, ground, h); if (loose) tame(c) }
  if (c.fly) glide(c, ground, dt, up); else if (!up) { settle(c, ground, dt); if (tilt) c.w[0] += (-tilt * 1.5 - c.w[0]) * Math.min(1, dt * 8); level(c, ground, dt) }
}

/**
 * Keeps the car on the ground. A crest or a hit may lift it a little, but it never sails away: the springs cannot throw it
 * up much faster than the land rises, it falls faster than a stone would, and in the air it stops tumbling.
 */
function settle(c: CarState, ground: Ground, dt: number) {
  const [x, y, z] = c.p, t = 0.05, slope = (ground.height(x + c.v[0] * t, z + c.v[2] * t, y) - ground.height(x - c.v[0] * t, z - c.v[2] * t, y)) / (2 * t)
  const loose = c.wheels.filter((w) => w.load <= 0).length / 4, most = clamp(slope, -12, 9) + 0.9
  if (c.v[1] > most && loose > 0) c.v[1] += (most - c.v[1]) * Math.min(1, dt * 14 * loose)
  if (c.v[1] > Math.max(2, most) + 2) c.v[1] = Math.max(2, most) + 2 // a hard landing never throws it back up
  if (loose < 0.5) return
  c.v[1] -= G * 1.1 * loose * dt
  const calm = Math.exp(-3.2 * loose * dt)
  c.w[0] *= calm; c.w[2] *= calm; c.w[1] *= Math.exp(-1.2 * loose * dt)
}

/**
 * A jump from a ramp. The car flies as far as its speed carries it, its nose follows the way it flies, and it is caught softly
 * just above the land, so that it comes down on its wheels and stays there.
 */
function glide(c: CarState, ground: Ground, dt: number, up: boolean) {
  const loose = c.wheels.filter((w) => w.load <= 0).length / 4, [x, y, z] = c.p, vh = Math.hypot(c.v[0], c.v[2]), t = 0.12
  c.v[1] = Math.min(c.v[1], 11)
  if (up || !loose) return
  const here = ground.height(x, z, y), ahead = ground.height(x + c.v[0] * t, z + c.v[2] * t, y), slope = clamp((ahead - here) / t, -14, 10), free = y - HIGH - here
  if (loose === 1 && free > 0.4) c.v[1] -= G * 0.12 * dt
  // the closer to the land, the slower it comes down on it
  const fall = slope - 2.4 - 7 * Math.max(0, free), low = c.v[1] < fall && free < 1.6
  if (low) c.v[1] += (fall - c.v[1]) * Math.min(1, dt * 30)
  if (loose < 1 && free < 0.3 && c.v[1] > slope + 0.8) c.v[1] += (slope + 0.8 - c.v[1]) * Math.min(1, dt * 14)
  const nose = Math.asin(clamp(2 * (c.q[1] * c.q[2] - c.q[3] * c.q[0]), -1, 1)), tip = Math.asin(clamp(2 * (c.q[0] * c.q[1] + c.q[3] * c.q[2]), -1, 1)), near = clamp(1 - free / 3, 0, 1)
  const way = Math.atan2(c.v[1] * (1 - near) * 0.8 + slope * near, Math.max(8, vh)) + c.tilt * (1 - near * 0.8), k = Math.min(1, dt * 9 * loose)
  c.w[0] += ((nose - way) * 4.5 - c.w[0]) * k
  c.w[2] += (-tip * 5 - c.w[2]) * k
  c.w[1] *= Math.exp(-1.5 * loose * dt)
}

/** A slope that is too steep to drive up works like a soft wall: it takes the speed away, and the car slides back down. */
function steep(c: CarState, ground: Ground, dt: number) {
  const vh = Math.hypot(c.v[0], c.v[2])
  if (vh < 0.3) return
  const [x, y, z] = c.p, dx = c.v[0] / vh, dz = c.v[2] / vh, here = ground.height(x + dx * 0.6, z + dz * 0.6, y), rise = Math.max(ground.height(x + dx * 2, z + dz * 2, y) - here, (ground.height(x + dx * 3.4, z + dz * 3.4, y) - here) / 2) / 1.4
  if (rise < 0.7 || y - HIGH - here > 1.2) return
  const k = Math.exp(-Math.min(30, 26 * (rise - 0.7)) * dt)
  c.v[0] *= k; c.v[2] *= k
}
/** However it is hit, a car this heavy only turns so fast. */
function tame(c: CarState) {
  const tip = Math.hypot(c.w[0], c.w[2]), k = tip > 2 ? 2 / tip : 1
  c.w[0] *= k; c.w[2] *= k; c.w[1] = clamp(c.w[1], -3, 3)
}
/** The car never leans much further than the land it stands on, so it can't tip over at an edge. */
function level(c: CarState, ground: Ground, dt: number) {
  const [x, y, z, w] = c.q, e = 2, [px, py, pz] = c.p, air = py - HIGH - ground.height(px, pz, py) > 1.5, most = air ? 0.5 : 0.9
  let gx = (ground.height(px + e, pz, py) - ground.height(px - e, pz, py)) / (2 * e), gz = (ground.height(px, pz + e, py) - ground.height(px, pz - e, py)) / (2 * e)
  const g = Math.hypot(gx, gz); if (g > most) { gx *= most / g; gz *= most / g }
  const len = Math.hypot(gx, 1, gz), N: Vec = [-gx / len, 1 / len, -gz / len], U: Vec = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], lean = Math.acos(clamp(U[0] * N[0] + U[1] * N[1] + U[2] * N[2], -1, 1))
  if (lean < 0.4) return
  let ax = U[1] * N[2] - U[2] * N[1], ay = U[2] * N[0] - U[0] * N[2], az = U[0] * N[1] - U[1] * N[0]
  const l = Math.hypot(ax, ay, az)
  if (l < 0.02) { ax = 2 * (x * z + w * y); ay = 2 * (y * z - w * x); az = 1 - 2 * (x * x + y * y) } else { ax /= l; ay /= l; az /= l }
  const back = (lean - 0.4) * Math.min(1, dt * 9), s = Math.sin(back / 2), q = Math.cos(back / 2), [a, b, d] = [ax * s, ay * s, az * s]
  c.q = [q * x + a * w + b * z - d * y, q * y - a * z + b * w + d * x, q * z + a * y - b * x + d * w, q * w - a * x - b * y - d * z]
  const calm = Math.exp(-6 * dt); c.w[0] *= calm; c.w[2] *= calm
}

/** On a steep slope or after a jump the car comes back onto its wheels instead of rolling over. */
function upright(c: CarState, ground: Ground, dt: number) {
  const [x, y, z, w] = c.q, L: Vec = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], U: Vec = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], F: Vec = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
  const e = 1.4, [px, py, pz] = c.p, gx = (ground.height(px + e, pz, py) - ground.height(px - e, pz, py)) / (2 * e), gz = (ground.height(px, pz + e, py) - ground.height(px, pz - e, py)) / (2 * e)
  const air = py - ground.height(px, pz, py) > 1.3, k = air ? 0.4 : 1, len = Math.hypot(gx * k, 1, gz * k), N: Vec = [(-gx * k) / len, 1 / len, (-gz * k) / len]
  const lean = Math.acos(clamp(U[0] * N[0] + U[1] * N[1] + U[2] * N[2], -1, 1)), free = air ? 0.05 : 0.3
  if (lean < free) return
  let ax = U[1] * N[2] - U[2] * N[1], ay = U[2] * N[0] - U[0] * N[2], az = U[0] * N[1] - U[1] * N[0]
  const l = Math.hypot(ax, ay, az)
  if (l < 0.02) [ax, ay, az] = F; else { ax /= l; ay /= l; az /= l } // lying exactly on its roof it rolls to one side
  const pull = (air ? 7 : 34) * (lean - free), calm = Math.exp(-(air ? 2.5 : 5) * dt), dot = (v: Vec) => ax * v[0] + ay * v[1] + az * v[2]
  c.w[0] = c.w[0] * calm + dot(L) * pull * dt
  c.w[2] = c.w[2] * calm + dot(F) * pull * dt
}

const ratio = (gear: number, set: Setup) => (gear < 0 ? -REVERSE : RATIOS[gear - 1]) * set.gearing

function gearbox(c: CarState, input: Input, set: Setup, dt: number) {
  c.since += dt
  const go = (g: number) => { if (g === c.gear || c.shifting > 0) return; c.next = g; c.shifting = g > c.gear ? 0.07 : 0.1; c.since = 0 }
  const rev = c.revs * RPM, still = Math.abs(c.speed) < 1.2
  if (still && input.brake > 0.1 && !input.gas && c.gear > 0 && c.speed < 0.6 && set.auto) go(-1)
  else if (c.gear < 0 && input.gas > 0.1 && c.speed > -1.2) go(1)
  if (c.gear < 0) return
  const road = (g: number) => (c.speed / c.wheels[2].r) * ratio(g, set) * RPM // the revs that a gear would give at this speed
  if (!set.auto) {
    if (input.up && c.gear < 7) go(c.gear + 1)
    if (input.down && c.gear > 1 && road(c.gear - 1) < LIMIT) go(c.gear - 1)
    return
  }
  if (c.since < 0.35) return
  const up = 3400 + 4650 * c.gas ** 1.5, sliding = Math.abs(c.slip) > 2.5
  if (c.gear < 7 && road(c.gear) > up && !sliding && !(c.brake > 0.3)) go(c.gear + 1)
  else if (c.gear < 7 && rev > LIMIT - 60 && c.since > 0.8 && road(c.gear + 1) > 3000) go(c.gear + 1)
  else if (c.gear > 1) {
    // a lower gear for overtaking, for slowing down, or to keep the engine awake
    const down = c.brake > 0.3 ? 5600 : 1700 + 3900 * c.gas ** 2
    if (road(c.gear) < down * 0.72 && road(c.gear - 1) < up * 0.93 && c.since > (c.brake > 0.3 ? 0.18 : 0.5)) go(c.gear - 1)
  }
}

function step(c: CarState, input: Input, set: Setup, ground: Ground, dt: number) {
  const [qx, qy, qz, qw] = c.q, W = c.wheels, T = TYRES[set.tyre]
  // the car's axes in the world
  const lx = 1 - 2 * (qy * qy + qz * qz), ly = 2 * (qx * qy + qw * qz), lz = 2 * (qx * qz - qw * qy)
  const ux = 2 * (qx * qy - qw * qz), uy = 1 - 2 * (qx * qx + qz * qz), uz = 2 * (qy * qz + qw * qx)
  const fx = 2 * (qx * qz + qw * qy), fy = 2 * (qy * qz - qw * qx), fz = 1 - 2 * (qx * qx + qy * qy)
  c.yaw = Math.atan2(fx, fz)
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw)
  const v = c.v[0] * sin + c.v[2] * cos, side = c.v[0] * cos - c.v[2] * sin, pace = Math.abs(v), turn = c.w[1]
  c.speed = v; c.slip = side
  // the faster it goes, the more the help holds it to the road, so that the bends can be taken at speed. Up to some 70 km/h nothing is added
  const rush = ramp(19, 50, pace), bite = SIDE[set.help] * (1 + RUSH[set.help] * rush)

  // ---- the driver: pedals and steering
  const back = c.gear < 0, wantGas = back ? input.brake : input.gas, wantBrake = back ? input.gas : input.brake
  c.gas += clamp(wantGas - c.gas, -14 * dt, (input.exact ? 30 : 6) * dt)
  c.brake += clamp(wantBrake - c.brake, -16 * dt, (input.exact ? 30 : 14) * dt)
  let aim = input.steer * LOCK
  if (!input.exact) {
    // a key is either down or up, so it asks for as much lock as the front tyres can use at this speed
    const most = Math.min(LOCK, Math.atan((BASE * T.grip * bite * c.hold * G * (0.92 + 0.35 * Math.min(1, (v / 75) ** 2))) / Math.max(v * v, 1)) + 0.035)
    aim = input.steer * most * (set.help ? 1 - 0.12 * ramp(28, 80, pace) : 1) // calmer the faster it goes
    // hands that let the wheel turn into a slide
    const rear = Math.atan2(side - turn * LR, Math.max(pace, 3)), over = Math.sign(rear) * Math.max(0, Math.abs(rear) - 0.06)
    if (v > 4) aim += over * (set.help === 2 ? 1 : 0.85)
    // and that hold the car straight when one side of the road is more slippery than the other
    if (set.help && !input.steer && v > 3) aim -= clamp(turn * 0.35, -0.05, 0.05)
    // on a road, the hands follow the way it bends
    aim = clamp(aim + (input.guide ?? 0), -LOCK, LOCK)
  }
  // a key is pressed at once, but hands take up a turn and let go of it smoothly
  c.ask = input.exact ? aim : c.ask + (aim - c.ask) * Math.min(1, dt / (0.085 - 0.067 * ramp(14, 34, pace)))
  aim = c.ask
  const quick = input.exact ? 14 : (input.steer === 0 || aim * c.wheel < 0 ? 5.2 : 3.6) * (0.62 + 0.38 * ramp(12, 32, pace)) * (0.3 + 0.7 / (1 + (pace / 34) ** 2))
  // at speed the wheel takes a moment to reach the full bend, so that a tap only moves the car over a little
  const letGo = aim * c.wheel < 0 || Math.abs(aim) < Math.abs(c.wheel)
  const swift = input.exact ? 99 : (letGo ? 5 : 1) * Math.max(0.06, Math.abs(aim), Math.abs(c.wheel)) / (0.1 + 0.24 * ramp(8, 40, pace))
  // a tap on the keys while pulling away turns the wheels softly, so that the car does not twitch
  const gentle = input.exact ? 1 : 0.36 + 0.64 * ramp(3, 11, pace)
  { const most = Math.min(quick * gentle, swift) * dt; c.wheel += clamp(aim - c.wheel, -most, most) }
  // the inner wheel turns further than the outer one
  const tan = Math.tan(c.wheel), track = W[0].x
  W[0].steer = Math.atan(tan / (1 - (0.6 * track * tan) / BASE)); W[1].steer = Math.atan(tan / (1 + (0.6 * track * tan) / BASE))

  // ---- air
  const q2 = 0.5 * AIR * v * v, brakingWing = c.brake > 0.5 && v > 25 ? 1 : 0
  // the wing lies flatter as the speed climbs, and stands up under braking
  const wingAim = brakingWing ? 1 : set.wing * (1 - 0.75 * ramp(70, 118, pace))
  c.wing += clamp(wingAim - c.wing, -1.6 * dt, 3.5 * dt)
  c.downF = q2 * (0.62 + 0.22 * set.wing) * (1 - 0.45 * ramp(70, 118, pace)) * (1 + 0.004 * -set.rideF)
  c.downR = q2 * (0.5 + 1.15 * c.wing)
  c.drag = q2 * (DRAG - 0.03 + 0.3 * c.wing ** 2)

  // ---- springs, dampers and the rubber
  const F: Vec = [0, 0, 0], M: Vec = [0, 0, 0] // force and turning force on the body, in the world
  const push = (rx: number, ry: number, rz: number, x: number, y: number, z: number) => { F[0] += x; F[1] += y; F[2] += z; M[0] += ry * z - rz * y; M[1] += rz * x - rx * z; M[2] += rx * y - ry * x }
  const wx = c.w[0] * lx + c.w[1] * ux + c.w[2] * fx, wy = c.w[0] * ly + c.w[1] * uy + c.w[2] * fy, wz = c.w[0] * lz + c.w[1] * uz + c.w[2] * fz
  const drop = [0, 0, 0, 0], rise = [0, 0, 0, 0]
  for (let i = 0; i < 4; i++) {
    const w = W[i], ry = w.r - HIGH, ride = (i < 2 ? set.rideF : set.rideR) / 1000
    const px = w.x * lx + ry * ux + w.z * fx, py = w.x * ly + ry * uy + w.z * fy, pz = w.x * lz + ry * uz + w.z * fz
    w.travel = w.h - c.p[1] - py
    drop[i] = w.travel + ride
    rise[i] = w.v - (c.v[1] + wz * px - wx * pz)
  }
  const up = [Math.max(0, set.rideF) / 1000, Math.max(0, set.rideR) / 1000], bars = BARS * set.bars, third = THIRD * set.spring * (drop[2] + drop[3]) / 2
  let heavy = 0, hold = 0, off = 0
  for (let i = 0; i < 4; i++) {
    const w = W[i], front = i < 2, other = i ^ 1, share = SPRUNG * G * (front ? FRONT : 1 - FRONT) / 2
    const t = w.travel + up[i < 2 ? 0 : 1], d = rise[i] // a raised car has as much room to move as before
    let s = share + SPRING[i] * set.spring * drop[i] + bars * (front ? set.barSplit : 1 - set.barSplit) * (drop[i] - drop[other]) + (front ? 0 : third)
    // dampers: firmer on the way out, and they give way to a sharp bump
    const D = DAMP[i] * set.damper * Math.sqrt(set.spring)
    s += d > 0 ? D * (d < 0.25 ? 0.75 * d : 0.1875 + 0.32 * (d - 0.25)) : D * (d > -0.3 ? 1.15 * d : -0.345 + 0.6 * (d + 0.3))
    if (t > BUMP) s += STOP * (t - BUMP) + 3000 * Math.max(0, d)
    if (t < DROOP) s += STOP * (t - DROOP)
    else s = Math.max(s, -200)

    // where the tyre meets the road. It rolls up a step, so the road is felt a little ahead and behind too
    const ry = w.r - HIGH
    const px = w.x * lx + ry * ux + w.z * fx, pz = w.x * lz + ry * uz + w.z * fz, gx = c.p[0] + px, gz = c.p[2] + pz
    const a = c.yaw + w.steer, sa = Math.sin(a), ca = Math.cos(a)
    let high = -1e9, lean = 0
    for (let j = -2; j <= 2; j++) {
      const o = j * 0.42 * w.r / 2, y = ground.height(gx + sa * o, gz + ca * o, c.p[1]) - (w.r - Math.sqrt(w.r * w.r - o * o))
      if (y > high) { high = y; lean = o / w.r }
    }
    if (ground.soft) { const e = ground.soft(gx, gz), dig = 1 + Math.min(0.5, w.slide * 0.06); w.sink += (e.sink * dig - w.sink) * Math.min(1, dt * 14); w.drag = e.drag * dig; high -= w.sink; off += (e.off ?? 0) / 4 }
    const squash = high + w.r - w.h, load = squash > 0 ? Math.min(60e3, Math.max(0, TYRE_K * squash - TYRE_D * w.v)) : 0
    w.load = load; heavy += load

    // how the tyre slides
    const vx = c.v[0] + wy * pz - wz * -w.h * 0, vz = c.v[2] - wy * px
    const along = vx * sa + vz * ca, across = vx * ca - vz * sa, roll = w.spin * w.r
    const slow = Math.abs(along), g = ground.grip(gx, gz, T, slow)
    hold += g / 4
    w.k = clamp((w.k + (dt / RELAX_X) * (roll - along)) / (1 + (dt / RELAX_X) * slow), -4, 4)
    w.a = clamp((w.a - (dt / RELAX_Y) * across) / (1 + (dt / RELAX_Y) * slow), -1.6, 1.6)
    if (!load) { w.k *= 0.9; w.a *= 0.9 }
    const warm = 1 - 0.17 * clamp(((w.heat - T.best) / 65) ** 2, 0, 1.6), heavyLoad = 1 - 0.11 * (load / (i < 2 ? 3500 : 4600) - 1)
    const mu = T.grip * g * warm * clamp(heavyLoad, 0.55, 1.12) * (1 - 0.22 * w.wear)
    const nk = w.k / SLIP_X, na = w.a / SLIP_Y[i], use = Math.hypot(nk, na), f = use > 1e-4 ? (mu * load * Math.sin(1.45 * Math.atan(1.885 * use))) / use : 0
    w.use = use
    let Fx = f * nk, Fy = f * na * 0.97
    // near standstill the rubber winds up like a spring, and this keeps it from ringing
    const calm = clamp(1 - slow / 3, 0, 1)
    if (calm) { const cap = mu * load; Fx = clamp(Fx + calm * 2600 * (roll - along), -cap, cap); Fy = clamp(Fy - calm * 2600 * across, -cap, cap) }
    w.fx = Fx; w.fy = Fy
    const slideX = roll - along, sliding = Math.hypot(slideX, across)
    w.slide = load > 200 ? (use > 1 ? sliding : 0) : 0
    const work = Math.abs(Fx * slideX) + Math.abs(Fy * across)
    w.heat += dt * ((work * 0.55 + load * slow * 0.0045) / 7200 - (w.heat - 22) * (0.006 + 0.00035 * slow))
    w.heat = Math.min(w.heat, 190)
    w.wear = Math.min(1, w.wear + (work * dt * T.wear) / 9e7)

    // the hub, then the body. A small part of the sideways push goes straight through the wishbones
    const direct = Fy * ROLL_CENTRE[i] / (2 * Math.abs(w.x)) * Math.sign(w.x), pair = W[other].fy * ROLL_CENTRE[i] / (2 * Math.abs(w.x)) * Math.sign(w.x)
    const lift = -(direct + pair)
    w.v += ((load - s + lift) / UNSPRUNG[i] - G) * dt
    w.h += w.v * dt
    const kick = -load * lean / Math.sqrt(1 - lean * lean) // a kerb also pushes back
    const Wx = (Fx + kick) * sa + Fy * ca, Wz = (Fx + kick) * ca - Fy * sa
    push(px, -c.p[1] + high + ROLL_CENTRE[i], pz, Wx, s - lift, Wz)
    // the extra hold acts at the height of the body, so that it does not tip the car over
    if (bite > 1) push(px, 0, pz, Fy * (bite - 1) * ca, 0, -Fy * (bite - 1) * sa)
    // so does the extra force of the brakes
    if (c.brake > 0.05 && Fx * v < 0 && pace > 0.5) { const more = Fx * BITE * c.brake * Math.min(1, (pace - 0.5) / 2); push(px, 0, pz, more * sa, 0, more * ca) }
  }

  // ---- the floor of the car on a kerb
  for (const [bx, by, bz] of BELLY) {
    const y = by - HIGH, rx = bx * lx + y * ux + bz * fx, ry = bx * ly + y * uy + bz * fy, rz = bx * lz + y * uz + bz * fz
    const deep = ground.height(c.p[0] + rx, c.p[2] + rz, c.p[1]) - W[bz > 1 ? 0 : 2].sink * 0.9 - (c.p[1] + ry)
    if (deep <= 0) continue
    const vy = c.v[1] + wz * rx - wx * rz, hit = clamp(160e3 * deep - 5000 * vy, 0, 30e3), vh = Math.hypot(c.v[0], c.v[2]), rub = vh > 0.1 ? ((0.08 + 0.27 * ramp(1, 6, vh)) * hit) / vh : 0
    push(rx, ry, rz, -c.v[0] * rub, hit, -c.v[2] * rub)
    c.scrape = Math.max(c.scrape, Math.min(1, vh / 8))
    c.thump = Math.max(c.thump, clamp(-vy / 2, 0, 1))
  }

  // ---- brakes, with help
  const G1 = ratio(c.gear, set), want = c.brake * 14500, lockK = set.help === 2 ? 0.088 : 0.12
  // with no foot on a pedal the car rolls to a stop and stays there
  const idle = set.help > 0 && set.auto && pace < 4 && !input.gas && !input.brake
  const drive = [0, 0, 0, 0], slowT = [0, 0, 0, 0]
  for (let i = 0; i < 4; i++) {
    const w = W[i], front = i < 2, fade = 1 - 0.35 * ramp(850, 1150, w.disc)
    let t = (want * (front ? set.bias : 1 - set.bias) / 2) * fade
    if (set.help > 0 && pace > 2.5) {
      // in a bend the tyres are busy holding the car, so the brakes leave them room for it
      const most = lockK * Math.sqrt(Math.max(0.3, 1 - (0.85 * w.a / SLIP_Y[i]) ** 2)), deep = -w.k * Math.sign(v), locks = deep > most
      w.abs = clamp(w.abs + clamp((most - 0.012 - deep) * 420, -30, 9) * dt, 0.06, 1)
      if (locks && c.brake > 0.1) c.working.abs = true
    } else w.abs = 1
    t *= w.abs
    if (input.hand && !front) t = Math.max(t, 5200)
    if (idle) t = Math.max(t, pace < 0.8 ? 1500 : 150)
    slowT[i] = t + (load0(w.load) + w.load * w.drag) * w.r + (w.load ? 0 : 45) // in the air a wheel soon stops turning
    w.disc += dt * ((t * Math.abs(w.spin)) / (front ? 3200 : 2700) - (w.disc - 25) * (0.012 + 0.0011 * pace))
  }
  c.hold += (hold - c.hold) * Math.min(1, dt * 12)
  // stability: hold one front wheel when the car turns more, or one rear wheel when it turns less than asked
  let trim = 1
  if (set.help && pace > 2 && !input.hand && heavy > 4000) {
    const most = (0.93 * T.grip * bite * c.hold * G) / pace, wish = clamp((v * Math.tan(c.wheel)) / (BASE * (1 + v * v / 3200)), -most, most)
    c.w[1] += clamp((wish - turn) * EAGER[set.help], -9, 9) * Math.min(1, (pace - 2) / 4) * dt
  }
  if (set.help > 0 && v > 8 && !input.hand) {
    const wish = clamp((v * Math.tan(c.wheel)) / (BASE * (1 + v * v / 1800)), -1.1 * T.grip * bite * c.hold * G / v, 1.1 * T.grip * bite * c.hold * G / v), off = turn - wish
    const extra = Math.abs(off) - (set.help === 2 ? 0.12 : 0.38)
    if (extra > 0 && turn * off > 0) { slowT[off > 0 ? 1 : 0] += Math.min(3200, extra * 14e3); trim = clamp(1 - extra * 3, 0.15, 1); c.working.esc = true }
  }

  // ---- engine, turbos, clutch and gears
  const rpm = c.revs * RPM
  if (c.shifting > 0) { c.shifting -= dt; if (c.shifting < 0.035) c.gear = c.next }
  if (rpm > LIMIT) c.limit = 0.045
  c.limit -= dt
  // drive control looks at how much of the rear tyres' grip is used, for pulling and cornering together
  const pulls = Math.max(W[2].k * W[2].load, W[3].k * W[3].load) * G1 > 0 ? Math.min(Math.max(W[2].use, W[3].use), 3) : 0
  // on grass and earth the wheels may spin a good deal while pulling away: there it helps, and the engine keeps its revs
  const dig = off * (1 - ramp(9, 20, pace))
  const spinning = (pulls - (set.help === 2 ? 0.7 : 0.85) - 1.3 * dig) / ((set.help === 2 ? 0.42 : 0.55) + 0.8 * dig)
  const cutAim = set.help > 0 && pace + Math.abs(W[2].spin) > 1 ? clamp(spinning, 0, 1) * (1 - dig * (1 - ramp(2200, 3600, rpm))) : 0
  c.cut += (cutAim - c.cut) * Math.min(1, dt * (cutAim > c.cut ? 90 : 14))
  if (c.cut > 0.08 && c.gas > 0.2) c.working.tc = true
  const blip = c.shifting > 0 && c.next < c.gear ? 0.7 : 0
  const open = c.limit > 0 ? 0 : c.shifting > 0 && c.next >= c.gear ? 0.05 : Math.max(blip, c.gas * (back ? 0.7 : 1) * trim * (1 - 0.96 * c.cut))
  const full = ramp(1400, 3600, rpm) * Math.min(1, c.gas * 1.15), lag = full > c.boost ? 0.16 + 0.75 * (1 - ramp(1500, 5200, rpm)) : 0.28
  c.boost += ((full - c.boost) * dt) / lag
  let torque = open * (at(ASLEEP, rpm) + at(BOOSTED, rpm) * c.boost) - (1 - open) * (38 + rpm * 0.021)
  if (rpm < IDLE + 60) torque = Math.max(torque, (IDLE + 60 - rpm) * 1.4)

  // the clutch bites as the revs rise when pulling away, and then stays shut
  const axle = (W[2].spin + W[3].spin) / 2, shaft = axle * G1, launch = 1200 + 3000 * c.gas
  const shut = idle ? 0 : shaft * RPM > 1500 && c.shifting <= 0 ? 1 : c.shifting > 0 ? 0 : ramp(IDLE + 150, launch, rpm) * (c.gas > 0.02 || Math.abs(shaft * RPM) > IDLE + 100 ? 1 : 0)
  c.clutch += clamp(shut - c.clutch, -40 * dt, 16 * dt)
  const inertia = (2 * SPIN_I[2]) / (G1 * G1), road = (W[2].fx * W[2].r + W[3].fx * W[3].r + (slowT[2] * Math.sign(W[2].spin) + slowT[3] * Math.sign(W[3].spin))) / G1
  const same = ((c.revs - shaft) / dt + torque / ENGINE_I + road / inertia) / (1 / ENGINE_I + 1 / inertia), grab = CLUTCH * c.clutch, through = clamp(same, -grab, grab)
  c.revs = Math.max(60, c.revs + ((torque - through) / ENGINE_I) * dt)
  // the gearbox brings the engine to the revs of the new gear before the clutch bites, so that a change in the middle of a bend does not upset the car
  if (set.help && pace > 6 && c.since < 0.4 && c.gear === c.next && c.clutch < 0.95 && shaft > IDLE / RPM) c.revs += (Math.min(shaft, LIMIT / RPM) - c.revs) * Math.min(1, dt * 110)
  // the differential lets the wheels differ in a bend, but not run away
  const both = through * G1, gap = clamp((W[2].spin - W[3].spin) * (SPIN_I[2] / dt) * 0.4, -(90 + 0.3 * Math.abs(both)), 90 + 0.3 * Math.abs(both))
  drive[2] = both / 2 - gap; drive[3] = both / 2 + gap

  for (let i = 0; i < 4; i++) {
    const w = W[i], free = w.spin + ((drive[i] - w.fx * w.r) / SPIN_I[i]) * dt, stop = (slowT[i] / SPIN_I[i]) * dt
    w.spin = Math.abs(free) <= stop ? 0 : free - Math.sign(free) * stop
    w.angle = (w.angle + w.spin * dt) % (Math.PI * 2)
  }

  // ---- everything together
  const vh = Math.hypot(c.v[0], c.v[2])
  if (vh > 0.01) { F[0] -= (c.drag * c.v[0]) / vh; F[2] -= (c.drag * c.v[2]) / vh }
  push(fx * LF, 0, fz * LF, 0, -c.downF, 0)
  push(-fx * LR, 0, -fz * LR, 0, -c.downR, 0)
  c.push += ((F[0] * sin + F[2] * cos) / MASS - c.push) * Math.min(1, dt * 25)
  c.side += ((F[0] * cos - F[2] * sin) / MASS - c.side) * Math.min(1, dt * 25)
  c.v[0] += (F[0] / MASS) * dt
  c.v[1] += (F[1] / SPRUNG - G) * dt
  c.v[2] += (F[2] / MASS) * dt
  for (let i = 0; i < 3; i++) c.p[i] += c.v[i] * dt
  const m: Vec = [M[0] * lx + M[1] * ly + M[2] * lz, M[0] * ux + M[1] * uy + M[2] * uz, M[0] * fx + M[1] * fy + M[2] * fz], [a, b, d] = c.w
  c.w[0] += ((m[0] - (INERTIA[2] - INERTIA[1]) * b * d) / INERTIA[0]) * dt
  c.w[1] += ((m[1] - (INERTIA[0] - INERTIA[2]) * d * a) / INERTIA[1]) * dt
  c.w[2] += ((m[2] - (INERTIA[1] - INERTIA[0]) * a * b) / INERTIA[2]) * dt
  const [ox, oy, oz] = c.w, hd = dt / 2
  const q: typeof c.q = [qx + hd * (qw * ox + qy * oz - qz * oy), qy + hd * (qw * oy + qz * ox - qx * oz), qz + hd * (qw * oz + qx * oy - qy * ox), qw - hd * (qx * ox + qy * oy + qz * oz)], len = Math.hypot(...q)
  c.q = [q[0] / len, q[1] / len, q[2] / len, q[3] / len]
}
/** What rolling costs. */
const load0 = (load: number) => load * 0.012

/** Something solid at (lx, lz) from the middle of the car pushes it away along (nx, nz). Gives how hard it hit, 0 to 1. */
export function knock(c: CarState, nx: number, nz: number, deep: number, lx: number, lz: number) {
  c.p[0] += nx * deep; c.p[2] += nz * deep
  const px = c.v[0] + c.w[1] * lz, pz = c.v[2] - c.w[1] * lx, into = -(px * nx + pz * nz)
  if (into <= 0) return 0
  const arm = lz * nx - lx * nz, j = (into * 1.18) / (1 / MASS + (arm * arm) / INERTIA[1])
  // it also rubs along the wall
  const tx = -nz, tz = nx, slide = px * tx + pz * tz, armT = lz * tx - lx * tz, rub = clamp(-slide / (1 / MASS + (armT * armT) / INERTIA[1]), -0.3 * j, 0.3 * j)
  c.v[0] += (nx * j + tx * rub) / MASS; c.v[2] += (nz * j + tz * rub) / MASS
  c.w[1] = clamp(c.w[1] + (arm * j + armT * rub) / INERTIA[1], -2.6, 2.6)
  return Math.min(1, into / 14)
}
