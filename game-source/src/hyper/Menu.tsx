/** What a phone shows instead of the keyboard's list: a small menu at the top, and speed and map out of the way of the thumbs. */
import { useEffect, useRef, useState, type ReactNode } from 'react'

export type Choice = { what: string; now?: string; do: () => void; shut?: boolean }
export function Menu({ choices }: { choices: Choice[] }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', away, true)
    return () => removeEventListener('pointerdown', away, true)
  }, [open])
  return <div ref={box} className="relative">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 rounded-full bg-ink/45 px-5 font-medium text-white">{open ? 'Close' : 'Menu'}</button>
    {open && <div className="absolute top-13 right-0 z-10 max-h-[calc(100dvh-5.5rem)] w-64 overflow-y-auto overscroll-contain rounded-2xl bg-ink/90 p-2 text-[15px] text-white [text-shadow:none]">
      {choices.map((c) => <button key={c.what} type="button" onClick={() => { c.do(); if (c.shut) setOpen(false) }} className="flex min-h-11 w-full items-center justify-between gap-4 rounded-xl px-3 text-left active:bg-white/15"><span>{c.what}</span>{c.now && <span className="text-white/70">{c.now}</span>}</button>)}
    </div>}
  </div>
}

const TILT = [['Steer', 'Tilt the phone'], ['Drive', 'Hold the right side'], ['Brake and reverse', 'Hold the left side'], ['Handbrake', 'Hold left, slide down'], ['Look around', 'Drag the upper part'], ['In the air', 'Nose up, Nose down'], ['Doors and engine', 'Stop, then tap Open']]
const HANDS = [['Steer', 'Slide your left thumb'], ['Drive', 'Hold Gas'], ['Brake and reverse', 'Hold Brake'], ['Look around', 'Drag the picture'], ['Zoom', 'Two fingers'], ['In the air', 'Nose up, Nose down'], ['Doors and engine', 'Stop, then tap Open']]
export const Touch = ({ tilt, children }: { tilt: boolean; children?: ReactNode }) => <>
  <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[15px]">{(tilt ? TILT : HANDS).map(([what, how]) => <div key={what} className="contents"><dt className="text-muted">{what}</dt><dd className="font-medium">{how}</dd></div>)}</dl>
  {children}
</>
