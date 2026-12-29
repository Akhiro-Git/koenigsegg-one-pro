/**
 * The loudspeakers of the car. Music and radio go through here, so that they sound as if they come out of the car: full and close
 * from the driver's seat, dull and from one place when the camera is outside, clearer when a door is open.
 */
import { whiteNoise } from '../lib/samples'

type Spot = { x: number; y: number; z: number }
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** The short answer of a small, padded cabin: a few early knocks from glass and doors, and hardly any tail. */
function cabin(ctx: BaseAudioContext) {
  const b = whiteNoise(ctx, 0.16, 2), n = ctx.sampleRate
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let last = 0
    for (let i = 0; i < d.length; i++) { const t = i / n; last += (d[i] - last) * 0.42; d[i] = last * Math.exp(-t * 46) * (t < 0.0016 ? 0 : 1) * 0.5 }
    for (const [ms, g] of [[2.1 + c * 0.4, 0.75], [3.7 - c * 0.5, -0.55], [5.9 + c * 0.7, 0.42], [9.3 - c, -0.3]]) d[Math.round((ms / 1000) * n)] += g
  }
  return b
}

/** How much gets through the closed car: where its walls begin to swallow the treble, twice, and what slips out through the gaps. */
const SHUT = [470, 1350, 0.055]

/** Everything between a song and the ears. `move` is called for every picture. */
export function carSpeakers(ctx: BaseAudioContext, to: AudioNode = ctx.destination) {
  const f = (type: BiquadFilterType, frequency: number, gain = 0, Q = 0.7) => new BiquadFilterNode(ctx, { type, frequency, gain, Q })
  const bus = new GainNode(ctx, { gain: 1 }), out = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 8, ratio: 6, attack: 0.004, release: 0.16 })
  out.connect(to)
  // ---- in the seat: warm in the bass like every small room, a little dip where the ears are close to the door, both sides mixed somewhat
  const low = f('lowshelf', 105, 5), box = f('peaking', 230, -2.5, 1.1), near = f('peaking', 2600, 1.8, 0.8), top = f('highshelf', 9500, -3)
  const inside = new GainNode(ctx, { gain: 0 }), room = new ConvolverNode(ctx, { buffer: cabin(ctx) }), dry = new GainNode(ctx, { gain: 0.8 }), wet = new GainNode(ctx, { gain: 0.34 })
  bus.connect(low).connect(box).connect(near).connect(top)
  // the driver sits on the left: the left door is closer, the right one comes a moment later
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 }), join = new ChannelMergerNode(ctx, { numberOfInputs: 2 }), wide = new GainNode(ctx, { gain: 1, channelCount: 2, channelCountMode: 'explicit' })
  top.connect(wide).connect(split)
  const way = (from: number, ear: number, gain: number, late: number) => { const d = new DelayNode(ctx, { delayTime: late, maxDelayTime: 0.02 }); split.connect(d, from); d.connect(new GainNode(ctx, { gain })).connect(join, 0, ear) }
  way(0, 0, 0.9, 0); way(0, 1, 0.24, 0.0007); way(1, 1, 0.78, 0.0017); way(1, 0, 0.26, 0.0023)
  join.connect(dry).connect(inside); join.connect(room).connect(wet).connect(inside); inside.connect(out)
  // ---- outside: the body of the car swallows the treble and hums along with the bass. An open door lets the rest out
  const one = new GainNode(ctx, { gain: 0.8, channelCount: 1, channelCountMode: 'explicit' }), hum = f('peaking', 92, 6, 1.2), wall1 = f('lowpass', SHUT[0], 0, 0.6), wall2 = f('lowpass', SHUT[1], 0, 0.5), gap = f('highpass', 500, 0, 0.5), leak = new GainNode(ctx, { gain: SHUT[2] }), air = f('lowpass', 16000, 0, 0.5), outside = new GainNode(ctx, { gain: 0 })
  const place = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 3.2, rolloffFactor: 1.15, maxDistance: 400 })
  bus.connect(one); one.connect(hum).connect(wall1).connect(wall2).connect(air); one.connect(gap).connect(leak).connect(air); air.connect(place).connect(outside).connect(out)
  const set = (p: AudioParam, v: number, t: number) => (t ? p.setTargetAtTime(v, ctx.currentTime, t) : (p.value = v))
  let first = true
  return {
    /** What plays into the car. */
    bus,
    /** The car, the camera with the ways it looks and holds its head, whether it is in the seat, and how far a door is open (0 to 1). */
    move(car: Spot, eye: Spot, look: Spot, up: Spot, seated: boolean, open: number) {
      const t = first ? 0 : 0.05, slow = first ? 0 : 0.12, d = Math.hypot(car.x - eye.x, car.y - eye.y, car.z - eye.z), L = ctx.listener
      first = false
      if (L.positionX) { set(L.positionX, eye.x, t); set(L.positionY, eye.y, t); set(L.positionZ, eye.z, t); set(L.forwardX, look.x, t); set(L.forwardY, look.y, t); set(L.forwardZ, look.z, t); set(L.upX, up.x, t); set(L.upY, up.y, t); set(L.upZ, up.z, t) }
      else { L.setPosition(eye.x, eye.y, eye.z); L.setOrientation(look.x, look.y, look.z, up.x, up.y, up.z) } // Firefox
      set(place.positionX, car.x, t); set(place.positionY, car.y + 0.7, t); set(place.positionZ, car.z, t)
      const o = soft(0, 0.7, open)
      set(inside.gain, seated ? 1 : 0, slow); set(outside.gain, seated ? 0 : 1.25 - 0.35 * o, slow)
      set(wall1.frequency, SHUT[0] * (9000 / SHUT[0]) ** o, slow); set(wall2.frequency, SHUT[1] * (14000 / SHUT[1]) ** o, slow); set(hum.gain, 6 - 4 * o, slow); set(leak.gain, SHUT[2] + (0.235 - SHUT[2]) * o, slow)
      set(air.frequency, Math.max(1800, 17000 / (1 + d / 45)), slow)
      // with the doors open some of the cabin's bass gets away
      set(low.gain, 5 - 2.5 * o, slow); set(wet.gain, 0.34 - 0.16 * o, slow)
      return { d, o }
    },
  }
}

/** The one pair of speakers of the page. They have their own clock, so the music goes on in photo mode and when the engine's sound is off. */
let ctx: AudioContext | undefined, mine: ReturnType<typeof carSpeakers> | undefined
const joined = new WeakSet<HTMLMediaElement>()
/** Lets a player play through the car. The element's own volume still counts. Has to be called while the visitor presses something. */
export function through(el: HTMLMediaElement) {
  try {
    ctx ??= new AudioContext({ latencyHint: 'playback' }); mine ??= carSpeakers(ctx)
    if (!joined.has(el)) { new MediaElementAudioSourceNode(ctx, { mediaElement: el }).connect(mine.bus); joined.add(el) }
    void ctx.resume()
  } catch { /* it plays from the browser then */ }
}
/** How loud everything is that plays through the car. False when this browser has no such speakers, and the players have to do it. */
export const gain = (v: number) => { if (mine) mine.bus.gain.value = v; return !!mine }
/** Players that a page may only make louder or quieter, such as YouTube's: they hear how loud the car is from here, 0 to 1. */
export const loud = { now: 1, tell: undefined as ((v: number) => void) | undefined }
export function hear(...a: Parameters<ReturnType<typeof carSpeakers>['move']>) {
  mine?.move(...a)
  if (!loud.tell) return
  const [car, eye, , , seated, open] = a, d = Math.hypot(car.x - eye.x, car.y - eye.y, car.z - eye.z), v = seated ? 1 : (0.42 + 0.3 * soft(0, 0.7, open)) / (1 + Math.max(0, d - 5) / 14)
  if (Math.abs(v - loud.now) > 0.02) { loud.now = v; loud.tell(v) }
}
