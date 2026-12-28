/** The panel that opens when the car stands in the workshop. Every choice is on the car at once. */
import { type ReactNode } from 'react'
import { TYRES, type Tyre } from '../sim/chassis'
import { HORNS, type Horn } from './horn'
import { BODY, FINISH, METAL, STRIPES, TRIM, type Look, type Tone } from './look'
import { PHONE } from './level'
import { RIMS } from './rims'

function Part({ title, now, children }: { title: string; now?: string; children: ReactNode }) {
  return <section className="mt-5 first:mt-0"><h3 className="flex items-baseline justify-between gap-3 text-[15px]"><span className="font-semibold">{title}</span>{now && <span className="text-muted">{now}</span>}</h3><div className="mt-2 flex flex-wrap gap-2">{children}</div></section>
}
const Dots = ({ all, now, set }: { all: Record<string, Tone>; now: string; set: (k: string) => void }) => <>{Object.entries(all).map(([k, t]) => <button key={k} type="button" aria-label={t.label} title={t.label} aria-pressed={k === now} onClick={() => set(k)} className="grid size-11 cursor-pointer place-items-center rounded-full outline-2 outline-offset-0 outline-transparent transition-[outline-color] duration-150 hover:outline-ink/30 aria-pressed:outline-ink"><span className="size-8 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.18),inset_0_6px_8px_rgb(255_255_255/0.22)]" style={{ background: t.color }} /></button>)}</>
const Words = <K extends string>({ all, now, set }: { all: Record<K, { label: string }>; now: K; set: (k: K) => void }) => <>{(Object.keys(all) as K[]).map((k) => <button key={k} type="button" aria-pressed={k === now} onClick={() => set(k)} className="min-h-11 cursor-pointer rounded-md px-3.5 text-[15px] font-medium shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.22)] transition-colors duration-150 hover:shadow-[inset_0_0_0_1.5px_rgb(17_18_20/0.7)] aria-pressed:bg-ink aria-pressed:text-white">{all[k].label}</button>)}</>

const RUBBER = Object.fromEntries((Object.keys(TYRES) as Tyre[]).filter((k) => k !== 'chain').map((k) => [k, TYRES[k]])) as Record<Tyre, (typeof TYRES)[Tyre]>
export function Garage({ look, set, tyre, fit, toot, leave }: { look: Look; set: (l: Partial<Look>) => void; tyre: Tyre; fit: (t: Tyre) => void; toot: (h: Horn) => void; leave: () => void }) {
  return <aside aria-label="Workshop" className={`absolute z-20 flex flex-col rounded-lg bg-white ${PHONE ? 'inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-h-[52dvh] max-w-[28rem] landscape:right-3 landscape:left-auto landscape:mx-0 landscape:max-h-[calc(100dvh-1.5rem)] landscape:w-[20rem]' : 'top-20 right-8 bottom-8 w-[23rem]'}`}>
    <header className={PHONE ? 'px-5 pt-4 pb-2' : 'px-7 pt-6 pb-3'}><h2 className={`title ${PHONE ? 'text-2xl' : 'text-4xl'}`}>Workshop</h2></header>
    <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${PHONE ? 'px-5 pb-4' : 'px-7 pb-6'}`}>
      <Part title="Paint" now={BODY[look.paint].label}><Dots all={BODY} now={look.paint} set={(paint) => set({ paint })} /></Part>
      <Part title="Finish"><Words all={FINISH} now={look.finish} set={(finish) => set({ finish })} /></Part>
      <Part title="Stripes and details" now={TRIM[look.accent].label}><Dots all={TRIM} now={look.accent} set={(accent) => set({ accent })} /></Part>
      <Part title="Wheels"><Words all={RIMS} now={look.rim} set={(rim) => set({ rim })} /></Part>
      <Part title="Wheel colour" now={METAL[look.wheel].label}><Dots all={METAL} now={look.wheel} set={(wheel) => set({ wheel })} /></Part>
      <Part title="Tyres"><Words all={RUBBER} now={tyre} set={fit} /><p className="w-full text-[15px] text-muted">{TYRES[tyre].note}. Snow chains go on by themselves.</p></Part>
      <Part title="Line on the tyres" now={STRIPES[look.stripe].label}><Dots all={STRIPES} now={look.stripe} set={(stripe) => set({ stripe })} /></Part>
      <Part title="Horn"><Words all={HORNS} now={look.horn} set={(horn) => { set({ horn }); toot(horn) }} /><p className="w-full text-[15px] text-muted">{HORNS[look.horn].note}. {PHONE ? 'Hold Horn to use it.' : 'Hold H to use it.'}</p></Part>
    </div>
    <footer className={`border-t border-ink/12 ${PHONE ? 'p-3' : 'px-7 py-5'}`}><button type="button" onClick={leave} className="btn w-full">Drive on</button></footer>
  </aside>
}
