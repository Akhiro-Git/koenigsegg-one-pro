/** The game over the whole screen. The browser then leaves shortcuts such as Ctrl + W to the game: Chrome and Edge by `lock`, Firefox and Safari by `keyboardLock`. */
import { useEffect, useState } from 'react'

type Keys = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void }
const keys = () => (navigator as unknown as { keyboard?: Keys }).keyboard
/** W, T and N are the ones that no page can stop outside full screen. With Escape among them, a short press only frees the mouse, and holding it leaves full screen. */
const OWN = [...'WASDTNREHOPQFLCBMGK'].map((k) => `Key${k}`).concat('Escape')

export const canFill = () => !!document.fullscreenEnabled
export function fill() {
  if (document.fullscreenElement) { void document.exitFullscreen(); return }
  // asked for first, so that the browser tells the visitor the right way out
  try { void keys()?.lock?.(OWN).catch(() => {}) } catch { /* then the shortcuts stay with the browser */ }
  document.documentElement.requestFullscreen({ navigationUI: 'hide', keyboardLock: 'browser' } as FullscreenOptions).catch(() => keys()?.unlock?.())
}
/** Whether the game fills the screen. */
export function useFull() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const change = () => { const on = !!document.fullscreenElement; setFull(on); if (!on) keys()?.unlock?.() }
    // when the browser hands Escape over, letting go of the mouse is up to the game
    const free = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.repeat && document.fullscreenElement && document.pointerLockElement) document.exitPointerLock() }
    document.addEventListener('fullscreenchange', change); addEventListener('keydown', free)
    return () => { document.removeEventListener('fullscreenchange', change); removeEventListener('keydown', free) }
  }, [])
  return full
}
