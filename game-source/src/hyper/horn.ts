/** The horn: a few to choose from, all worked out by the browser. It sounds for as long as the key is held. */
export const HORNS = {
  sport: { label: 'Sport', note: 'Two bright tones' },
  grand: { label: 'Grand tourer', note: 'Deep and rich' },
  truck: { label: 'Truck', note: 'Air horns that shake the valley' },
  classic: { label: 'Classic', note: 'The old aoogah' },
  fanfare: { label: 'Fanfare', note: 'A little tune' },
  scooter: { label: 'Scooter', note: 'Small, but it tries' },
} as const
export type Horn = keyof typeof HORNS

type Voice = { hertz: number; wave: OscillatorType; gain: number; tune?: number }
/** The tones of each, the two hollows of its trumpet, and how loud it is. */
const MADE: Record<Exclude<Horn, 'classic' | 'fanfare'>, { voices: Voice[]; bells: [number, number]; loud: number; soft: number }> = {
  sport: { voices: [{ hertz: 415, wave: 'sawtooth', gain: 0.5 }, { hertz: 522, wave: 'sawtooth', gain: 0.5 }, { hertz: 417.5, wave: 'square', gain: 0.16 }, { hertz: 519, wave: 'square', gain: 0.16 }], bells: [1900, 3100], loud: 0.5, soft: 0.012 },
  grand: { voices: [{ hertz: 311, wave: 'sawtooth', gain: 0.5 }, { hertz: 370, wave: 'sawtooth', gain: 0.45 }, { hertz: 466, wave: 'sawtooth', gain: 0.3 }, { hertz: 155.5, wave: 'triangle', gain: 0.4 }], bells: [1150, 2300], loud: 0.52, soft: 0.02 },
  truck: { voices: [{ hertz: 147, wave: 'sawtooth', gain: 0.55 }, { hertz: 185, wave: 'sawtooth', gain: 0.5 }, { hertz: 220, wave: 'sawtooth', gain: 0.45 }, { hertz: 73.5, wave: 'square', gain: 0.35 }], bells: [620, 1500], loud: 0.8, soft: 0.055 },
  scooter: { voices: [{ hertz: 640, wave: 'square', gain: 0.4 }, { hertz: 655, wave: 'square', gain: 0.25 }], bells: [2400, 4200], loud: 0.3, soft: 0.006 },
}
/** Notes of the fanfare: how far from the base tone in half steps, when, and how long. */
const TUNE = [[0, 0, 0.13], [4, 0.16, 0.13], [7, 0.32, 0.13], [12, 0.48, 0.3], [9, 0.84, 0.13], [12, 1.0, 0.62]]

export function makeHorn(ctx: AudioContext) {
  const out = new GainNode(ctx, { gain: 0.55 }), press = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 5, attack: 0.002, release: 0.12 })
  out.connect(press).connect(ctx.destination)
  // the hills answer, faintly
  const late = new DelayNode(ctx, { delayTime: 0.42, maxDelayTime: 1 }), far = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 900 }), back = new GainNode(ctx, { gain: 0.13 }), again = new GainNode(ctx, { gain: 0.32 })
  out.connect(late); late.connect(far).connect(back).connect(press); far.connect(again).connect(late)
  let now: { stop(at: number): void; from: number; least: number } | null = null
  const trumpet = (bells: [number, number], loud: number) => {
    const into = new GainNode(ctx, { gain: 1 }), g = new GainNode(ctx, { gain: 0 }), low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: bells[1] * 1.9, Q: 0.4 })
    for (const [i, f] of bells.entries()) { const b = new BiquadFilterNode(ctx, { type: 'peaking', frequency: f, Q: 1.1, gain: i ? 7 : 10 }); into.connect(b); b.connect(low) }
    low.connect(g).connect(out)
    return { into, g, loud: loud * 0.42 }
  }
  function begin(kind: Horn) {
    now?.stop(ctx.currentTime)
    const t = ctx.currentTime + 0.005, all: OscillatorNode[] = []
    const tone = (v: Voice, into: AudioNode, from = t) => { const o = new OscillatorNode(ctx, { type: v.wave, frequency: v.hertz, detune: v.tune ?? 0 }); o.connect(new GainNode(ctx, { gain: v.gain })).connect(into); o.start(from); all.push(o); return o }
    if (kind === 'classic') {
      // the motor runs up, sings, and runs down again when it is let go
      const h = trumpet([900, 1900], 0.62), o = tone({ hertz: 180, wave: 'sawtooth', gain: 0.6 }, h.into), o2 = tone({ hertz: 182, wave: 'square', gain: 0.25 }, h.into), rattle = new OscillatorNode(ctx, { type: 'triangle', frequency: 31 }), deep = new GainNode(ctx, { gain: 26 })
      rattle.connect(deep); deep.connect(o.detune); deep.connect(o2.detune); rattle.start(t); all.push(rattle)
      for (const q of [o, o2]) { q.frequency.setValueAtTime(170, t); q.frequency.exponentialRampToValueAtTime(470, t + 0.2); q.frequency.setTargetAtTime(430, t + 0.22, 0.4) }
      h.g.gain.setValueAtTime(0, t); h.g.gain.linearRampToValueAtTime(h.loud, t + 0.09)
      now = { from: t, least: 0.42, stop(at) { for (const q of [o, o2]) { q.frequency.cancelScheduledValues(at); q.frequency.setTargetAtTime(150, at, 0.16) } h.g.gain.cancelScheduledValues(at); h.g.gain.setTargetAtTime(0, at + 0.16, 0.09); for (const q of all) q.stop(at + 0.8) } }
      return
    }
    if (kind === 'fanfare') {
      const h = trumpet([1300, 2600], 0.55); h.g.gain.value = h.loud
      for (const [half, at, long] of TUNE) for (const [k, mul] of [[0, 1], [1, 1.2599]]) {
        const e = new GainNode(ctx, { gain: 0 }); e.connect(h.into); e.gain.setValueAtTime(0, t + at); e.gain.linearRampToValueAtTime(k ? 0.6 : 1, t + at + 0.012); e.gain.setValueAtTime(k ? 0.6 : 1, t + at + long - 0.02); e.gain.linearRampToValueAtTime(0, t + at + long)
        const o = tone({ hertz: 349.2 * 2 ** (half / 12) * mul, wave: 'sawtooth', gain: 0.5 }, e, t + at); o.stop(t + at + long + 0.05)
      }
      now = { from: t, least: 1.65, stop(at) { h.g.gain.cancelScheduledValues(at); h.g.gain.setTargetAtTime(0, at, 0.03) } }
      return
    }
    const m = MADE[kind], h = trumpet(m.bells, m.loud)
    for (const v of m.voices) { const o = tone(v, h.into); o.frequency.setValueAtTime(v.hertz * 0.94, t); o.frequency.exponentialRampToValueAtTime(v.hertz, t + 0.035 + m.soft) }
    h.g.gain.setValueAtTime(0, t); h.g.gain.linearRampToValueAtTime(h.loud, t + 0.012 + m.soft)
    now = { from: t, least: 0.16, stop(at) { h.g.gain.cancelScheduledValues(at); h.g.gain.setTargetAtTime(0, at, 0.022 + m.soft * 0.6); for (const o of all) o.stop(at + 0.5) } }
  }
  /** Lets go. A short tap still gives a proper toot. */
  const end = () => { if (!now) return; const n = now; now = null; n.stop(Math.max(ctx.currentTime, n.from + n.least)) }
  return { begin, end, /** Sounds for a moment, to try it out. */ toot(kind: Horn, long = 0.5) { begin(kind); const n = now!; now = null; n.stop(n.from + Math.max(n.least, long)) } }
}
