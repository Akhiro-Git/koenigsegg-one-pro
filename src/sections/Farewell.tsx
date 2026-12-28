import { CAR_FULL, MAKER } from '../brand'
import type { Spec } from '../car/options'
import { describe } from './Configure'
import { Signature } from './Signature'

/** The last look at the visitor's own car, and the way into the simulator. */
export function Farewell({ spec, onDrive }: { spec: Spec; onDrive: () => void }) {
  return (
    <section id="farewell" data-scene className="relative">
      <div className="wrap grid min-h-[150svh] content-end pb-[8svh]">
        <h2 className="title text-[clamp(2.4rem,4.1vw,4.4rem)]">Now drive it</h2>
        <p className="mt-5 max-w-[36ch] text-balance text-[17px] leading-relaxed text-muted">Your car is ready: {describe(spec)}.</p>
        <button type="button" className="btn mt-8 justify-self-start max-sm:w-full" onClick={onDrive}>Drive this car</button>
      </div>
      <footer className="relative bg-ink text-paper"><div className="wrap flex flex-wrap items-end justify-between gap-8 py-12">
        <Signature cut="fine" className="h-24 w-auto" />
        <p className="text-sm text-[#a9acb2]">Modena • Zurich</p>
        <p className="max-w-[46ch] text-[13px] leading-relaxed text-[#a9acb2]">
          Unofficial fan concept by {MAKER}, not connected to Koenigsegg. Engine and figures are those published for the real Koenigsegg One:1, except the top speed, which is an estimate. No car is for sale. Car based on{' '}
          <a className="underline underline-offset-4" href="https://sketchfab.com/3d-models/koenigsegg-one-pro-26d50f742f3241f5a36081d93205c764">{CAR_FULL}</a> by Allay Design,{' '}
          <a className="underline underline-offset-4" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, with colours changed, badges removed and geometry simplified. Engine sound from recordings of other cars, cut and mixed:{' '}
          <a className="underline underline-offset-4" href="https://freesound.org/s/73748/">Aston Martin DB9</a> by tall.alex (<a className="underline underline-offset-4" href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>),{' '}
          <a className="underline underline-offset-4" href="https://freesound.org/s/755998/">a slow drive</a> by EvanBoyerman (CC BY 4.0) and{' '}
          <a className="underline underline-offset-4" href="https://freesound.org/s/457733/">Audi R8</a> by Jonas_Jocys (CC BY 4.0).
        </p>
      </div></footer>
    </section>
  )
}
