import { useRef } from 'react'
import { gsap, MOTION_OK, useGSAP } from '../lib/motion'

const STATS = [
  { to: 2100, dp: 0, unit: 'HP', label: 'Combined output of four motors' },
  { to: 1.75, dp: 2, unit: 's', label: '0 to 100 km/h' },
  { to: 415, dp: 0, unit: 'km/h', label: 'Top speed' },
  { to: 25, dp: 0, unit: 'units', label: 'Hand-built commissions worldwide' },
]
const NOTES = [
  ['Quad-motor torque vectoring', 'One motor per wheel. Each is controlled independently, so the car can turn using power as well as steering.'],
  ['900V solid-state architecture', 'High voltage keeps current, heat and cable weight down through repeated full-power launches.'],
  ['Active aero', 'Front flaps and rear blades move together to balance the car under braking.'],
  ['1,680 kg', 'Kerb weight, built on a carbon-titanium monocoque.'],
]
const fmt = (n: number, dp: number) => n.toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp })

export function Engineering() {
  const ref = useRef<HTMLElement>(null)
  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add(MOTION_OK, () => {
      gsap.utils.toArray<HTMLElement>('[data-to]').forEach((el) => {
        const to = Number(el.dataset.to), dp = Number(el.dataset.dp), s = { v: 0 }
        el.textContent = fmt(0, dp)
        gsap.to(s, { v: to, duration: 2.4, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(s.v, dp) }, scrollTrigger: { trigger: el, start: 'top 85%', once: true } })
      })
      gsap.from('.rule', { scaleX: 0, transformOrigin: 'left', duration: 1.6, ease: 'power3.inOut', stagger: 0.12, scrollTrigger: { trigger: '.stats', start: 'top 80%' } })
    })
  }, { scope: ref })
  return (
    <section ref={ref} id="engineering" className="wrap py-32 md:py-52">
      <h2 className="max-w-[16ch] font-display text-[clamp(2.4rem,5.4vw,5rem)] leading-[1.02] font-light">Four motors, one for each wheel</h2>
      <dl className="stats mt-20 grid gap-x-16 md:mt-28 md:grid-cols-2">
        {STATS.map((s) => (
          <div key={s.label} className="flex flex-col-reverse justify-end pb-14 md:pb-20">
            <dt className="mt-3 text-slate">{s.label}</dt>
            <dd className="flex items-baseline gap-4 pt-8">
              <span className="sr-only">{fmt(s.to, s.dp)} {s.unit}</span>
              <span aria-hidden data-to={s.to} data-dp={s.dp} className="font-display text-[clamp(5rem,11vw,10rem)] leading-[0.85] font-light lining-nums tabular-nums">{fmt(s.to, s.dp)}</span>
              <span aria-hidden className="text-lg text-slate">{s.unit}</span>
            </dd>
            <div aria-hidden className="rule h-px bg-white/20" />
          </div>
        ))}
      </dl>
      <dl className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-4">
        {NOTES.map(([t, d]) => (
          <div key={t}>
            <dt className="text-titanium">{t}</dt>
            <dd className="mt-3 text-[15px] leading-relaxed text-slate">{d}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
