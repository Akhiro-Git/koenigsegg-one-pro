import { useRef, useState, type PointerEvent } from 'react'
import { CAR_FULL } from '../brand'
import { ACCENTS, PAINTS, WHEELS, type Spec } from '../car/options'
import { sound } from '../lib/sound'
import { VIEWS, type View } from '../scene/views'
import { story } from '../story/timeline'

const GROUPS = [
  { key: 'paint', title: 'Paint', set: PAINTS },
  { key: 'accent', title: 'Accents', set: ACCENTS },
  { key: 'wheel', title: 'Wheels', set: WHEELS },
] as const
export const describe = (s: Spec) => `${PAINTS[s.paint].label}, ${ACCENTS[s.accent].label} accents, ${WHEELS[s.wheel].label} wheels`

export function Configure({ spec, setSpec, soundOn, onRequest }: { spec: Spec; setSpec: (s: Spec) => void; soundOn: boolean; onRequest: () => void }) {
  const [view, setView] = useState<View | null>('side')
  const last = useRef<{ x: number; y: number } | null>(null)
  const look = (v: View) => {
    setView(v)
    // go the short way round
    const turn = Math.round((story.orbit.az - VIEWS[v].az) / 360) * 360
    Object.assign(story.orbit, { az: VIEWS[v].az + turn, el: VIEWS[v].el })
    story.wake()
  }
  const zoom = (d: number) => {
    story.orbit.zoom = Math.min(0.45, Math.max(-0.25, story.orbit.zoom + d))
    story.wake()
  }
  const move = (e: PointerEvent) => {
    if (!last.current) return
    story.orbit.az -= (e.clientX - last.current.x) * 0.32
    story.orbit.el = Math.min(78, Math.max(-6, story.orbit.el + (e.clientY - last.current.y) * 0.18))
    last.current = { x: e.clientX, y: e.clientY }
    setView(null)
    story.wake()
  }
  return (
    <section id="configure" data-scene className="relative h-[230svh]">
      <div className="sticky top-0 flex h-svh flex-col">
        <div className="relative min-h-0 flex-1">
          <div
            role="img" aria-label={`The ${CAR_FULL} in ${describe(spec)}. Drag to turn it.`} className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
            onPointerDown={(e) => { last.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
            onPointerMove={move} onPointerUp={() => (last.current = null)} onPointerCancel={() => (last.current = null)}
          />
          <div className="wrap pointer-events-none relative pt-[12svh]">
            <h2 className="title text-[clamp(2.3rem,4.2vw,4.4rem)]">Choose your colour</h2>
            <div className="pointer-events-auto -ml-3 mt-3 flex flex-wrap items-center">
              {(Object.keys(VIEWS) as View[]).map((k) => (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => look(k)} className="tab whitespace-nowrap">{VIEWS[k].label}</button>
              ))}
              {([['Zoom in', '+', 0.15], ['Zoom out', '−', -0.15]] as const).map(([l, t, d]) => (
                <button key={l} type="button" aria-label={l} onClick={() => zoom(d)} className="tab text-xl">{t}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="wrap flex flex-wrap items-end gap-x-12 gap-y-3 pb-[4svh]">
          {GROUPS.map((g) => (
            <fieldset key={g.key} className="flex w-full items-center justify-between gap-4 sm:block sm:w-auto">
              <legend className="float-left text-[15px] sm:float-none sm:mb-2">
                <span className="text-muted">{g.title}</span>{' '}
                <span className="block font-semibold sm:inline">{(g.set as Record<string, { label: string }>)[spec[g.key]].label}</span>
              </legend>
              <div className="-mx-1 flex">
                {Object.entries(g.set).map(([id, o]) => (
                  <label key={id} className="swatch" title={o.label}>
                    <input type="radio" name={g.key} value={id} checked={spec[g.key] === id} onChange={() => setSpec({ ...spec, [g.key]: id })} aria-label={`${g.title}: ${o.label}`} />
                    <span style={{ background: o.color }} />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="ml-auto flex items-center gap-5 max-sm:w-full">
            {soundOn && <button type="button" onClick={() => sound.pulse()} className="tab max-lg:hidden">Launch pulse</button>}
            <button type="button" className="btn max-sm:w-full" onClick={onRequest}>Request this car</button>
          </div>
        </div>
      </div>
    </section>
  )
}
