import { useEffect, useRef } from 'react'
import { FILM, stateAt, story } from './timeline'

const KEEP = 14
/** Where the car is across the picture at some of the frames, so that a tall screen can follow it. */
const CAR = [[0, 0.1], [8, 0.16], [16, 0.35], [24, 0.49], [32, 0.6], [40, 0.68], [48, 0.74], [56, 0.78], [64, 0.8], [72, 0.76], [80, 0.66], [88, 0.45], [96, 0.3], [106, 0.3],
  [142, 0.14], [152, 0.14], [156, 0.24], [160, 0.3], [168, 0.38], [180, 0.57], [200, 0.65], [215, 0.46], [228, 0.28], [237, 0.26]]
function carAt(frame: number) {
  const i = Math.max(1, CAR.findIndex((c) => c[0] >= frame)), a = CAR[i - 1], b = CAR[i]
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (frame - a[0]) / (b[0] - a[0])))
}

const PARTS = Object.entries(FILM).map(([name, count], i, all) => ({ name, count, from: all.slice(0, i).reduce((n, a) => n + a[1], 0) }))

/** The director calls show() with every step of the scroll. shown is true while any of it can be seen, covers while it hides the studio. */
export const roadFilm = { show: (_p: number) => {}, covers: false, shown: false }

/** The film as single pictures. All are fetched early, but only those near the current moment are kept unpacked. */
class Reel {
  private files: (Blob | undefined)[] = []
  private open = new Map<number, ImageBitmap | null>()
  private started = new Set<string>()
  constructor(private size: string, private changed: () => void) {}

  load(name: string) {
    if (this.started.has(name)) return
    this.started.add(name)
    const { count, from } = PARTS.find((q) => q.name === name)!
    // every eighth picture first, then the gaps, so that there is always something close to show
    const order = [8, 4, 2, 1].flatMap((step) => Array.from({ length: count }, (_, i) => i).filter((i) => i % step === 0 && (step === 8 || i % (step * 2) !== 0)))
    const next = async (): Promise<void> => {
      const i = order.shift()
      if (i === undefined) return
      const r = await fetch(`./film/${name}${this.size}/${String(i).padStart(3, '0')}.webp`).catch(() => null)
      if (r?.ok && r.headers.get('content-type')?.startsWith('image')) this.files[from + i] = await r.blob()
      this.changed()
      return next()
    }
    for (let k = 0; k < 6; k++) void next()
  }

  /** The unpacked picture nearest to i. Starts unpacking i and the ones around it. */
  at(i: number) {
    for (const k of this.open.keys()) {
      if (Math.abs(k - i) <= KEEP || !this.open.get(k)) continue
      this.open.get(k)!.close()
      this.open.delete(k)
    }
    for (let d = 0; d <= 5; d++) {
      for (const k of d ? [i + d, i - d] : [i]) {
        const file = this.files[k]
        if (!file || this.open.has(k)) continue
        this.open.set(k, null)
        createImageBitmap(file).then((b) => { this.open.set(k, b); this.changed() }, () => this.open.delete(k))
      }
    }
    let best: ImageBitmap | null = null, gap = 99
    for (const [k, b] of this.open) if (b && Math.abs(k - i) < gap) [best, gap] = [b, Math.abs(k - i)]
    return best
  }
}

/** A drive along a coastal road, over the studio, moved by the scroll. */
export function RoadFilm() {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = box.current!, c = canvas.current!, g = c.getContext('2d', { alpha: false })!
    let p = 0, queued = false
    const reel = new Reel(innerWidth * devicePixelRatio > 1100 ? '' : '-small', () => {
      if (queued || p < 6.8 || p > 9) return
      queued = true
      requestAnimationFrame(() => {
        const was = roadFilm.shown
        queued = false
        draw()
        if (roadFilm.shown !== was) story.wake() // the studio, the text colour and the sound depend on it
      })
    })
    const draw = () => {
      const { open, gone, frame } = stateAt(p).road
      const showing = open > 0 && gone < 1
      const i = Math.round(frame)
      const pic = showing ? reel.at(i) : null
      roadFilm.covers = !!pic && open === 1 && gone === 0
      roadFilm.shown = !!pic
      el.style.visibility = pic ? 'visible' : 'hidden'
      if (!pic) return
      el.style.opacity = String(1 - gone)
      el.style.clipPath = open < 1 ? `inset(${(1 - open) * 50}% 0)` : ''
      const k = Math.min(devicePixelRatio, 1.5), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k)
      if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h })
      const s = Math.max(w / pic.width, h / pic.height)
      const spare = pic.width * s - w
      const x = spare < 1 ? 0 : Math.min(spare, Math.max(0, carAt(frame) * pic.width * s - w / 2))
      g.drawImage(pic, -x, (h - pic.height * s) / 2, pic.width * s, pic.height * s)
    }
    roadFilm.show = (now) => {
      p = now
      if (p > 3.9) reel.load('day')
      if (p > 5.9) { reel.load('dusk'); reel.load('night') }
      draw()
    }
    addEventListener('resize', draw)
    return () => {
      roadFilm.show = () => {}
      removeEventListener('resize', draw)
    }
  }, [])
  return (
    <div ref={box} aria-hidden className="fixed inset-0 overflow-hidden" style={{ visibility: 'hidden' }}>
      {/* on a tall screen the picture keeps to the top, and the road's own grey carries on under the words */}
      <canvas ref={canvas} className="absolute inset-x-0 top-0 h-full w-full max-md:portrait:h-[66%]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(8_12_18/0.5),transparent_22%,transparent_52%,rgb(18_18_19/0.5)),radial-gradient(ellipse_52vw_46svh_at_12vw_100%,rgb(14_14_16/0.72),transparent)] max-md:portrait:bg-[linear-gradient(rgb(8_12_18/0.5),transparent_18%,transparent_46%,#232324_66%)]" />
    </div>
  )
}
