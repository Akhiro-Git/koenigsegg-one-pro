import { view } from '../drive/view'
import type { Input } from './chassis'

/** Gamepads, steering wheels and thumbs on glass. */
type Source = { kind: 'axis' | 'button'; i: number; rest: number; full: number }
export type WheelMap = { steer: Source; gas: Source; brake: Source; up?: number; down?: number }
export type Press = 'seat' | 'garage' | 'back' | 'weather' | 'hour' | 'radio' | 'horn'

const KEY = 'sim-wheel', clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), dead = (v: number, d = 0.09) => (Math.abs(v) < d ? 0 : (Math.sign(v) * (Math.abs(v) - d)) / (1 - d))
const BUTTONS: [number, Press][] = [[3, 'seat'], [9, 'garage'], [8, 'back'], [12, 'weather'], [13, 'hour'], [15, 'radio'], [10, 'horn'], [1, 'horn']]
/** Thumbs on the screen of a phone. */
export const thumb = { steer: 0, gas: 0, brake: 0, hand: false }

const good = (s: Source | undefined) => !!s && (s.kind === 'axis' || s.kind === 'button') && [s.i, s.rest, s.full].every(Number.isFinite) && s.full !== s.rest
export function wheelMaps(): Record<string, WheelMap> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, WheelMap>
    return Object.fromEntries(Object.entries(all).filter(([, m]) => good(m?.steer) && good(m?.gas) && good(m?.brake)))
  } catch { return {} }
}
export function keepWheel(id: string, map: WheelMap | null) {
  const all = wheelMaps()
  if (map) all[id] = map
  else delete all[id]
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* private window */ }
  dispatchEvent(new Event('sim-wheel'))
}
export const pads = () => [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p?.connected)
export const raw = (p: Gamepad, kind: Source['kind'], i: number) => (kind === 'axis' ? p.axes[i] : p.buttons[i]?.value) ?? 0

/** Reads whatever is plugged in. Pressed buttons are reported once, through `on`. */
export function watchPads(on: (what: Press) => void) {
  let maps = wheelMaps(), shaken = 0
  const held = new Set<string>(), touched = new Set<string>(), fresh = () => { maps = wheelMaps() }
  addEventListener('sim-wheel', fresh)
  const once = (key: string, down: boolean) => { const was = held.has(key); if (down) held.add(key); else held.delete(key); return down && !was }
  return {
    read(dt: number): Input | null {
      const { steer, gas, brake, hand } = thumb
      if (steer || gas || brake || hand) return { steer, gas, brake, hand }
      for (const p of pads()) {
        const map = maps[p.id], shift = (up: number | undefined, down: number | undefined) => ({ up: up !== undefined && once(`${p.index}u`, !!p.buttons[up]?.pressed), down: down !== undefined && once(`${p.index}d`, !!p.buttons[down]?.pressed) })
        if (map) {
          // a pedal that has not been touched yet reports nothing, which would look like half gas
          const part = (s: Source, low = 0) => { const v = raw(p, s.kind, s.i), key = `${p.index}${s.kind}${s.i}`; if (v !== 0) touched.add(key); return touched.has(key) ? clamp((v - s.rest) / (s.full - s.rest), low) : 0 }
          return { steer: part(map.steer, -1), gas: dead(part(map.gas), 0.03), brake: dead(part(map.brake), 0.03), hand: false, exact: true, ...shift(map.up, map.down) }
        }
        if (p.mapping !== 'standard') continue
        for (const [i, what] of BUTTONS) if (once(`${p.index}b${i}`, !!p.buttons[i]?.pressed)) on(what)
        const lx = dead(p.axes[0] ?? 0), rx = dead(p.axes[2] ?? 0, 0.16), ry = dead(p.axes[3] ?? 0, 0.16)
        if (rx || ry) { view.az -= rx * 2.8 * dt; view.el = clamp(view.el + ry * 1.5 * dt, -0.16, 1.35); view.idle = 0 }
        const out = { steer: -Math.sign(lx) * Math.abs(lx) ** 1.6, gas: dead(p.buttons[7]?.value ?? 0, 0.04), brake: dead(p.buttons[6]?.value ?? 0, 0.04), hand: !!p.buttons[0]?.pressed, ...shift(5, 4) }
        if (out.steer || out.gas || out.brake || out.hand || out.up || out.down) return out
      }
      return null
    },
    /** strong for knocks and kerbs, weak for tyres that slide. */
    shake(strong: number, weak: number) {
      const t = performance.now()
      if (t - shaken < 70 || strong + weak < 0.04) return
      shaken = t
      for (const p of pads()) if (p.mapping === 'standard') p.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) })?.catch(() => {})
    },
    stop() { removeEventListener('sim-wheel', fresh) },
  }
}

export const STEPS = [
  { key: 'steer', say: 'Turn the wheel all the way to the left, then back to the middle.' },
  { key: 'gas', say: 'Press the gas pedal all the way down, then let go.' },
  { key: 'brake', say: 'Press the brake pedal all the way down, then let go.' },
  { key: 'up', say: 'Press the paddle or button for a higher gear.' },
  { key: 'down', say: 'Press the paddle or button for a lower gear.' },
] as const
/** Finds out which axis or button moved: the one that went a long way and came back. */
export function learn(p: Gamepad, key: (typeof STEPS)[number]['key'], used: Source[], done: (s: Source) => void) {
  const all = [...p.axes.map((_, i) => ({ kind: 'axis' as const, i })), ...p.buttons.map((_, i) => ({ kind: 'button' as const, i }))].filter((s) => !used.some((u) => u.kind === s.kind && u.i === s.i))
  const first = new Map(all.map((s) => [s, raw(p, s.kind, s.i)])), way = new Map(all.map((s) => { const v = first.get(s)!; return [s, { last: v, low: v, high: v, far: 0, calm: 0, stale: v === 0 }] }))
  let frame = 0
  const look = () => {
    const now = pads().find((q) => q.index === p.index)
    for (const s of now ? all : []) {
      const v = raw(now!, s.kind, s.i), w = way.get(s)!
      if (key === 'up' || key === 'down') { if (s.kind === 'button' && v > 0.5 && first.get(s)! < 0.5) return done({ ...s, rest: 0, full: 1 }); continue }
      if (key === 'steer' && s.kind === 'button') continue
      // browsers report 0 for everything that has not moved yet, so the first real value is where it starts
      if (w.stale && v !== 0) Object.assign(w, { last: v, low: v, high: v, stale: false })
      w.far += Math.abs(v - w.last)
      w.calm = Math.abs(v - w.last) < 0.01 ? w.calm + 1 : 0
      w.last = v; w.low = Math.min(w.low, v); w.high = Math.max(w.high, v)
      const range = w.high - w.low
      if (range > 0.45 && w.far > range * 1.5 && w.calm > 14) return done({ ...s, rest: key === 'steer' ? 0 : v, full: v - w.low > w.high - v ? w.low : w.high })
    }
    frame = requestAnimationFrame(look)
  }
  frame = requestAnimationFrame(look)
  return () => cancelAnimationFrame(frame)
}
