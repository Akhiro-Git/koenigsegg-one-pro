import { useEffect, useRef } from 'react'
import { WheelSetup } from './WheelSetup'
import { HELPS, SETUP, TYRES, type Help, type Setup, type Tyre } from './chassis'

const KEY = 'sim-setup'
export function savedSetup(): Setup {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'), out = { ...SETUP }
    for (const k of Object.keys(SETUP) as (keyof Setup)[]) if (typeof s[k] === typeof SETUP[k]) Object.assign(out, { [k]: s[k] })
    if (!Object.hasOwn(TYRES, out.tyre)) out.tyre = SETUP.tyre
    if (!HELPS[out.help]) out.help = SETUP.help
    return out
  } catch { return { ...SETUP } }
}
export const keepSetup = (s: Setup) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private window */ } }

type Num = { [K in keyof Setup]: Setup[K] extends number ? K : never }[keyof Setup]
const pct = (v: number) => `${Math.round(v * 100)}%`, mm = (base: number) => (v: number) => `${base + v} mm`
const DIALS: { k: Exclude<Num, 'help'>; name: string; low: string; high: string; min: number; max: number; step: number; show: (v: number) => string }[] = [
  { k: 'rideF', name: 'Front ride height', low: 'Lower, more grip at speed', high: 'Higher, clears kerbs', min: -10, max: 40, step: 2, show: mm(70) },
  { k: 'rideR', name: 'Rear ride height', low: 'Lower', high: 'Higher', min: -8, max: 30, step: 2, show: mm(82) },
  { k: 'spring', name: 'Springs', low: 'Softer, calmer on bumps', high: 'Stiffer, quicker to react', min: 0.6, max: 1.8, step: 0.05, show: pct },
  { k: 'damper', name: 'Dampers', low: 'Looser', high: 'Tighter', min: 0.5, max: 1.8, step: 0.05, show: pct },
  { k: 'bars', name: 'Anti-roll bars', low: 'Leans more', high: 'Stays flat', min: 0, max: 2, step: 0.05, show: pct },
  { k: 'barSplit', name: 'Balance in corners', low: 'Tail moves first', high: 'Nose runs wide first', min: 0.2, max: 0.75, step: 0.01, show: (v) => `${Math.round(v * 100)}% front` },
  { k: 'gearing', name: 'Gears', low: 'Longer, higher top speed', high: 'Shorter, pulls harder', min: 0.85, max: 1.4, step: 0.05, show: pct },
  { k: 'wing', name: 'Rear wing', low: 'Flat, less drag', high: 'Steep, more downforce', min: 0, max: 1, step: 0.05, show: pct },
  { k: 'bias', name: 'Brake balance', low: 'More rear', high: 'More front', min: 0.5, max: 0.75, step: 0.01, show: (v) => `${Math.round(v * 100)}% front` },
]

export function Garage({ setup, set, onClose }: { setup: Setup; set: (s: Setup) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.show(); box.current?.querySelector<HTMLElement>('h2')?.focus() }, [])
  const pick = <T extends string | number>(name: string, now: T, all: { v: T; label: string; note: string }[], on: (v: T) => void) => (
    <fieldset>
      <legend className="font-semibold">{name}</legend>
      <div className={`mt-2 grid gap-2 ${all.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {all.map((o) => (
          <label key={o.v} className={`cursor-pointer rounded border p-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${now === o.v ? 'border-ink bg-ink text-white' : 'border-ink/25 hover:border-ink'}`}>
            <input type="radio" className="sr-only" name={name} checked={now === o.v} onChange={() => on(o.v)} />
            <span className="block font-semibold">{o.label}</span><span className={`block text-[13px] ${now === o.v ? 'text-white/80' : 'text-muted'}`}>{o.note}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
  return (
    <dialog ref={box} aria-labelledby="garage" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose() }} className="absolute top-20 right-auto bottom-auto left-5 m-0 max-h-[calc(100%-7rem)] w-[36rem] max-w-[calc(100%-2.5rem)] overflow-y-auto overscroll-contain rounded-lg bg-white p-6 text-[15px] text-ink select-text md:left-8 md:p-8">
      <div className="flex items-baseline justify-between"><h2 id="garage" tabIndex={-1} className="title text-3xl outline-none!">Garage</h2><button type="button" onClick={onClose} className="min-h-11 cursor-pointer font-medium underline-offset-4 hover:underline">Close</button></div>
      <div className="mt-4 grid gap-6">
        {pick<Help>('Driving help', setup.help, ([2, 1, 0] as Help[]).map((v) => ({ v, ...HELPS[v] })), (help) => set({ ...setup, help }))}
        {pick<Tyre>('Tyres', setup.tyre, (Object.keys(TYRES) as Tyre[]).map((v) => ({ v, label: TYRES[v].label, note: TYRES[v].note })), (tyre) => set({ ...setup, tyre }))}
        {pick('Gearbox', setup.auto ? 'a' : 'm', [{ v: 'a', label: 'Automatic', note: 'The car picks the gear' }, { v: 'm', label: 'Paddles', note: 'E for up, Q for down' }], (v) => set({ ...setup, auto: v === 'a' }))}
        <WheelSetup />
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {DIALS.map((d) => (
            <label key={d.k} className="block">
              <span className="flex justify-between"><span className="font-semibold">{d.name}</span><span className="tabular-nums">{d.show(setup[d.k])}</span></span>
              <input type="range" min={d.min} max={d.max} step={d.step} value={setup[d.k]} onChange={(e) => set({ ...setup, [d.k]: +e.target.value })} className="mt-2 w-full cursor-pointer accent-ink" />
              <span className="flex justify-between gap-4 text-[13px] text-muted"><span>{d.low}</span><span className="text-right">{d.high}</span></span>
            </label>
          ))}
        </div>
        <button type="button" onClick={() => set({ ...SETUP })} className="min-h-11 cursor-pointer justify-self-start font-medium underline underline-offset-4">Back to the normal setup</button>
      </div>
    </dialog>
  )
}
