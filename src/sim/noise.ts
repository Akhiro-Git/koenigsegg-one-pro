import { repeat, whiteNoise } from '../lib/samples'
import type { Vehicle } from './traffic'

const VOICES = 4
/** The street around the car: the hum of the city, and the tyres and engines of the cars nearby, each on its own side. */
export function streetSound(ctx: BaseAudioContext) {
  const master = new GainNode(ctx, { gain: 0 }), noise = whiteNoise(ctx, 3)
  master.connect(ctx.destination)
  const hum = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 190, Q: 0.4 }), far = new GainNode(ctx, { gain: 0 })
  repeat(ctx, noise, 2.7, hum)
  hum.connect(far).connect(master)
  const voices = Array.from({ length: VOICES }, (_, i) => {
    const tyre = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 700, Q: 0.5 }), roll = new GainNode(ctx, { gain: 0 }), dull = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 320 }), motor = new GainNode(ctx, { gain: 0 }), pan = new StereoPannerNode(ctx), tone = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 50 })
    repeat(ctx, noise, 2.3 + i * 0.17, tyre, i * 0.4)
    tyre.connect(roll).connect(pan)
    tone.connect(dull).connect(motor).connect(pan)
    tone.start()
    pan.connect(master)
    return { tyre, roll, motor, pan, tone, who: -1 }
  })
  const near: { c: Vehicle; d: number }[] = [], honking = new Set<number>()
  return {
    volume(v: number) { master.gain.setTargetAtTime(v * 0.6, ctx.currentTime, 0.12) },
    /** view is the way the listener looks, inside from 0 to 1 how much the car's own cabin keeps out. */
    update(cars: Vehicle[], x: number, z: number, look: number, wet: number, snow: number, inside: number, city: number, honk: (loud: number) => void) {
      const t = ctx.currentTime, muffled = 1 - 0.6 * inside
      far.gain.setTargetAtTime(0.16 * city * muffled * (1 - 0.6 * snow), t, 0.6)
      near.length = 0
      for (const c of cars) {
        if (!c.live) continue
        const d = Math.hypot(c.x - x, c.z - z)
        if (c.honk && d < 70 && !honking.has(c.id)) honk((1 - d / 70) * muffled)
        if (c.honk) honking.add(c.id); else honking.delete(c.id)
        if (d < 55) near.push({ c, d })
      }
      near.sort((a, b) => a.d - b.d)
      const close = near.slice(0, VOICES)
      // a voice stays with its car for as long as the car is near
      for (const v of voices) if (!close.some((n) => n.c.id === v.who)) v.who = -1
      for (const n of close) if (!voices.some((v) => v.who === n.c.id)) { const v = voices.find((o) => o.who < 0); if (v) v.who = n.c.id }
      for (const v of voices) {
        const n = close.find((o) => o.c.id === v.who)
        if (!n) { v.roll.gain.setTargetAtTime(0, t, 0.1); v.motor.gain.setTargetAtTime(0, t, 0.1); continue }
        const { c, d } = n, loud = muffled / (1 + (d / 7) ** 2), pace = Math.abs(c.v), dx = c.x - x, dz = c.z - z
        v.pan.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, (-(dx * Math.cos(look) - dz * Math.sin(look)) / Math.max(4, d)))), t, 0.06)
        v.roll.gain.setTargetAtTime(loud * Math.min(1, pace / 15) * (0.55 + 0.9 * wet) * (1 - 0.6 * snow), t, 0.08)
        v.tyre.frequency.setTargetAtTime(420 + pace * 26 + 1500 * wet, t, 0.1)
        v.motor.gain.setTargetAtTime(loud * (c.size.big ? 0.3 : 0.11), t, 0.08)
        v.tone.frequency.setTargetAtTime((c.size.big ? 26 : 42) + (pace % 9) * 4.2 + pace * 0.9, t, 0.12)
      }
    },
  }
}
