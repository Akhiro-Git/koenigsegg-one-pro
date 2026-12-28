import { PerformanceMonitor, useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { CAR } from '../brand'
import { ACCENTS, DEFAULT_SPEC, PAINTS, WHEELS, type Spec } from '../car/options'
import { MOTION_OK } from '../lib/motion'
import { Driver } from './Driver'
import { driveSound } from './engine'
import { Falling } from './Falling'
import { Island } from './Island'
import { buildIsland } from './land'
import { OtherCars } from './OtherCars'
import { Pads } from './Pads'
import { RoadMap } from './RoadMap'
import { RadioBar } from './RadioBar'
import { carRadio, type Radio, type RadioState } from './radio'
import { scatterThings } from './loose'
import { LooseThings } from './LooseThings'
import { makeTrail, TrailView } from './Trail'
import { makeTraffic } from './traffic'
import { ORDER, WEATHERS, type Weather } from './weather'
import { keepSound, savedSound } from './door'

const touch = matchMedia('(pointer: coarse)').matches
/** The sharpest picture to start with. It steps down if the frames come too slowly. */
const SHARP = touch ? [1.25, 1, 0.8, 0.65] : [1.5, 1.2, 1, 0.8, 0.65]
const calm = !matchMedia(MOTION_OK).matches

/** The colours arrive in the address, such as drive.html?paint=red&accent=silver&wheel=bronze. */
function specFromAddress(): Spec {
  const q = new URLSearchParams(location.search), spec = { ...DEFAULT_SPEC }
  for (const [key, set] of [['paint', PAINTS], ['accent', ACCENTS], ['wheel', WHEELS]] as const) {
    const v = q.get(key)
    if (v && Object.hasOwn(set, v)) Object.assign(spec, { [key]: v })
  }
  return spec
}

const PADS = [['Drive', 'Go'], ['Steer', '‹ and ›'], ['Brake and reverse', '■'], ['Look around', 'Drag the view']]
const KEYS = [['Drive', 'W or ↑'], ['Steer', 'A D or ← →'], ['Brake and reverse', 'S or ↓'], ['Handbrake', 'Space'], ['Look around', 'Drag the mouse'], ['Radio', 'M'], ['Weather', 'T'], ['Day or night', 'N'], ['Back to the road', 'R']]

function Loaded({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady])
  return null
}

export function Game() {
  const [spec] = useState(specFromAddress)
  const [ready, setReady] = useState(false), [going, setGoing] = useState(false), [heard, setHeard] = useState(savedSound), [night, setNight] = useState(() => new URLSearchParams(location.search).has('night'))
  const [weather, setWeather] = useState<Weather>(() => { const w = new URLSearchParams(location.search).get('weather') as Weather; return ORDER.includes(w) ? w : 'summer' })
  const onWeather = useCallback(() => setWeather((w) => ORDER[(ORDER.indexOf(w) + 1) % ORDER.length]), [])
  const [land] = useState(() => buildIsland(touch)), ride = useRef({ vx: 0, vz: 0, open: 1 })
  const [things] = useState(() => scatterThings(touch)), [trail] = useState(() => makeTrail(touch))
  const radio = useRef<Radio>(null), [tuned, setTuned] = useState<RadioState>({ stations: [], at: -1 }), onRadio = useCallback(() => radio.current?.turn(1), [])
  const onNight = useCallback(() => setNight((n) => !n), [])
  const speedo = useRef<HTMLSpanElement>(null), marker = useRef<SVGGElement>(null)
  const { progress } = useProgress()
  const [cars] = useState(() => makeTraffic(touch ? 10 : 14))
  const [step, setStep] = useState(0)
  const ctx = useRef<AudioContext>(null), sound = useRef<ReturnType<typeof driveSound>>(null)
  // browsers only allow sound after a click, so it is set up by the start button
  const start = () => {
    ctx.current ??= new AudioContext()
    sound.current ??= driveSound(ctx.current)
    sound.current.start()
    radio.current ??= carRadio(ctx.current, setTuned)
    setGoing(true)
  }
  useEffect(() => {
    keepSound(heard)
    const hush = () => {
      sound.current?.volume(heard ? 1 : 0)
      radio.current?.volume(heard)
      radio.current?.rest(document.hidden)
      if (document.hidden) ctx.current?.suspend()
      else ctx.current?.resume()
    }
    hush()
    document.addEventListener('visibilitychange', hush)
    return () => document.removeEventListener('visibilitychange', hush)
  }, [going, heard])

  return (
    <main className="fixed inset-0 overflow-hidden select-none" style={{ background: '#c9d8e4' }}>
      <Canvas flat shadows="percentage" dpr={Math.min(devicePixelRatio, SHARP[step])} camera={{ fov: 50, near: 0.3, far: 8000 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <Suspense fallback={null}>
          <Island land={land} night={night} weather={weather} calm={calm} />
          <Falling ride={ride} light={touch} calm={calm} />
          <OtherCars cars={cars} />
          <Driver cars={cars} spec={spec} going={going} calm={calm} speedo={speedo} marker={marker} sound={sound} onNight={onNight} onWeather={onWeather} trunks={land.trunks} things={things} trail={trail} ride={ride} onRadio={onRadio} />
          <LooseThings things={things} />
          <TrailView trail={trail} />
          <PerformanceMonitor bounds={() => [48, 200]} onDecline={() => setStep((s) => Math.min(s + 1, SHARP.length - 1))} />
          <Loaded onReady={() => setReady(true)} />
        </Suspense>
        <EffectComposer multisampling={touch || step > 2 ? 0 : 4}>
          <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1.3} luminanceSmoothing={0.3} radius={0.6} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      </Canvas>
      <div className={`absolute inset-x-0 top-0 flex items-center justify-between p-5 text-[15px] font-medium md:px-8 text-white [text-shadow:0_1px_10px_rgb(0_0_0/0.6)]`}>
        <a href="./#configure" className="flex min-h-11 items-center underline-offset-4 hover:underline">Exit</a>
        {going && <div className="flex gap-6"><button type="button" aria-label={`Weather: ${WEATHERS[weather].name}. Change it`} onClick={(e) => { onWeather(); e.currentTarget.blur() }} className="min-h-11 cursor-pointer underline-offset-4 hover:underline">{WEATHERS[weather].name}</button><button type="button" onClick={(e) => { onNight(); e.currentTarget.blur() }} className="min-h-11 cursor-pointer underline-offset-4 hover:underline">{night ? 'Day' : 'Night'}</button><button type="button" aria-pressed={heard} onClick={(e) => { setHeard(!heard); e.currentTarget.blur() }} className="min-h-11 cursor-pointer underline-offset-4 hover:underline">Sound {heard ? 'on' : 'off'}</button></div>}
      </div>
      {going && touch && <Pads />}
      {going && <RadioBar radio={radio} state={tuned} touch={touch} />}
      <div hidden={!going} className={touch ? 'absolute top-18 left-4 origin-top-left scale-75' : 'absolute bottom-6 left-6'}><RoadMap marker={marker} /></div>
      <p hidden={!going} className={touch ? 'absolute top-18 right-5 text-right text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.45)]' : 'absolute right-8 bottom-7 text-right text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.45)]'}>
        <span ref={speedo} className="title text-7xl tabular-nums">0</span> <span className="text-lg">km/h</span>
        {touch && <button type="button" onClick={() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))} className="mt-1 ml-auto flex min-h-11 items-center text-[15px] font-medium">Back to the road</button>}
      </p>
      {!going && (
        <div className="absolute inset-x-5 bottom-5 rounded-lg bg-white p-6 md:inset-x-auto md:bottom-8 md:left-8 md:w-[23rem] md:p-8">
          <h1 className="title text-4xl">Drive the {CAR}</h1>
          <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-2 text-[15px]">
            {(touch ? PADS : KEYS).map(([what, key]) => <div key={what} className="contents"><dt className="text-muted">{what}</dt><dd className="font-medium">{key}</dd></div>)}
          </dl>
          <button type="button" disabled={!ready} onClick={start} className="btn mt-7 w-full disabled:cursor-default disabled:opacity-60">{ready ? 'Start driving' : `Loading ${Math.round(progress)}%`}</button>
        </div>
      )}
    </main>
  )
}
