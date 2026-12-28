/**
 * The story runs on one number, p. Its whole part is the scene and its
 * fraction is how far through that scene the visitor has scrolled:
 * 0 silence, 1 awakening, 2 carbon, 3 craft, 4 heart, 5 wind, 6 launch, 7 road, 8 night, 9 yours, 10 farewell.
 */
export const SCENES = ['silence', 'awakening', 'philosophy', 'craft', 'engineering', 'airflow', 'launch', 'road', 'night', 'configure', 'commission'] as const

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (t: number) => t * t * (3 - 2 * t)
/** 0 before a, 1 after b, eased between. */
export const ramp = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)))
export const window01 = (p: number, a: number, b: number, c: number, d: number) => ramp(p, a, b) * (1 - ramp(p, c, d))

/** Camera: azimuth from the nose, elevation (degrees), distance, target x y z, lens, how much a tall screen pulls back, screen shift. */
type Shot = { p: number; az: number; el: number; d: number; t: [number, number, number]; fov: number; wide: number; sx: number }
const S = (p: number, az: number, el: number, d: number, t: [number, number, number], fov = 30, wide = 1, sx = 0): Shot => ({ p, az, el, d, t, fov, wide, sx })
// prettier-ignore
export const SHOTS: Shot[] = [
  S(0.00,  38,  6, 10.2, [0, 0.80, 0], 20, 1, 0.04),
  S(0.30,  42,  6, 10.2, [0, 0.80, 0], 20, 1, 0.04),
  S(0.85,  88,  3, 11.6, [0, 0.55, 0], 20),
  S(1.15,  32,  4,  9.6, [0, 0.55, 0.4], 20),
  S(1.50,  28,  4,  9.8, [0, 0.60, 0.2], 20),
  S(2.10,  40,  9, 11.4, [0, 0.48, 0], 20, 1, 0.18),
  S(2.30,  46, 10, 11.4, [0, 0.48, 0], 20, 1, 0.18),
  S(2.90, 122, 12, 11.4, [0, 0.48, 0], 20, 1, 0.18),
  S(3.10,  64,  5,  4.4, [0.95, 0.38, 1.30], 20, 0.25, 0.30),
  S(3.30,  78,  4,  4.1, [0.95, 0.38, 1.30], 20, 0.25, 0.25),
  S(3.46, 150, 18,  6.4, [0, 0.72, -1.50], 20, 0.45, 0.30),
  S(3.62, 164, 21,  5.9, [0, 0.72, -1.50], 20, 0.45, 0.26),
  S(3.80,  58, 30,  5.9, [0, 0.72, 0.15], 20, 0.35, 0.31),
  S(3.96,  40, 36,  5.3, [0, 0.72, 0.15], 20, 0.35, 0.31),
  S(4.25,  48, 24, 11.8, [0, 0.36, 0], 20, 1, 0.24),
  S(4.85, 128, 32, 11.4, [0, 0.36, 0], 20, 1, 0.21),
  S(5.16,  96,  5, 12.6, [0, 0.50, -0.1], 20),
  S(5.52,  88,  4, 12.2, [0, 0.50, -0.1], 20),
  S(5.80, 136, 13, 11.6, [0, 0.42, -0.5], 20, 1, 0.03),
  S(5.94, 142, 12, 11.4, [0, 0.42, -0.5], 20, 1, 0.03),
  S(6.12, 150,  7, 11.4, [0, 0.56, 0], 20, 1, -0.10),
  S(6.40, 128,  4,  9.6, [0, 0.52, 0], 27, 0.9, -0.06),
  S(6.80,  66,  3,  8.4, [0, 0.55, 0], 32, 0.9, 0),
  S(7.10,  60,  3,  8.3, [0, 0.55, 0], 32, 0.9, 0),
  S(8.75,  82,  4, 12.4, [0, 0.62, 0], 20),
  S(9.60,  82,  4, 12.4, [0, 0.62, 0], 20),
  S(10.10, 150,  7, 11.8, [0, 0.42, 0], 20, 1, -0.22),
  S(10.35, 153,  7, 12.0, [0, 0.36, 0], 20, 1, -0.22),
  S(11.00, 158,  7, 12.2, [0, -1.25, 0], 20, 1, -0.22),
]

export function shotAt(p: number) {
  let i = 0
  while (i < SHOTS.length - 2 && p > SHOTS[i + 1].p) i++
  const a = SHOTS[i], b = SHOTS[i + 1]
  const k = ramp(p, a.p, b.p)
  const l = (x: number, y: number) => x + (y - x) * k
  return {
    az: l(a.az, b.az), el: l(a.el, b.el), d: l(a.d, b.d), fov: l(a.fov, b.fov), wide: l(a.wide, b.wide), sx: l(a.sx, b.sx),
    t: [l(a.t[0], b.t[0]), l(a.t[1], b.t[1]), l(a.t[2], b.t[2])] as const,
  }
}

/** The story's own colours. The visitor's choice takes over at the configurator. */
const HERO = 'blue', POUR = 'orange'
export function paintAt(p: number) {
  if (p < 0.92) return { under: HERO, over: HERO, bare: 0, flow: 1 } as const // swapped for bare carbon while the lights are out
  if (p < 8.4) return { under: POUR, over: POUR, bare: 1, flow: ramp(p, 2.36, 2.86) } as const
  return { under: POUR, over: null, bare: 0, flow: ramp(p, 8.95, 9.18) } as const
}

/** The road film's three parts and how many pictures each has. They follow on from one another in one numbering. */
export const FILM = { day: 106, dusk: 36, night: 96 }
const roadFrame = (p: number) => {
  if (p < 8) return clamp((p - 7.02) / 0.95) * (FILM.day - 1)
  if (p < 8.2) return FILM.day - 1 + ((p - 8) / 0.2) * FILM.dusk
  return FILM.day + FILM.dusk + clamp((p - 8.2) / 0.61) * (FILM.night - 1)
}

/** What the car and studio are doing at p. */
export const stateAt = (p: number) => {
  const flick = p > 1.05 && p < 1.13 ? (Math.floor(p * 100) % 2 ? 0.15 : 0.7) : ramp(p, 1.13, 1.2)
  const night = window01(p, 0.42, 0.8, 1.42, 1.72)
  return {
    dark: Math.max(ramp(p, 0.36, 0.7) * (1 - ramp(p, 1.55, 1.95)), window01(p, 3.98, 4.2, 8.2, 8.5)),
    power: 1 - night,
    trace: ramp(p, 0.6, 1.0), // how much of the outline is drawn
    rim: window01(p, 0.56, 0.66, 1.4, 1.7) * (1 - 0.45 * ramp(p, 1.0, 1.15)),
    head: Math.max(flick, 0) * 1,
    tail: Math.max(ramp(p, 1.2, 1.5) * 1.5, window01(p, 5.9, 6.1, 7.1, 7.3) * 14, ramp(p, 9.9, 10.2) * 9),
    ghost: window01(p, 4.06, 4.28, 4.86, 5.06),
    cabin: window01(p, 3.62, 3.8, 3.98, 4.1),
    air: window01(p, 5.06, 5.14, 5.94, 6.08), // smoke in the wind tunnel
    wind: ramp(p, 5.12, 5.6) * (1 - ramp(p, 5.92, 6.1)),
    launch: window01(p, 6.2, 6.6, 6.98, 7.1),
    // the road film: opens over the dark studio, plays with the scroll, then clears to the light one
    road: { open: ramp(p, 6.94, 7.08), gone: ramp(p, 8.84, 8.93), frame: roadFrame(p), sundown: ramp(p, 8.02, 8.2) },
  }
}

/** How loud the tyres are at each point of the road film: silent by day, and soft in the slow turn at night. */
const TYRES = [[0, 0], [112, 0], [142, 0.1], [152, 0.4], [172, 0.28], [200, 0.2], [225, 0.08], [237, 0.03]]
export function tyresAt(frame: number) {
  const i = Math.max(1, TYRES.findIndex((t) => t[0] >= frame)), a = TYRES[i - 1], b = TYRES[i]
  return a[1] + (b[1] - a[1]) * clamp((frame - a[0]) / (b[0] - a[0]))
}

/** Shared, mutable. Written by the scroll and pointer handlers, read once per frame by the director. */
export const story = { target: 0, p: 0, orbit: { az: 0, el: 0, zoom: 0 }, wake: () => {} }
