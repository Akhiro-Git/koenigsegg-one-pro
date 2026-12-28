import { useRef } from 'react'
import { gsap, MOTION_OK, useGSAP } from '../lib/motion'

const ITEMS = [
  { img: 'switches', alt: 'Knurled metal dials and toggles on a dark console', title: 'Billet switches', text: 'Milled from solid, knurled for grip and weighted so every click feels deliberate.', cls: 'md:col-span-7', y: -40 },
  { img: 'crimson', alt: 'Crimson and black carbon twill, seen from above', title: 'Crimson carbon', text: 'Used only where your hands rest: the door pulls, the console and the wheel.', cls: 'md:col-span-4 md:col-start-9 md:mt-48', y: -130 },
  { img: 'luggage', alt: 'Two black leather cases with crimson straps', title: 'Fitted luggage', text: 'Two cases shaped to the front compartment, trimmed in the same hide as the cabin.', cls: 'md:col-span-8 md:col-start-3 md:mt-10', y: -60 },
]

export function Craft() {
  const ref = useRef<HTMLElement>(null)
  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add(`${MOTION_OK} and (min-width: 768px)`, () => {
      gsap.utils.toArray<HTMLElement>('.craft').forEach((el) =>
        gsap.fromTo(el, { y: 0 }, { y: Number(el.dataset.y), ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.8 } }))
    })
  }, { scope: ref })
  return (
    <section ref={ref} className="wrap py-32 md:py-52">
      <h2 className="max-w-[14ch] font-display text-[clamp(2.4rem,5.4vw,5rem)] leading-[1.02] font-light">The parts you touch</h2>
      <div className="mt-16 grid gap-y-16 md:mt-24 md:grid-cols-12">
        {ITEMS.map((c) => (
          <figure key={c.img} data-y={c.y} className={`craft ${c.cls}`}>
            <img src={`./img/${c.img}.jpg`} alt={c.alt} loading="lazy" width={1500} height={1125} className="w-full" />
            <figcaption className="mt-5">
              <h3 className="font-display text-2xl">{c.title}</h3>
              <p className="mt-2 max-w-[46ch] text-slate">{c.text}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
