import { useRef } from 'react'
import { goTo, gsap, MOTION_OK, useGSAP } from '../lib/motion'

/** The still is a stand-in until the chosen car is rendered as a scroll sequence. */
export function Hero() {
  const ref = useRef<HTMLElement>(null)
  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add(MOTION_OK, () => {
      gsap.timeline({ defaults: { ease: 'power3.out' } })
        .from('.hero-car', { autoAlpha: 0, scale: 1.06, duration: 2.6, ease: 'power2.out' })
        .from('.hero-title span', { yPercent: 105, duration: 1.4, stagger: 0.07 }, 0.5)
        .from('.hero-item', { autoAlpha: 0, y: 18, duration: 1.1, stagger: 0.14 }, 1.3)
      const st = { trigger: ref.current, start: 'top top', end: 'bottom top', scrub: 0.6 }
      gsap.to('.hero-copy', { scale: 0.92, autoAlpha: 0, yPercent: -14, ease: 'none', scrollTrigger: { ...st, end: '75% top' } })
      gsap.to('.hero-shift', { yPercent: 12, scale: 1.12, ease: 'none', scrollTrigger: st })
    })
  }, { scope: ref })
  return (
    <section ref={ref} id="top" className="relative h-svh min-h-[560px] overflow-hidden">
      <div className="hero-shift absolute inset-0">
        <picture>
          <source media="(max-width: 767px)" srcSet="./img/hero-tall.jpg" />
          <img src="./img/hero.jpg" alt="The McQueen in crimson, lit from behind in a dark studio" className="hero-car h-full w-full object-cover" />
        </picture>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-carbon to-transparent" />
      <div className="hero-copy wrap absolute inset-x-0 top-24 md:top-[13vh]">
        <h1 className="hero-title flex overflow-hidden pb-[0.12em] font-display text-[clamp(4rem,15vw,13rem)] leading-[0.86] font-light" aria-label="McQueen">
          {[...'McQUEEN'].map((c, i) => <span key={i} aria-hidden className="inline-block">{c}</span>)}
        </h1>
      </div>
      <div className="wrap absolute inset-x-0 bottom-9 flex items-end justify-between gap-6">
        <div>
          <p className="hero-item mb-5 font-display text-2xl md:text-3xl">Silence, weaponized.</p>
          <button type="button" onClick={() => goTo('configure')} className="hero-item btn">Explore the flagship</button>
        </div>
        <span aria-hidden className="hero-item scroll-cue" />
      </div>
    </section>
  )
}
