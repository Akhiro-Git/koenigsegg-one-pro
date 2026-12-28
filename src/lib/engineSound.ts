import { repeat, sample } from './samples'

/** The engine: whole moments of real recordings, a Lamborghini starting, then an Aston Martin with an Audi R8's exhaust pops, never bent in pitch. Credits are in public/sound/CREDITS.md. */
const CLIPS = ['start', 'rev-1', 'rev-2', 'rev-3', 'launch', 'approach', 'leave'] as const
export type Clip = (typeof CLIPS)[number]
const IDLE = 3.6 // how long one turn of the idle lasts, in seconds
const START = 4.1 // how much of the start-up to play, in seconds: there are voices behind the rest of the recording

/** Where in the story each one is set off as the visitor scrolls forward, and where it has to have faded again. */
export const CUES: { at: number; until: number; clip: Clip }[] = [
  { at: 1.1, until: 3.9, clip: 'start' },
  { at: 4.35, until: 5.1, clip: 'rev-3' },
  { at: 6.16, until: 6.99, clip: 'launch' },
  { at: 7.04, until: 8.06, clip: 'approach' }, // grows as the car comes closer, loudest as it reaches the camera
  { at: 8.2, until: 8.9, clip: 'leave' },
]

export function engineSound(ctx: BaseAudioContext, out: AudioNode) {
  const idle = new GainNode(ctx, { gain: 0 })
  idle.connect(out)
  const sounds = {} as Record<Clip, AudioBuffer>
  let level = 0, playing: { clip: Clip; source: AudioBufferSourceNode; gain: GainNode; ends: number } | undefined, revs = 0

  const ready = Promise.all([
    sample(ctx, 'idle').then((b) => repeat(ctx, b, IDLE, idle)),
    ...CLIPS.map(async (c) => { sounds[c] = await sample(ctx, c) }),
  ])
  ready.catch((e) => console.error(e)) // the rest of the sounds carry on without the engine

  /** The idle makes way for a clip and comes back under its last moments. */
  const settle = (slow = 0.25) => {
    const t = ctx.currentTime
    idle.gain.cancelScheduledValues(t)
    const back = playing ? playing.ends - 0.9 : 0
    if (back > t) idle.gain.setTargetAtTime(0, t, slow)
    idle.gain.setTargetAtTime(level, Math.max(t, back), back > t ? 0.35 : slow)
  }
  const stop = (slow = 0.18) => {
    if (!playing) return
    playing.gain.gain.setTargetAtTime(0, ctx.currentTime, slow)
    playing.source.stop(ctx.currentTime + slow * 6)
    playing = undefined
    settle(slow)
  }
  const play = (clip: Clip) => {
    if (!sounds[clip]) return
    stop(0.05)
    const source = new AudioBufferSourceNode(ctx, { buffer: sounds[clip] }), tail = new GainNode(ctx), gain = new GainNode(ctx, { gain: 1 })
    const now = ctx.currentTime, lasts = clip === 'start' ? START : sounds[clip].duration
    source.connect(tail).connect(gain).connect(out)
    source.start(0, 0, lasts)
    if (clip === 'start') tail.gain.setValueAtTime(1, now + START - 1.1).linearRampToValueAtTime(0, now + START)
    const own = (playing = { clip, source, gain, ends: now + lasts })
    settle(0.12)
    source.onended = () => { if (playing === own) playing = undefined }
  }

  return {
    ready,
    play,
    stop,
    /** How loud the idle is between the clips. */
    idle(v: number) {
      if (Math.abs(v - level) < 0.01) return
      level = v
      settle()
    },
    /** One hard rev, a different one each time. */
    rev() {
      revs = (revs % 3) + 1
      play(`rev-${revs}` as Clip)
    },
  }
}
