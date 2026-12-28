import { useRef } from 'react'
import { gsap, MOTION_OK, useGSAP } from '../lib/motion'

const LEAD = 'Every McQueen begins as a drawing, a block of titanium and one hundred metres of carbon cloth. Twenty-five will be built, each by the same six pairs of hands.'
const CHAPTERS = [
  { img: 'weave', alt: 'Black carbon twill with crimson threads, close up', title: 'Carbon-titanium weave', text: 'The monocoque is laid by hand in a two-by-two twill, with titanium filament running through the load paths. Selected tows are dyed crimson before they are woven, so the colour lives inside the structure instead of on top of it.' },
  { img: 'stitch', alt: 'Crimson double stitching along a dark cockpit seam', title: 'Hand-stitched cockpit', text: 'One craftsperson trims each cabin from start to finish. The seams are pulled by hand in crimson thread, following the curve of the dash without a single join in the driver’s line of sight.' },
  { img: 'blades', alt: 'Stacked carbon aero blades held by titanium ribs', title: 'Active aero blades', text: 'Three carbon blades open and close at the tail. Flat, they let the car slip to its top speed. Raised, they brace it through a corner and help it stop.' },
]

export function Philosophy() {
  const ref = useRef<HTMLElement>(null)
  useGSAP(() => {
    const mm = gsap.matchMedia()
    mm.add(MOTION_OK, () => {
      gsap.fromTo('.lead span', { opacity: 0.14 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: '.lead', start: 'top 78%', end: 'bottom 45%', scrub: 0.5 } })
      gsap.utils.toArray<HTMLElement>('.chapter').forEach((c) => {
        gsap.fromTo(c.querySelector('img'), { yPercent: -9 }, { yPercent: 9, ease: 'none', scrollTrigger: { trigger: c, start: 'top bottom', end: 'bottom top', scrub: true } })
        gsap.from(c.querySelectorAll('.chapter-text > *'), { autoAlpha: 0, y: 28, duration: 1.1, stagger: 0.12, ease: 'power3.out', scrollTrigger: { trigger: c, start: 'top 60%' } })
      })
    })
  }, { scope: ref })
  return (
    <section ref={ref} id="philosophy" className="pt-32 md:pt-52">
      <p className="lead wrap font-display text-[clamp(2rem,4.6vw,4.2rem)] leading-[1.12] font-light" aria-label={LEAD}>
        {LEAD.split(' ').map((w, i) => <span key={i} aria-hidden>{w} </span>)}
      </p>
      <div className="mt-28 md:mt-44">
        {CHAPTERS.map((c, i) => (
          <article key={c.img} className="chapter grid items-center md:grid-cols-12">
            <div className={`overflow-hidden md:col-span-7 ${i % 2 ? 'md:order-2' : ''}`}>
              <img src={`./img/${c.img}.jpg`} alt={c.alt} loading="lazy" width={1500} height={1125} className="aspect-4/3 w-full scale-[1.2] object-cover md:aspect-auto md:h-[92vh]" />
            </div>
            <div className={`chapter-text px-6 py-14 md:col-span-5 md:px-[12%] ${i % 2 ? 'md:order-1' : ''}`}>
              <h2 className="font-display text-4xl font-light md:text-5xl">{c.title}</h2>
              <p className="mt-6 max-w-[44ch] leading-relaxed text-slate">{c.text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
