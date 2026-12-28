import { useState } from 'react'
import { goTo, MOTION_OK } from '../lib/motion'
import { sound } from '../lib/sound'
import { toggleTour, useTour } from '../story/autoplay'
import { Signature } from './Signature'

const LINKS = [['Design', 'philosophy'], ['Performance', 'engineering'], ['Configure', 'configure'], ['Request yours', 'commission']] as const

const moves = matchMedia(MOTION_OK).matches

export function Header({ on, setOn, ready }: { on: boolean; setOn: (v: boolean) => void; ready: boolean }) {
  const [open, setOpen] = useState(false)
  const touring = useTour()
  const links = LINKS.map(([label, id]) => (
    <a key={id} href={`#${id}`} className="link flex min-h-11 items-center" onClick={(e) => { e.preventDefault(); setOpen(false); goTo(id) }}>{label}</a>
  ))
  return (
    <header className="site-header on-stage fixed inset-x-0 top-0 z-40 text-[15px] font-medium">
      <div className="wrap grid h-20 grid-cols-[1fr_auto] items-center md:grid-cols-[1fr_auto_1fr]">
        <a href="#silence" onClick={(e) => { e.preventDefault(); goTo('silence') }} className="justify-self-start"><Signature cut="bold" className="h-12 w-auto" /></a>
        <nav aria-label="Sections" className="hidden gap-9 md:flex">{links}</nav>
        <div className="flex items-center justify-end gap-5">
          {moves && (
            <button type="button" disabled={!ready} aria-label={touring ? 'Pause the story' : 'Play the whole story by itself'} onClick={() => { setOpen(false); toggleTour() }} className="flex min-h-11 cursor-pointer items-center gap-2.5 disabled:opacity-40">
              <svg aria-hidden viewBox="0 0 12 12" className="size-3 fill-current">{touring ? <path d="M1 0h3.5v12H1zM7.5 0H11v12H7.5z" /> : <path d="M1.5 0 12 6 1.5 12z" />}</svg>
              <span className="max-sm:hidden">{touring ? 'Pause' : 'Auto play'}</span>
            </button>
          )}
          <button type="button" aria-pressed={on} data-sound onClick={() => { const next = !on || !sound.playing; sound.toggle(next); setOn(next) }} className="flex min-h-11 cursor-pointer items-center gap-3">
            <span aria-hidden className={`bars ${on ? 'on' : ''}`}><i /><i /><i /></span>
            Sound {on ? 'on' : 'off'}
          </button>
          <button type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)} className="min-h-11 cursor-pointer md:hidden">
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>
      <nav id="menu" aria-label="Sections" hidden={!open} className="wrap bg-paper pb-4 text-ink md:hidden">{links}</nav>
    </header>
  )
}
