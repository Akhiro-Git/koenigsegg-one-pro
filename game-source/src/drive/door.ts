import { DEFAULT_SPEC, type Spec } from '../car/options'

/** The way from the site into the game and back again, with the chosen colours. */
const KEY = 'spec'

export function openGame(spec: Spec) {
  try { sessionStorage.setItem(KEY, JSON.stringify(spec)) } catch { /* the colours still travel in the address */ }
  const go = () => { location.href = `./drive.html?${new URLSearchParams(spec)}` }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return go()
  const veil = document.createElement('div')
  veil.style.cssText = 'position:fixed;inset:0;z-index:99;background:#c9d8e4'
  document.body.append(veil)
  veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-in' })
  setTimeout(go, 460) // not tied to the fade, which a browser may hold back
  addEventListener('pageshow', () => veil.remove(), { once: true }) // the browser's back button can bring this very page back
}

/** The colours from before the drive. */
export function savedSpec(): Spec {
  try { return { ...DEFAULT_SPEC, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT_SPEC }
}
/** The game's Exit leads back to the colours, not to the start of the story. */
export function backFromGame() {
  const el = location.hash === '#configure' && document.getElementById('configure')
  if (el) scrollTo(0, el.offsetTop + el.offsetHeight * 0.28)
}

/** Whether to play sound, remembered between the site and the game until the tab is closed. */
export const savedSound = () => { try { return sessionStorage.getItem('sound') !== 'off' } catch { return true } }
export const keepSound = (on: boolean) => { try { sessionStorage.setItem('sound', on ? 'on' : 'off') } catch { /* it starts on again next time */ } }
