import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { useEffect } from 'react'

gsap.registerPlugin(ScrollTrigger, useGSAP)
export { gsap, ScrollTrigger, useGSAP }
export const MOTION_OK = '(prefers-reduced-motion: no-preference)'

let lenis: Lenis | null = null
/** films: what takes over the scroll while the road films play. */
export function useSmoothScroll(films: (lenis: Lenis) => () => void) {
  useEffect(() => {
    if (!matchMedia(MOTION_OK).matches) return
    lenis = new Lenis({ lerp: 0.09 })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (t: number) => lenis?.raf(t * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    const stop = films(lenis)
    return () => {
      stop()
      gsap.ticker.remove(tick)
      lenis?.destroy()
      lenis = null
    }
  }, [films])
}
/** Scenes to land inside of, rather than at the start, so the visitor sees the moment itself. */
const INSIDE: Record<string, number> = { philosophy: 0.2, engineering: 0.45, configure: 0.28 }
/** Where a scene's best moment is on the page, in pixels. */
export function spot(id: string) {
  const el = document.getElementById(id)
  if (!el) return scrollY
  const form = id === 'commission' && el.querySelector('form, [role=status]')?.getBoundingClientRect()
  // the request form: all of it if it fits, otherwise from its top, just below the header
  return form ? scrollY + Math.min(form.bottom + 48 - innerHeight, form.top - 96) : el.offsetTop + el.offsetHeight * (INSIDE[id] ?? 0)
}
export function goTo(id: string) {
  const y = spot(id)
  if (lenis) {
    lenis.reset() // lets go of a film that is playing
    lenis.scrollTo(y, { duration: 2.4, userData: { menu: true } })
  } else scrollTo(0, y)
}
