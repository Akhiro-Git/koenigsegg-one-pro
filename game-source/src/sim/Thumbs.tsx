import { useEffect, useRef, type PointerEvent } from 'react'
import { thumb } from './pad'

const REACH = 52 // how far the thumb slides for full steering
/** For phones: the left thumb slides to steer, the right one has the pedals. */
export function Thumbs() {
  const knob = useRef<HTMLSpanElement>(null), from = useRef(0)
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault(), rest = () => Object.assign(thumb, { steer: 0, gas: 0, brake: 0, hand: false })
    addEventListener('contextmenu', stop) // a long press must not open the phone's own menu
    addEventListener('blur', rest)
    return () => { removeEventListener('contextmenu', stop); removeEventListener('blur', rest); rest() }
  }, [])
  const turn = (v: number) => { thumb.steer = -Math.sign(v) * Math.abs(v) ** 1.35; if (knob.current) knob.current.style.transform = `translateX(${v * REACH}px)` }
  const press = (what: 'gas' | 'brake' | 'hand', on: boolean) => (e: PointerEvent<HTMLButtonElement>) => {
    if (on) e.currentTarget.setPointerCapture(e.pointerId)
    if (what === 'hand') thumb.hand = on
    else thumb[what] = on ? 1 : 0
  }
  const pad = (what: 'gas' | 'brake' | 'hand', label: string, look: string) => <button type="button" onPointerDown={press(what, true)} onPointerUp={press(what, false)} onPointerCancel={press(what, false)} onLostPointerCapture={press(what, false)} className={`touch-none rounded-2xl bg-ink/45 font-semibold text-white active:bg-ink/75 ${look}`}>{label}</button>
  return (
    <div className="pointer-events-none absolute inset-x-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex items-end justify-between *:pointer-events-auto">
      <div
        role="slider" aria-label="Steer" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={0}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) turn(Math.max(-1, Math.min(1, (e.clientX - from.current) / REACH))) }}
        onPointerUp={() => turn(0)} onPointerCancel={() => turn(0)} onLostPointerCapture={() => turn(0)}
        className="relative grid h-24 w-36 sm:w-44 touch-none place-items-center rounded-2xl bg-ink/45 text-white"
      >
        <span aria-hidden="true" className="absolute inset-x-4 flex justify-between text-3xl text-white/70"><span>‹</span><span>›</span></span>
        <span ref={knob} className="size-14 rounded-full bg-white/85" />
      </div>
      <div className="flex items-end gap-3 text-[15px]">
        <div className="grid gap-3">{pad('hand', 'Handbrake', 'h-10 w-22 text-[13px]')}{pad('brake', 'Brake', 'h-18 w-22')}</div>
        {pad('gas', 'Gas', 'h-32 w-18')}
      </div>
    </div>
  )
}
