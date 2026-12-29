/** On a phone: the phone itself is the steering wheel, and the two halves of the screen are the pedals. */
import { useEffect, useRef, type PointerEvent } from 'react'
import { thumb } from '../sim/pad'

const KEY = 'phone-steering', FULL = 26, DEAD = 1.5 // degrees
export const savedTilt = () => { try { return localStorage.getItem(KEY) !== 'buttons' } catch { return true } }
export const keepTilt = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'tilt' : 'buttons') } catch { /* only for now */ } }

/** How far the right edge of the picture hangs lower than the left one, in degrees, however the phone is held. */
export function lean(beta: number, gamma: number, turned: number) {
  const r = Math.PI / 180, x = -Math.cos(beta * r) * Math.sin(gamma * r), y = Math.sin(beta * r), t = turned * r
  return -Math.asin(Math.max(-1, Math.min(1, x * Math.cos(t) - y * Math.sin(t)))) / r
}
const turned = () => screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0

/** Asks for the motion sensor. An iPhone only shows its question right after a tap. False when there is no sensor, or no permission. */
export async function askTilt() {
  const E = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent
  if (!E) return false
  try { if (E.requestPermission && (await E.requestPermission()) !== 'granted') return false } catch { return false }
  return new Promise<boolean>((yes) => {
    const end = (v: boolean) => { clearTimeout(t); removeEventListener('deviceorientation', f); yes(v) }, f = (e: DeviceOrientationEvent) => { if (e.beta !== null && e.gamma !== null) end(true) }, t = setTimeout(() => end(false), 2000)
    addEventListener('deviceorientation', f)
  })
}

export function Tilt() {
  const mark = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let soft = 0
    const stop = (e: Event) => e.preventDefault(), rest = () => Object.assign(thumb, { steer: 0, gas: 0, brake: 0, hand: false })
    const tilt = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return
      soft += (lean(e.beta, e.gamma, turned()) - soft) * 0.45 // the hand trembles a little
      const v = Math.max(-1, Math.min(1, Math.sign(soft) * Math.max(0, Math.abs(soft) - DEAD) / (FULL - DEAD)))
      thumb.steer = -Math.sign(v) * Math.abs(v) ** 1.3
      if (mark.current) mark.current.style.transform = `translateX(${v * 44}px)`
    }
    addEventListener('contextmenu', stop); addEventListener('blur', rest); addEventListener('deviceorientation', tilt)
    return () => { removeEventListener('contextmenu', stop); removeEventListener('blur', rest); removeEventListener('deviceorientation', tilt); rest() }
  }, [])
  const half = (what: 'gas' | 'brake', label: string, look: string) => {
    let from = 0
    const off = () => { thumb[what] = 0; if (what === 'brake') thumb.hand = false }
    return <button type="button" aria-label={label} onPointerDown={(e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); from = e.clientY; thumb[what] = 1 }} onPointerMove={(e) => { if (what === 'brake' && thumb.brake) thumb.hand = e.clientY - from > 45 }} onPointerUp={off} onPointerCancel={off} onLostPointerCapture={off} className={`group pointer-events-auto flex flex-1 touch-none items-end p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] ${look}`}><span className="rounded-2xl bg-ink/45 px-6 py-3 text-[15px] font-semibold text-white group-active:bg-ink/75">{label}</span></button>
  }
  return <>
    {/* the upper part of the picture stays free for looking around */}
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[62%]">{half('brake', 'Brake', 'justify-start')}{half('gas', 'Gas', 'justify-end')}</div>
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+1.2rem)] mx-auto h-1.5 w-28 rounded-full bg-ink/45"><span ref={mark} className="absolute inset-x-0 -top-[3px] mx-auto block size-3 rounded-full bg-white" /></div>
  </>
}
