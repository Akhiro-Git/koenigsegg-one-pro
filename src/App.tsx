import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { backFromGame, keepSound, openGame, savedSound, savedSpec } from './drive/door'
import { MOTION_OK, useSmoothScroll } from './lib/motion'
import { sound } from './lib/sound'
import { Configure } from './sections/Configure'
import { Farewell } from './sections/Farewell'
import { Header } from './sections/Header'
import { Scenes } from './sections/Scenes'
import { autoplay } from './story/autoplay'
import { RoadFilm } from './story/RoadFilm'
import { story } from './story/timeline'

const Stage = lazy(() => import('./scene/Stage').then((m) => ({ default: m.Stage })))
const calm = !matchMedia(MOTION_OK).matches
/** scripts/story.mjs adds ?frames so it can photograph any point of the story. */
const anyPoint = new URLSearchParams(location.search).has('frames')
/** With reduced motion the story becomes a set of stills, one or more per scene. */
const STILLS = [0, 1.3, 2.2, 2.9, 3.2, 3.6, 3.95, 4.5, 5.45, 5.85, 6.4, 7.4, 8.1, 8.45, 9.4, 10.6]

function useStory() {
  useEffect(() => {
    const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')]
    const stage = document.getElementById('stage')!, footer = document.querySelector('footer')!
    const read = () => {
      // the car leaves with the page once the footer comes in, so the words never slide over it
      const lift = Math.max(0, innerHeight - footer.getBoundingClientRect().top)
      stage.style.transform = lift ? `translateY(${-lift}px)` : ''
      const end = document.documentElement.scrollHeight - innerHeight
      let p = 0
      scenes.forEach((s, i) => {
        const last = i === scenes.length - 1
        const len = last ? Math.max(1, end - s.offsetTop) : s.offsetHeight
        const t = (scrollY - s.offsetTop) / len
        if (t >= 0) p = i + Math.min(1, t)
      })
      if (calm && !anyPoint) p = STILLS.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a))
      const poster = document.getElementById('poster')
      if (poster) poster.style.opacity = p < 0.6 ? '1' : '0'
      story.target = p
      story.wake()
    }
    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    return () => {
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
    }
  }, [])
}

/** Sound starts by itself once the car is there and the browser allows it, which is at the first click or key press at the latest. */
function useSound(on: boolean, ready: boolean) {
  useEffect(() => { keepSound(on) }, [on])
  useEffect(() => {
    if (!on) return
    if (ready) sound.toggle(true)
    const begin = (e: Event) => {
      if ((e.target as Element).closest?.('[data-sound]')) return // the sound button speaks for itself
      sound.toggle(true)
      stop()
    }
    const stop = () => { for (const k of ['pointerup', 'keydown']) removeEventListener(k, begin) }
    for (const k of ['pointerup', 'keydown']) addEventListener(k, begin)
    return stop
  }, [on, ready])
  useEffect(() => {
    const rest = () => sound.rest(document.hidden)
    document.addEventListener('visibilitychange', rest)
    return () => document.removeEventListener('visibilitychange', rest)
  }, [])
}

export default function App() {
  const [spec, setSpec] = useState(savedSpec)
  const [soundOn, setSoundOn] = useState(savedSound)
  const [loading, setLoading] = useState<number | null>(0)
  const onReady = useCallback(() => setLoading(null), [])
  const onProgress = useCallback((n: number) => setLoading((l) => (l === null ? l : Math.max(l, n))), [])
  useSmoothScroll(autoplay)
  useStory()
  useSound(soundOn, loading === null)
  useEffect(backFromGame, [])
  return (
    <>
      <div id="stage" aria-hidden className="fixed inset-0">
        <Suspense fallback={null}>
          <Stage spec={spec} calm={calm} onProgress={onProgress} onReady={onReady} />
        </Suspense>
      </div>
      <RoadFilm />
      <Header on={soundOn} setOn={setSoundOn} ready={loading === null} />
      <main className="relative">
        <Scenes loading={loading} />
        <Configure spec={spec} setSpec={setSpec} soundOn={soundOn} onDrive={() => openGame(spec)} />
        <Farewell spec={spec} onDrive={() => openGame(spec)} />
      </main>
    </>
  )
}
