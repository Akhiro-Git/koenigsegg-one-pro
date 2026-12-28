import { roadSound } from '../lib/roadSound'
import { repeat, sample, whiteNoise } from '../lib/samples'

/** The site's Aston Martin, following the pedal. Credits are in public/sound/drive/CREDITS.md. */
const FILES = ['start', 'idle', 'mid', 'power', 'lift'] as const
/** The loudest tone in each recording that repeats, and how long one turn of it lasts. */
const IDLE = { hertz: 74, loop: 3.6 }, MID = { hertz: 330, loop: 1.51981 }, POWER = { hertz: 500, loop: 2.52044 }
const REDLINE = 620

/** The speed at the red line in each gear, in metres per second. */
const TOPS = [24, 38, 55, 74, 97, 126]
export type Gears = { gear: number; revs: number }
/** Changes gear like an automatic: late on the way up, and later still on the way down, so it never hunts. */
export function shift(g: Gears, speed: number, gas: number) {
  const v = Math.abs(speed), top = speed < -0.5 ? 26 : TOPS[g.gear]
  if (speed < 0) g.gear = 0
  else if (v > top * (gas ? 0.97 : 0.8) && g.gear < TOPS.length - 1) g.gear++
  else if (g.gear && v < TOPS[g.gear - 1] * (gas ? 0.8 : 0.5)) g.gear--
  const wheels = v / (speed < -0.5 ? 26 : TOPS[g.gear])
  g.revs = Math.min(1, Math.max(0.12, wheels, gas * 0.34)) // the clutch slips while pulling away
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))

function ring(ctx: BaseAudioContext) {
  const b = whiteNoise(ctx, 1.7, 2)
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= Math.exp((-i / ctx.sampleRate) * 4.2) }
  return b
}

export function driveSound(ctx: BaseAudioContext, from = 'drive/start') {
  const master = new GainNode(ctx, { gain: 0 })
  master.connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4, attack: 0.003 })).connect(ctx.destination)
  const deep = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 130, gain: 5 })
  deep.connect(master)
  // the tunnel answers back
  const echo = new ConvolverNode(ctx, { buffer: ring(ctx) }), wet = new GainNode(ctx, { gain: 0 })
  deep.connect(wet).connect(echo).connect(master)
  const open = new GainNode(ctx, { gain: 1 }) // the sea and the crickets, which stay outside
  open.connect(master)
  const coast = roadSound(ctx, open)
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1500, Q: 0.3 }), running = new GainNode(ctx, { gain: 0 })
  tone.connect(running).connect(deep)
  const gains = { idle: new GainNode(ctx, { gain: 0.5 }), mid: new GainNode(ctx, { gain: 0 }), power: new GainNode(ctx, { gain: 0 }) }
  for (const g of Object.values(gains)) g.connect(tone)
  const wind = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 400, Q: 0.5 }), rush = new GainNode(ctx, { gain: 0 })
  wind.connect(rush).connect(master)
  const slide = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 900, Q: 1.4 }), scrub = new GainNode(ctx, { gain: 0 })
  slide.connect(scrub).connect(master)

  // the air another car pushes aside as it goes by
  const gust = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 520, Q: 0.6 }), swish = new GainNode(ctx, { gain: 0 }), pan = new StereoPannerNode(ctx)
  gust.connect(swish).connect(pan).connect(master)

  // loose ground under the wheels, and rain on the car
  const gravel = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 240, Q: 0.8 }), rumble = new GainNode(ctx, { gain: 0 })
  gravel.connect(rumble).connect(master)
  const howl = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 300, Q: 1.6 }), gale = new GainNode(ctx, { gain: 0 })
  howl.connect(gale).connect(open)
  const drops = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 3400, Q: 0.35 }), shower = new GainNode(ctx, { gain: 0 })
  drops.connect(shower).connect(open)

  const sounds = {} as Record<(typeof FILES)[number], AudioBuffer>
  let nodes: Record<'idle' | 'mid' | 'power', AudioBufferSourceNode> | undefined, started = false, popped = -9, bumped = -9, noise: AudioBuffer | undefined, dark = 0, hush = 0
  const once = (name: 'start' | 'lift', gain: number) => {
    const s = new AudioBufferSourceNode(ctx, { buffer: sounds[name] })
    s.connect(new GainNode(ctx, { gain })).connect(deep)
    s.start()
  }
  const ready = Promise.all(FILES.map(async (n) => { sounds[n] = await sample(ctx, n === 'start' ? from : `drive/${n}`) })).then(() => {
    nodes = {
      idle: repeat(ctx, sounds.idle, IDLE.loop, gains.idle),
      mid: repeat(ctx, sounds.mid, MID.loop, gains.mid),
      power: repeat(ctx, sounds.power, POWER.loop, gains.power),
    }
    noise = whiteNoise(ctx, 3)
    repeat(ctx, noise, 2.8, wind)
    repeat(ctx, noise, 2.6, slide, 0.7)
    repeat(ctx, noise, 2.7, gust, 1.1)
    repeat(ctx, noise, 2.9, gravel, 0.4)
    repeat(ctx, noise, 2.3, drops, 0.9)
    repeat(ctx, noise, 2.95, howl, 1.6)
    if (started) ignite()
  })
  ready.catch((e) => console.error(e)) // the game carries on in silence
  /** The running engine comes in under the last of the start-up. Driving off at once brings it in sooner. */
  const ignite = () => {
    once('start', 1.6)
    running.gain.setTargetAtTime(1, ctx.currentTime + 1.3, 0.5)
  }

  return {
    ready,
    start() {
      if (started) return
      started = true
      if (nodes) ignite()
    },
    volume(v: number) {
      master.gain.cancelScheduledValues(ctx.currentTime)
      master.gain.setTargetAtTime(v * 0.6, ctx.currentTime, 0.12)
    },
    /** revs, gas, speed and slide each run from 0 to 1. */
    set(revs: number, gas: number, speed: number, sliding: number) {
      if (!nodes) return
      const t = ctx.currentTime, hertz = REDLINE * revs, slow = 0.045
      nodes.idle.playbackRate.setTargetAtTime(hertz / IDLE.hertz, t, slow)
      nodes.mid.playbackRate.setTargetAtTime(hertz / MID.hertz, t, slow)
      nodes.power.playbackRate.setTargetAtTime(hertz / POWER.hertz, t, slow)
      // each recording is used near the revs it was made at, and hands over to the next
      const a = clamp((hertz - 95) / 90), b = clamp((hertz - 340) / 110), load = 0.38 + 0.62 * gas
      const part = (v: number) => Math.sin((v * Math.PI) / 2)
      gains.idle.gain.setTargetAtTime(0.55 * part(1 - a), t, 0.06)
      gains.mid.gain.setTargetAtTime(0.85 * load * part(a) * part(1 - b), t, 0.06)
      gains.power.gain.setTargetAtTime(load * part(b), t, 0.06)
      tone.frequency.setTargetAtTime(700 + revs * 2600 + gas * 9000, t, 0.07) // duller with the foot off the pedal
      rush.gain.setTargetAtTime(0.4 * speed ** 1.6, t, 0.15)
      wind.frequency.setTargetAtTime(350 + 900 * speed, t, 0.15)
      scrub.gain.setTargetAtTime(0.22 * sliding, t, 0.08)
      coast.set((1 - dark) * 0.9 * (1 - hush * 0.6), dark * (1 - hush), speed * 0.9, t) // no crickets in the snow or the rain
    },
    /** night and covered each run from 0 to 1. */
    place(night: number, covered: number) {
      dark = night
      open.gain.setTargetAtTime(1 - 0.85 * covered, ctx.currentTime, 0.2)
      wet.gain.setTargetAtTime(0.55 * covered, ctx.currentTime, 0.15)
    },
    /** rough, rain, snow and breeze each run from 0 to 1. */
    ground(rough: number, rain: number, snow: number, breeze: number) {
      const t = ctx.currentTime
      hush = Math.max(rain, snow)
      gale.gain.setTargetAtTime(0.16 * breeze ** 1.5, t, 0.3)
      howl.frequency.setTargetAtTime(260 + 420 * breeze, t, 0.4)
      rumble.gain.setTargetAtTime(1.5 * rough, t, 0.08)
      gravel.frequency.setTargetAtTime(170 + 420 * rough, t, 0.1)
      shower.gain.setTargetAtTime(0.085 * rain, t, 0.3)
    },
    /** Into the water. */
    splash(force: number) {
      if (!noise) return
      const t = ctx.currentTime, s = new AudioBufferSourceNode(ctx, { buffer: noise }), tone = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 900, Q: 0.5 }), g = new GainNode(ctx, { gain: 0 })
      tone.frequency.setTargetAtTime(260, t, 0.35)
      g.gain.setTargetAtTime(0.3 + 0.9 * force, t, 0.02)
      g.gain.setTargetAtTime(0, t + 0.12, 0.3)
      s.connect(tone).connect(g).connect(master)
      s.start(t, 0.2, 1.8)
    },
    /** near runs from 0 to 1, side from -1 on the left to 1 on the right. */
    pass(near: number, side: number) {
      swish.gain.setTargetAtTime(1.3 * near, ctx.currentTime, 0.04)
      if (near > 0.02) pan.pan.setTargetAtTime(side * 0.7, ctx.currentTime, 0.05)
    },
    /** Someone else's horn. */
    honk(loud: number) {
      const t = ctx.currentTime, g = new GainNode(ctx, { gain: 0 }), soft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1900 })
      for (const frequency of [392, 494]) {
        const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency })
        o.connect(soft)
        o.start(t)
        o.stop(t + 0.8)
      }
      g.gain.setTargetAtTime(0.1 * loud + 0.03, t, 0.015)
      g.gain.setTargetAtTime(0, t + 0.5, 0.04)
      soft.connect(g).connect(master)
    },
    /** A knock against the wall. */
    hit(strength: number) {
      const t = ctx.currentTime
      if (!noise || t - bumped < 0.25) return
      bumped = t
      const s = new AudioBufferSourceNode(ctx, { buffer: noise }), low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 260 + 500 * strength }), g = new GainNode(ctx, { gain: 0.5 + 1.6 * strength })
      g.gain.setTargetAtTime(0, t + 0.02, 0.06)
      s.connect(low).connect(g).connect(master)
      s.start(t, Math.random() * 2, 0.5)
    },
    /** The crackle when the driver lifts off at high revs, or changes up. */
    pop(gain: number) {
      if (!nodes || ctx.currentTime - popped < 0.7) return
      popped = ctx.currentTime
      once('lift', gain)
    },
  }
}
