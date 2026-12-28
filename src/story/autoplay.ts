import type Lenis from 'lenis'
import { useSyncExternalStore } from 'react'
import { spot } from '../lib/motion'
import { FILM, story } from './timeline'

/** The drives run at the speed they were filmed. */
const FPS = 24
/** One scroll starts each drive, which then plays to its end: the day's, and the sunset with the night's. Steps are [story point, seconds to get there]. */
type Step = [to: number, seconds: number]
const DAY: Step[] = [[7.02, 0.9], [7.97, FILM.day / FPS], [7.985, 0.4]]
const NIGHT: Step[] = [[8.2, FILM.dusk / FPS + 0.3], [8.81, FILM.night / FPS], [8.82, 0.3]]
const DRIVES: [from: number, steps: Step[]][] = [[6.9, DAY], [7.985, NIGHT]]
/** How much quicker than first written the story plays. The drives keep the speed they were filmed at. */
const PACE = 1.25
const reading = (...steps: Step[]) => steps.map(([to, seconds]): Step => [to, seconds / PACE])
/** The whole story by itself: slow while there is something to read or to watch, quicker in between. */
const TOUR: Step[] = [
  ...reading(
    [0.3, 0.3], [0.92, 4.2], [1.12, 1.6], [1.54, 5.5], // at once the car turns and the lights go out, the outline is drawn, the engine starts
    [2.12, 2.4], [2.32, 6.5], [2.56, 1.6], [2.86, 6], // carbon, then the colour
    [3.12, 2.2], [3.27, 5], [3.51, 1.8], [3.61, 5], [3.82, 1.6], [3.9, 4.6], // wheels, wing, cabin
    [4.24, 2.4], [4.6, 4.2], [4.82, 3], // the engine
    [5.18, 2.2], [5.48, 8], [5.74, 2.2], [5.87, 5.5], // the smoke
    [6.14, 1.8], [6.62, 4.6], [6.9, 2.2], // away
  ),
  ...DAY, ...reading([7.985, 2.6]), ...NIGHT, // both drives, each with a moment to read
  ...reading([8.82, 1.6], [9.2, 2.6], [9.62, 7]), // pick a colour
]
const END = 8.82
const QUIET = 220 // a pause this long in the scrolling means that the next move is a new one, not the last one dying away
const DOWN = ['ArrowDown', 'PageDown', ' '], UP = ['ArrowUp', 'PageUp', 'Home', 'Escape']

/** Where a story point is on the page, in pixels. */
const place = (p: number) => {
  const s = document.querySelectorAll<HTMLElement>('[data-scene]')[Math.floor(p)]
  return s.offsetTop + (p % 1) * s.offsetHeight
}

let toured = false, toggle = () => {}
const watchers = new Set<() => void>()
const setToured = (on: boolean) => {
  if (toured === on) return
  toured = on
  document.documentElement.classList.toggle('touring', on)
  watchers.forEach((f) => f())
}
/** Whether the whole story is playing by itself, for the buttons that start and pause it. */
export const useTour = () => useSyncExternalStore((f) => { watchers.add(f); return () => watchers.delete(f) }, () => toured)
export const toggleTour = () => toggle()

/** Plays the road films by themselves, and the whole story when asked to. Any scroll, touch or arrow key hands control back at once. */
export function autoplay(lenis: Lenis) {
  let playing = false, ended = -1e9, moved = -1e9, down = false, touchY = 0

  /** Scrolls through the steps that are still ahead, each in its own time. */
  const glide = (from: number, steps: Step[], tour = false) => {
    const now = story.target
    const rest = steps.flatMap(([to, seconds], i) => {
      const start = i ? steps[i - 1][0] : from
      if (to < now || (to === now && start < now)) return []
      return [{ y: place(to), t: seconds * (to > start ? Math.min(1, (to - now) / (to - start)) : 1) }]
    })
    if (tour) rest.push({ y: spot('commission'), t: 4 / PACE })
    const start = scrollY, end = rest.at(-1)?.y ?? start, whole = rest.reduce((n, r) => n + r.t, 0)
    if (end - start < 1) return
    const at = (t: number) => {
      let y = start
      for (const r of rest) {
        if (t <= r.t) return y + ((r.y - y) * Math.max(0, t)) / r.t
        t -= r.t
        y = r.y
      }
      return end
    }
    // the whole story changes pace gently: every moment is an average of the ones around it
    const soft = (t: number) => { let sum = 0; for (let i = -4; i <= 4; i++) sum += at(t + i * 0.09); return sum / 9 }
    playing = true
    setToured(tour)
    lenis.reset()
    lenis.scrollTo(end, {
      duration: whole, lock: true, userData: { byItself: true },
      easing: (k) => (k >= 1 ? 1 : ((tour ? soft : at)(k * whole) - start) / (end - start)),
      onComplete: () => { playing = false; ended = performance.now(); setToured(false) },
    })
  }
  const play = () => {
    const now = story.target
    const drive = DRIVES.findLast(([from]) => now >= from - 0.001)
    if (drive && now < END - 0.001) glide(...drive)
  }
  toggle = () => {
    if (toured) return release()
    if (story.target > 9.6) lenis.scrollTo(0, { immediate: true, force: true }) // from the end, start over
    requestAnimationFrame(() => glide(0, TOUR, true)) // once the page has taken note of where it is
  }
  const release = () => {
    playing = false
    ended = -1e9
    setToured(false)
    lenis.reset()
  }

  /** One move by the visitor. Returns true when the film keeps it from reaching the page. */
  const move = (forward: boolean) => {
    const now = performance.now(), fresh = now - moved > QUIET
    moved = now
    down = forward
    if (!forward) {
      if (playing) release()
      return false
    }
    if (toured) { // the first move pauses the story, and the rest of that same move does nothing more
      release()
      ended = now
      return true
    }
    if (playing) return true
    // what is left of the scroll that started the last drive does not start the next one
    if (now - ended < 1000 && !fresh) return true
    ended = -1e9
    if (story.target < DRIVES[0][0] || story.target >= END - 0.001) return false
    play()
    return playing
  }
  const hold = (e: Event, forward: boolean) => {
    if (!move(forward)) return
    if (e.cancelable) e.preventDefault()
    e.stopImmediatePropagation()
  }
  const wheel = (e: WheelEvent) => { if (!e.ctrlKey && e.deltaY) hold(e, e.deltaY > 0) }
  const touch = (e: TouchEvent) => { touchY = e.touches[0].clientY }
  const swipe = (e: TouchEvent) => {
    const by = touchY - e.touches[0].clientY
    if (e.touches.length > 1 || Math.abs(by) < 4) return
    touchY = e.touches[0].clientY
    hold(e, by > 0)
  }
  const key = (e: KeyboardEvent) => {
    const on = e.target as Element
    if (e.key !== 'Escape' && (on.closest?.('input, select, textarea') || (e.key === ' ' && on.closest?.('button, a')))) return
    if (DOWN.includes(e.key) && !(e.key === ' ' && e.shiftKey)) hold(e, true)
    else if (UP.includes(e.key) || e.key === ' ') hold(e, false)
  }
  // a scroll that began before the film and runs into it starts the drive too. The menu's own scrolling does not.
  const stop = lenis.on('scroll', () => {
    if (playing && lenis.userData.menu) { // the menu has taken over
      playing = false
      setToured(false)
    }
    if (!playing && down && !lenis.userData.menu && performance.now() - moved < 1500 && performance.now() - ended > 1000 && story.target >= DRIVES[0][0] && story.target < DRIVES[1][0] - 0.02) play()
  })
  // the page's height has changed, so carry on from here with new places
  const resize = () => { if (toured) glide(0, TOUR, true) }
  const hide = () => { if (document.hidden && playing) release() }
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', hide)
  const early = { passive: false, capture: true }
  addEventListener('wheel', wheel, early)
  addEventListener('touchstart', touch, { passive: true, capture: true })
  addEventListener('touchmove', swipe, early)
  addEventListener('keydown', key, true)
  return () => {
    stop()
    toggle = () => {}
    removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', hide)
    removeEventListener('wheel', wheel, true)
    removeEventListener('touchstart', touch, true)
    removeEventListener('touchmove', swipe, true)
    removeEventListener('keydown', key, true)
  }
}
