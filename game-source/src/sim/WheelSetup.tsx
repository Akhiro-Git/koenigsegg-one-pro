import { useEffect, useRef, useState } from 'react'
import { keepWheel, learn, pads, STEPS, wheelMaps, type WheelMap } from './pad'

const BTN = 'min-h-11 cursor-pointer font-medium underline underline-offset-4'
/** Shows what is plugged in, and teaches the simulator a steering wheel in five short steps. */
export function WheelSetup() {
  const [list, setList] = useState<Gamepad[]>(pads), [step, setStep] = useState(-1), [known, setKnown] = useState(() => Object.keys(wheelMaps())), found = useRef<Partial<Record<(typeof STEPS)[number]['key'], Parameters<Parameters<typeof learn>[3]>[0]>>>({})
  useEffect(() => {
    const see = () => setList(pads()), t = setInterval(see, 1000)
    return () => clearInterval(t)
  }, [])
  const pad = list.find((p) => p.mapping !== 'standard') ?? list[0], id = pad?.id, next = () => setStep((s) => s + 1)
  useEffect(() => {
    const p = pads().find((q) => q.id === id)
    if (step < 0 || !p) return
    const f = found.current
    if (step === STEPS.length) {
      if (f.steer && f.gas && f.brake) keepWheel(p.id, { steer: f.steer, gas: f.gas, brake: f.brake, up: f.up?.i, down: f.down?.i } satisfies WheelMap)
      setKnown(Object.keys(wheelMaps())); setStep(-1)
      return
    }
    return learn(p, STEPS[step].key, Object.values(f), (s) => { f[STEPS[step].key] = s; setTimeout(next, 250) })
  }, [step, id])
  const ready = pad && known.includes(pad.id)
  return (
    <section>
      <h3 className="font-semibold">Gamepad and steering wheel</h3>
      {!pad ? <p className="mt-1 text-muted">Plug one in and press any button on it.</p> : step < 0 ? (
        <>
          <p className="mt-1 text-muted">{pad.id.replace(/\s*\(.*$/, '') || 'Controller'}: {ready ? 'set up as a steering wheel.' : pad.mapping === 'standard' ? 'ready. Sticks steer and look around, the triggers are the pedals, the shoulder buttons change gear.' : 'not set up yet.'}</p>
          <div className="flex gap-6">
            <button type="button" className={BTN} onClick={() => { found.current = {}; setStep(0) }}>{ready ? 'Set it up again' : 'Set up as a steering wheel'}</button>
            {ready && <button type="button" className={BTN} onClick={() => { keepWheel(pad.id, null); setKnown(Object.keys(wheelMaps())) }}>Forget it</button>}
          </div>
        </>
      ) : (
        <div aria-live="polite">
          <p className="mt-1">{Math.min(step + 1, STEPS.length)} of {STEPS.length}. {STEPS[Math.min(step, STEPS.length - 1)].say}</p>
          <div className="flex gap-6">{step > 2 && <button type="button" className={BTN} onClick={next}>Skip</button>}<button type="button" className={BTN} onClick={() => setStep(-1)}>Stop</button></div>
        </div>
      )}
    </section>
  )
}
