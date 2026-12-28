import { repeat, sample, whiteNoise } from './samples'

/** The road's own sounds: a real sea and real crickets, with breeze and rolling tyres made from noise. The film has a softer sea by day, without tyres, and a song in place of the crickets at night; the game keeps them all. Credits are in public/sound/CREDITS.md. */
const SEA = 17, CRICKETS = 9.1, SHORE = 24 // how long one turn of each recording lasts, in seconds
/** The night's song: how long one turn of it lasts, and one bar. It starts muffled at sunset and opens up on a new bar as the car drives in. */
const SONG = 38.4, BAR = 2.4, DRIVES_IN = 1.9

/** film: for the site's road film, not the game. */
export function roadSound(ctx: BaseAudioContext, out: AudioNode, film = false) {
  const channel = () => { const g = new GainNode(ctx, { gain: 0 }); g.connect(out); return g }
  const day = channel(), night = channel(), tyres = channel()
  const bed = whiteNoise(ctx, 9, 2)
  /** Filtered noise whose level rises and falls slowly. */
  const layer = (to: AudioNode, type: BiquadFilterType, frequency: number, Q: number, gain: number, swell: [rate: number, depth: number][] = [], offset = 0) => {
    const f = new BiquadFilterNode(ctx, { type, frequency, Q }), g = new GainNode(ctx, { gain })
    repeat(ctx, bed, 8.8, f, offset)
    f.connect(g).connect(to)
    for (const [rate, depth] of swell) {
      const lfo = new OscillatorNode(ctx, { frequency: rate })
      lfo.connect(new GainNode(ctx, { gain: gain * depth })).connect(g.gain)
      lfo.start()
    }
  }
  if (!film) layer(day, 'bandpass', 620, 0.8, 0.07, [[0.23, 0.4], [0.07, 0.4]], 4) // breeze
  layer(tyres, 'bandpass', 880, 0.6, 0.26, [], 3)
  layer(tyres, 'lowpass', 120, 0.7, 0.45, [], 6)

  const music = new GainNode(ctx, { gain: 0 }), muffle = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 240 })
  muffle.connect(music).connect(out)
  let tune: AudioBuffer | undefined, dusk = 0, playing: { source: AudioBufferSourceNode; since: number; open: boolean } | undefined
  /** n is how far the night has come: above 0 from the first of the sunset, 1 once it is dark. */
  const sing = (n: number, at: number) => {
    dusk = n
    if (n > 0.01 && !playing && tune) {
      const late = n > 0.99 // the sound was switched on, or the visitor arrived, in the middle of the night
      muffle.frequency.cancelScheduledValues(at)
      muffle.frequency.setValueAtTime(late ? 18000 : 240, at)
      playing = { source: repeat(ctx, tune, SONG, muffle, late ? 0 : Math.max(0, BAR - DRIVES_IN)), since: at, open: late }
    }
    if (!playing) return
    if (n > 0.99 && !playing.open) {
      playing.open = true
      muffle.frequency.setTargetAtTime(18000, Math.max(at, playing.since + DRIVES_IN), 0.03)
    }
    music.gain.setTargetAtTime(n > 0.01 ? 0.5 : 0, at, n > 0.01 ? 0.15 : 0.5)
    if (n > 0.01) return
    playing.source.stop(at + 3)
    playing = undefined
  }

  const ready = Promise.all([
    sample(ctx, 'sea').then((sea) => {
      const near = new GainNode(ctx, { gain: 0.6 }), far = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 700 })
      if (!film) near.connect(day)
      far.connect(new GainNode(ctx, { gain: film ? 0.22 : 0.5 })).connect(night) // the same sea, further off
      repeat(ctx, sea, SEA, near).connect(far)
    }),
    film && sample(ctx, 'shore').then((b) => repeat(ctx, b, SHORE, day)),
    film ? undefined : sample(ctx, 'crickets').then((chirps) => {
      const level = new GainNode(ctx, { gain: 0.24 }), left = new StereoPannerNode(ctx, { pan: -0.55 }), right = new StereoPannerNode(ctx, { pan: 0.7 })
      level.connect(night)
      left.connect(level)
      right.connect(new GainNode(ctx, { gain: 0.5 })).connect(level)
      repeat(ctx, chirps, CRICKETS, left)
      repeat(ctx, chirps, CRICKETS, right, 3.7).playbackRate.value = 0.94 // a second one across the road
    }),
    film && sample(ctx, 'night').then((b) => { tune = b; sing(dusk, ctx.currentTime) }),
  ])
  ready.catch((e) => console.error(e))

  return {
    ready,
    /** How much of the day, the night and the moving car to hear, each from 0 to 1. */
    set(d: number, n: number, moving: number, at = ctx.currentTime, slow = 0.25) {
      day.gain.setTargetAtTime(film ? d * 0.6 : d, at, slow)
      night.gain.setTargetAtTime(n, at, slow)
      sing(n, at)
      tyres.gain.setTargetAtTime(moving * (film ? n : Math.max(d, n)), at, slow)
    },
  }
}
