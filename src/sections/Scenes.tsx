import { useRef, type ReactNode } from 'react'
import { CAR, CAR_FULL } from '../brand'
import { goTo, gsap, MOTION_OK, ScrollTrigger, useGSAP } from '../lib/motion'
import { toggleTour } from '../story/autoplay'

/** One scene: a tall stretch of scroll with its words pinned to the screen. */
function Scene({ id, length, children }: { id: string; length: number; children: ReactNode }) {
  return (
    <section id={id} data-scene className="relative" style={{ height: `${length}svh` }}>
      {/* one screen taller than the scene, so the words stay pinned until the scene is over */}
      <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: `${length + 100}svh` }}>
        <div className="sticky top-0 h-svh overflow-hidden">{children}</div>
      </div>
    </section>
  )
}

/** Words that arrive and leave at set points (0 to 1) of their scene. */
function Beat({ from, to, className = '', children }: { from: number; to: number; className?: string; children: ReactNode }) {
  return <div data-from={from} data-to={to} className={`beat absolute ${className}`}>{children}</div>
}
const LEFT = 'scrim inset-x-6 bottom-[8svh] md:inset-x-auto md:bottom-auto md:left-[max(4vw,calc(50vw-768px))] md:top-1/2 md:w-[min(400px,28vw)] md:-translate-y-1/2'
const EDGE = 'inset-x-6 md:inset-x-[max(4vw,calc(50vw-768px))]'
const H = 'title text-[clamp(2.4rem,4.1vw,4.4rem)]'
const P = 'soft mt-5 max-w-[42ch] text-[17px] leading-relaxed'

function Count({ to, dp = 0, from, until, unit }: { to: number; dp?: number; from: number; until: number; unit: string }) {
  const text = to.toLocaleString('en-GB', { minimumFractionDigits: dp })
  return (
    <p className="flex items-baseline gap-4">
      <span className="sr-only">{text} {unit}</span>
      <span aria-hidden data-count={to} data-dp={dp} data-a={from} data-b={until} className="text-[clamp(5rem,11vw,11rem)] leading-[0.85] font-[460] tracking-[-0.055em] tabular-nums">{text}</span>
      <span aria-hidden className="soft text-xl">{unit}</span>
    </p>
  )
}
const FACTS = [['1,360', 'hp'], ['11.9', 's to 300 km/h'], ['440', 'km/h']] as const

const moves = matchMedia(MOTION_OK).matches

export function Scenes({ loading }: { loading: number | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(() => {
    const local = (el: Element) => {
      const s = el.closest('[data-scene]') as HTMLElement
      return (scrollY - s.offsetTop) / s.offsetHeight
    }
    const beats = gsap.utils.toArray<HTMLElement>('.beat').map((el) => ({ el, a: Number(el.dataset.from), b: Number(el.dataset.to) }))
    const counts = gsap.utils.toArray<HTMLElement>('[data-count]').map((el) => ({ el, to: Number(el.dataset.count), dp: Number(el.dataset.dp), a: Number(el.dataset.a), b: Number(el.dataset.b) }))
    const smooth = matchMedia(MOTION_OK).matches
    const fade = 0.07
    const update = () => {
      for (const { el, a, b } of beats) {
        const t = local(el)
        const v = Math.min(a < 0 ? 1 : (t - a) / fade, (b - t) / fade)
        const o = gsap.utils.clamp(0, 1, smooth ? v : v > 0 ? 1 : 0)
        el.style.opacity = String(o)
        el.style.visibility = o > 0 ? 'visible' : 'hidden'
        const inner = el.firstElementChild as HTMLElement
        if (smooth && inner) inner.style.transform = `translateY(${(1 - o) * (t < (a + b) / 2 ? 26 : -26)}px)`
      }
      for (const c of counts) {
        const k = smooth ? gsap.utils.clamp(0, 1, (local(c.el) - c.a) / (c.b - c.a)) : 1
        const n = c.to * (1 - (1 - k) ** 2)
        c.el.textContent = n.toLocaleString('en-GB', { minimumFractionDigits: c.dp, maximumFractionDigits: c.dp })
      }
    }
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: update, onRefresh: update })
    update()
  }, { scope: ref })

  return (
    <div ref={ref} className="on-stage">
      <Scene id="silence" length={190}>
        <Beat from={-1} to={0.4} className={`${EDGE} top-[14svh]`}>
          <div>
            <h1 className="title text-[clamp(3.6rem,7vw,8rem)]">{CAR}</h1>
            <p className="soft mt-3 text-[clamp(1.05rem,1.5vw,1.6rem)]">The {CAR_FULL}, with a twin-turbo V8</p>
            <p className="soft mt-2 text-[15px]">Unofficial fan concept. Engine and figures from the real Koenigsegg One:1. Top speed is an estimate.</p>
          </div>
        </Beat>
        <Beat from={-1} to={0.34} className={`${EDGE} bottom-[5svh]`}>
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
            <dl className="flex flex-wrap gap-x-10 gap-y-2">
              {FACTS.map(([n, u]) => (
                <div key={u} className="flex items-baseline gap-1.5"><dt className="order-2 text-[15px]"><span className="soft">{u}</span></dt><dd className="text-3xl font-medium tracking-[-0.03em]">{n}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 max-sm:w-full max-sm:gap-x-3">
              <p role="status" className="soft text-[15px] max-sm:w-full">{loading === null ? 'Scroll to wake it' : `Preparing the car, ${Math.round(loading)}%`}</p>
              {moves && <button type="button" disabled={loading !== null} className="btn btn-line pointer-events-auto max-sm:flex-1 max-sm:px-3" onClick={toggleTour}>Play the story</button>}
              <button type="button" className="btn pointer-events-auto max-sm:flex-1 max-sm:px-3" onClick={() => goTo('configure')}>Drive the car now</button>
            </div>
          </div>
        </Beat>
      </Scene>

      <Scene id="awakening" length={230}>
        <Beat from={0.16} to={0.6} className={`${EDGE} bottom-[8svh]`}>
          <div>
            <h2 className={H}>Then the V8 wakes</h2>
            <p className={P}>Five litres and two turbos. The quiet is over.</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="philosophy" length={330}>
        <Beat from={0.06} to={0.38} className={LEFT}>
          <div>
            <h2 className={H}>Born from carbon</h2>
            <p className={P}>Every {CAR} starts bare. The carbon-fibre body is laid by hand, one sheet at a time, and the finished car weighs 1,360 kg.</p>
          </div>
        </Beat>
        <Beat from={0.5} to={0.92} className={LEFT}>
          <div>
            <h2 className={H}>Then comes the colour</h2>
            <p className={P}>Paint goes over the weave in one unbroken pass, nose to tail. The stripes stay bare carbon.</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="craft" length={560}>
        <Beat from={0.06} to={0.33} className={LEFT}>
          <div>
            <h2 className={H}>Wheels, stripped back</h2>
            <p className={P}>Five spokes and a single centre lock. Nothing on the wheel is there for decoration.</p>
          </div>
        </Beat>
        <Beat from={0.45} to={0.67} className={LEFT}>
          <div>
            <h2 className={H}>Air, put to work</h2>
            <p className={P}>The rear wing presses the car into the road through a corner and helps it stop.</p>
          </div>
        </Beat>
        <Beat from={0.76} to={0.96} className={LEFT}>
          <div>
            <h2 className={H}>One pair of hands</h2>
            <p className={P}>Each cabin is trimmed by one craftsperson, from the first stitch to the last.</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="engineering" length={340}>
        <Beat from={0.2} to={0.86} className={`${LEFT} md:w-[min(520px,36vw)]`}>
          <div>
            <Count to={1360} unit="hp" from={0.24} until={0.6} />
            <h2 className="title mt-7 text-3xl">A 5.0-litre twin-turbo V8</h2>
            <p className={P}>It sits behind the seats and drives the rear wheels through a seven-speed gearbox. The car weighs 1,360 kg, so every kilo has its own horsepower.</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="airflow" length={420}>
        <Beat from={0.14} to={0.54} className={`${EDGE} bottom-[8svh]`}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h2 className={H}>Shaped by the wind</h2>
              <p className={P}>Smoke shows the path the air takes: up over the nose, along the roof and off the tail.</p>
            </div>
            <p className="soft pb-1 text-[15px]">An illustration drawn from the car’s shape, not a measured test</p>
          </div>
        </Beat>
        <Beat from={0.68} to={0.93} className={`${EDGE} bottom-[8svh]`}>
          <div>
            <h2 className={H}>A clean way out</h2>
            <p className={P}>The air leaves over the rear wing, which uses it to press the back tyres into the road.</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="launch" length={400}>
        <Beat from={0.12} to={0.74} className={`${EDGE} bottom-[8svh]`}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <Count to={440} unit="km/h" from={0.16} until={0.6} />
            <p className="soft pb-2 text-lg">0 to 300 km/h in 11.9 seconds</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="road" length={320}>
        <Beat from={0.9} to={1.06} className={`${EDGE} bottom-[8svh]`}>
          <div>
            <h2 className={H}>Out of the studio</h2>
            <p className={`${P} on-film`}>A tight bend above the sea. Brake late, turn in, and let the V8 pull you out.</p>
            <p className="soft on-film by-hand mt-6 text-[15px]">Scroll on for the night drive</p>
          </div>
        </Beat>
      </Scene>

      <Scene id="night" length={480}>
        <Beat from={0.42} to={0.9} className={`${EDGE} bottom-[8svh]`}>
          <div>
            <h2 className={H}>After dark</h2>
            <p className={`${P} on-film`}>The same bend by moonlight. One red line across the tail is all anyone behind will see.</p>
          </div>
        </Beat>
      </Scene>
    </div>
  )
}
