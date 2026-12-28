import { useState } from 'react'
import { CAR_FULL, MAKER } from '../brand'
import type { Spec } from '../car/options'
import { openGame } from '../drive/door'
import { describe } from './Configure'
import { Signature } from './Signature'

const REGIONS = ['Europe', 'United Kingdom', 'Middle East', 'North America', 'Asia Pacific', 'Elsewhere']

export function Commission({ spec }: { spec: Spec }) {
  const [sent, setSent] = useState<string | null>(null)
  return (
    <section id="commission" data-scene className="relative">
      <div className="wrap grid min-h-[170svh] content-end gap-14 pt-[90svh] pb-24 md:min-h-[150svh] md:grid-cols-2 md:gap-24 md:pt-[45svh]">
        <div className="self-end">
          <p className="title text-[clamp(4rem,8vw,8rem)]">1 of 7</p>
          <h2 className="title mt-6 text-3xl md:text-4xl">Request yours</h2>
          <p className="mt-4 max-w-[42ch] leading-relaxed text-[17px] text-muted">Koenigsegg built seven One:1s and all of them are sold. This is an unofficial fan concept, so no car is for sale and nothing you type is sent or stored.</p>
        </div>
        {sent !== null ? (
          <div role="status" className="self-center rounded-lg bg-white p-8 md:p-10">
            <p className="title text-4xl">Thank you{sent && `, ${sent}`}.</p>
            <p className="mt-5 text-muted">Your specification: {describe(spec)}.</p>
            <p className="mt-3 text-muted">This is an unofficial fan concept, so no car was ordered and nothing was sent or stored.</p>
            <button type="button" className="btn mt-8 mr-6" onClick={() => openGame(spec)}>Take it for a drive</button>
            <button type="button" className="mt-4 min-h-11 cursor-pointer text-sm underline underline-offset-4" onClick={() => setSent(null)}>Make another request</button>
          </div>
        ) : (
          <form className="grid gap-5 rounded-lg bg-white p-6 md:p-9" onSubmit={(e) => { e.preventDefault(); setSent(String(new FormData(e.currentTarget).get('name')).trim().split(' ')[0]) }}>
            <label className="field">Name<input id="name" name="name" required autoComplete="name" /></label>
            <label className="field">Email<input id="email" name="email" type="email" required autoComplete="email" /></label>
            <label className="field">Your car<textarea id="config" name="config" readOnly rows={2} value={describe(spec)} /></label>
            <label className="field">Region<select id="region" name="region" required defaultValue=""><option value="" disabled>Select a region</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
            <button type="submit" className="btn justify-self-start">Send request</button>
          </form>
        )}
      </div>
      <footer className="relative bg-ink text-paper"><div className="wrap flex flex-wrap items-end justify-between gap-8 py-12">
        <Signature cut="fine" className="h-24 w-auto" />
        <p className="text-sm text-[#a9acb2]">Modena • Zurich</p>
        <p className="max-w-[46ch] text-[13px] leading-relaxed text-[#a9acb2]">
          Unofficial fan concept by {MAKER}, not connected to Koenigsegg. Engine and figures are those published for the real Koenigsegg One:1, except the top speed, which is an estimate. The request form and the car on offer are invented. Car based on{' '}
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
