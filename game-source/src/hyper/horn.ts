/** The horn: four real ones, each recorded from the thing it is named after. It sounds for as long as the key is held. */

/** `loop`: the steady part of the recording, in seconds, which goes round while the horn is held. */
export const HORNS = {
  car: { label: 'Car', note: 'The two-tone horn of an everyday car', loop: [0.217, 1.58703], loud: 0.8 },
  sport: { label: 'Sports car', note: 'Recorded from a Mercedes-AMG S63 Coupé', loop: [0.241, 1.52297], loud: 0.85 },
  truck: { label: 'Truck', note: 'A lorry’s air horn, recorded from close by', loop: [0.253, 1.61344], loud: 1.15 },
  scooter: { label: 'Scooter', note: 'Recorded from a Simson moped', loop: [0.211, 1.16103], loud: 0.6 },
} as const
export type Horn = keyof typeof HORNS

export function makeHorn(ctx: AudioContext) {
  const out = new GainNode(ctx, { gain: 1 }), press = new DynamicsCompressorNode(ctx, { threshold: -9, ratio: 4, attack: 0.003, release: 0.15 }), files = new Map<Horn, Promise<AudioBuffer>>(), ready = new Map<Horn, AudioBuffer>()
  out.connect(press).connect(ctx.destination)
  /** Fetches a recording ahead of time, so that it answers at once. */
  const load = (kind: Horn) => {
    let f = files.get(kind)
    if (!f) { f = fetch(`./hyper/horns/${kind}.wav`).then((r) => { if (!r.ok) throw new Error(`horn ${r.status}`); return r.arrayBuffer() }).then((b) => ctx.decodeAudioData(b)); f.then((b) => ready.set(kind, b), () => files.delete(kind)); files.set(kind, f) }
    return f
  }
  let now: { stop(at: number): void; from: number } | null = null
  function begin(kind: Horn) {
    now?.stop(ctx.currentTime); now = null
    const b = ready.get(kind)
    if (!b) { void load(kind).catch(() => {}); return false }
    const { loop: [from, to], loud } = HORNS[kind], t = ctx.currentTime + 0.003, s = new AudioBufferSourceNode(ctx, { buffer: b, loop: true, loopStart: from, loopEnd: to }), g = new GainNode(ctx, { gain: loud })
    s.connect(g).connect(out); s.start(t)
    now = { from: t, stop(at) { g.gain.setValueAtTime(loud, at); g.gain.setTargetAtTime(0, at, 0.018); s.stop(at + 0.25) } }
    return true
  }
  /** Lets go. A short tap still gives a proper toot. */
  const end = () => { if (!now) return; const n = now; now = null; n.stop(Math.max(ctx.currentTime, n.from + 0.14)) }
  return { load, begin, end, /** Sounds for a moment, to try it out. */ toot(kind: Horn, long = 0.7) { void load(kind).then(() => { if (!begin(kind)) return; const n = now!; now = null; n.stop(n.from + long) }, () => {}) } }
}
