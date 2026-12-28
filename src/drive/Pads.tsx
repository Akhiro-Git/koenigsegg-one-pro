import { useEffect, type PointerEvent } from 'react'
import { hold } from './keys'

/** The keys, as buttons for thumbs. */
function Pad({ code, label, wide, children }: { code: string; label: string; wide?: boolean; children: string }) {
  const press = (on: boolean) => (e: PointerEvent<HTMLButtonElement>) => {
    if (on) e.currentTarget.setPointerCapture(e.pointerId)
    hold(code, on)
  }
  return (
    <button
      type="button" aria-label={label} onPointerDown={press(true)} onPointerUp={press(false)} onPointerCancel={press(false)} onLostPointerCapture={press(false)}
      className={`grid touch-none place-items-center rounded-full bg-ink/45 text-white active:bg-ink/75 ${wide ? 'size-24 text-base font-semibold' : 'size-18 text-3xl'}`}
    >{children}</button>
  )
}
export function Pads() {
  // a long press must not open the phone's own menu
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    addEventListener('contextmenu', stop)
    return () => removeEventListener('contextmenu', stop)
  }, [])
  return (
    <div className="pointer-events-none absolute inset-x-5 bottom-7 flex items-end justify-between *:pointer-events-auto">
      <div className="flex gap-3"><Pad code="KeyA" label="Steer left">‹</Pad><Pad code="KeyD" label="Steer right">›</Pad></div>
      <div className="flex items-end gap-3"><Pad code="KeyS" label="Brake and reverse">■</Pad><Pad code="KeyW" label="Drive" wide>Go</Pad></div>
    </div>
  )
}
