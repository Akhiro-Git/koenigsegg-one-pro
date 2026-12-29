import type { Controls } from './physics'

const MAP: Record<string, 'gas' | 'brake' | 'left' | 'right' | 'hand'> = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand',
}

const held = new Set<string>()
/** Lets a button on the screen act as a key. */
export const hold = (code: string, on: boolean) => { if (on) held.add(code); else held.delete(code) }

/** Follows the keyboard. Codes are places on the keyboard, so WASD works on every layout. */
export function watchKeys(onReset: () => void, onNight: () => void, onWeather: () => void, onRadio: () => void, /** Whether Ctrl is a key of the game, so that the driving keys count while it is held. */ ctrl = () => false) {
  const down = (e: KeyboardEvent) => {
    if (e.metaKey || e.altKey || (e.ctrlKey && !(ctrl() && MAP[e.code]))) return
    if (e.code === 'KeyR' && !e.repeat) onReset()
    if (e.code === 'KeyN' && !e.repeat) onNight()
    if (e.code === 'KeyT' && !e.repeat) onWeather()
    if (e.code === 'KeyM' && !e.repeat) onRadio()
    if (!MAP[e.code]) return
    // Space still presses a button that has been reached with Tab
    if (e.code === 'Space' && (e.target as HTMLElement).closest?.('button:focus-visible, a:focus-visible')) return
    e.preventDefault()
    held.add(e.code)
  }
  const up = (e: KeyboardEvent) => held.delete(e.code)
  const clear = () => held.clear() // a key let go in another window is never reported here
  addEventListener('keydown', down)
  addEventListener('keyup', up)
  addEventListener('blur', clear)
  const on = (what: string) => ([...held].some((k) => MAP[k] === what) ? 1 : 0)
  return {
    read: (): Controls => ({ gas: on('gas'), brake: on('brake'), steer: on('left') - on('right'), hand: !!on('hand') }),
    stop() {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', clear)
    },
  }
}
