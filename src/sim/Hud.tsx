import { useImperativeHandle, useRef, type Ref } from 'react'
import { LIMIT, type CarState } from './chassis'
import { MiniMap, type MapHandle } from './Map'

export type HudHandle = { show: (c: CarState) => void; screen: () => DOMRect | undefined }
const RPM = 60 / (2 * Math.PI), put = (e: HTMLElement | null, s: string) => { if (e && e.textContent !== s) e.textContent = s }
const PLACES = ['Front left', 'Front right', 'Rear left', 'Rear right']

/** Speed, gear and revs, and the numbers around the see-through car. The picture of the car itself is drawn on the canvas below. */
export function Hud({ ref, live, touch }: { ref: Ref<HudHandle>; live: boolean; touch: boolean }) {
  const gear = useRef<HTMLSpanElement>(null), speed = useRef<HTMLSpanElement>(null), revs = useRef<HTMLDivElement>(null), help = useRef<HTMLSpanElement>(null), pane = useRef<HTMLDivElement>(null), g = useRef<HTMLSpanElement>(null), down = useRef<HTMLSpanElement>(null), boost = useRef<HTMLSpanElement>(null), map = useRef<MapHandle>(null)
  const loads = useRef<(HTMLElement | null)[]>([]), heats = useRef<(HTMLElement | null)[]>([]), discs = useRef<(HTMLElement | null)[]>([]), wears = useRef<(HTMLElement | null)[]>([]), tick = useRef(0)
  useImperativeHandle(ref, () => ({
    screen: () => pane.current?.getBoundingClientRect(),
    show(c) {
      const rpm = c.revs * RPM, k = Math.min(1, rpm / LIMIT)
      put(speed.current, String(Math.round(Math.abs(c.speed) * 3.6)))
      put(gear.current, c.gear < 0 ? 'R' : String(c.gear))
      if (revs.current) { revs.current.style.transform = `scaleX(${k.toFixed(3)})`; revs.current.style.background = k > 0.94 ? '#ff4a30' : '#fff' }
      put(help.current, c.working.abs ? 'Anti-lock' : c.working.esc ? 'Stability' : c.working.tc ? 'Grip control' : '')
      map.current?.show(c)
      if (tick.current++ % 6) return
      c.wheels.forEach((w, i) => {
        put(loads.current[i], `${Math.round(w.load / 9.81)} kg`)
        put(heats.current[i], `${Math.round(w.heat)}°`)
        put(discs.current[i], `${Math.round(w.disc)}°`)
        put(wears.current[i], `${Math.round((1 - w.wear) * 100)}%`)
      })
      put(g.current, `${(Math.hypot(c.side, c.push) / 9.81).toFixed(2)} g`)
      put(down.current, `${Math.round((c.downF + c.downR) / 9.81)} kg`)
      put(boost.current, `${(c.boost * 1.6).toFixed(1)} bar`)
    },
  }), [])
  return (
    <>
      <MiniMap ref={map} touch={touch} />
      <div className={`absolute text-right text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.5)] ${touch ? 'top-18 right-5' : 'right-8 bottom-7'}`}>
        <span ref={help} className="block min-h-6 text-[15px] font-semibold" />
        <p className="flex items-baseline justify-end gap-4"><span ref={gear} className="title text-5xl tabular-nums" aria-label="Gear" /><span ref={speed} className="title min-w-[1.7em] text-7xl tabular-nums">0</span><span className="text-lg">km/h</span></p>
        <div className="mt-3 h-1.5 w-72 max-w-[60vw] overflow-hidden rounded-full bg-black/35"><div ref={revs} className="h-full origin-left bg-white" /></div>
      </div>
      {live && (
        <section aria-label="Live car screen" className="absolute bottom-62 left-8 w-[25rem] text-[13px] text-white">
          <div ref={pane} className="relative h-60 w-full">
            {PLACES.map((p, i) => <span key={p} ref={(e) => { loads.current[i] = e }} title={p} className={`absolute font-semibold tabular-nums ${['bottom-3 left-28', 'top-20 left-3', 'top-24 right-3', 'top-3 right-28'][i]}`} />)}
          </div>
          <table className="relative -mt-px w-full bg-[#0c0e12] text-left tabular-nums [&_:is(td,th)]:px-3 [&_:is(td,th)]:py-1 [&_th]:font-normal [&_th]:text-white/65">
            <thead><tr><th />{['FL', 'FR', 'RL', 'RR'].map((n, i) => <th key={n} scope="col" title={PLACES[i]}>{n}</th>)}</tr></thead>
            <tbody>
              {([['Tyres', heats], ['Tread', wears], ['Brakes', discs]] as const).map(([name, r]) => <tr key={name}><th scope="row">{name}</th>{PLACES.map((p, i) => <td key={p} ref={(e) => { r.current[i] = e }} />)}</tr>)}
            </tbody>
          </table>
          <p className="flex justify-between bg-[#0c0e12] px-3 pt-1 pb-3 tabular-nums"><span ref={g} /><span>Downforce <span ref={down} /></span><span>Turbos <span ref={boost} /></span></p>
        </section>
      )}
    </>
  )
}
