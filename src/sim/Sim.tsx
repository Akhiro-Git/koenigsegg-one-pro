import { PerformanceMonitor, useGLTF, useProgress, useTexture } from '@react-three/drei'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Falling } from '../drive/Falling'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { CAR } from '../brand'
import { ACCENTS, DEFAULT_SPEC, PAINTS, WHEELS, type Spec } from '../car/options'
import { keepSound, savedSound } from '../drive/door'
import { driveSound } from '../drive/engine'
import { RadioBar } from '../drive/RadioBar'
import { carRadio, type Radio, type RadioState } from '../drive/radio'
import { view } from '../drive/view'
import { MOTION_OK } from '../lib/motion'
import { Car, type Seat } from './Car'
import { HELPS, type Help, type Setup } from './chassis'
import { buildDust } from './dust'
import { Garage, keepSetup, savedSetup } from './Garage'
import { Hud, type HudHandle } from './Hud'
import { Light, readSky, SUN } from './Light'
import { buildCity, type Tex } from './city'
import { buildLife, FACES } from './life'
import { streetSound } from './noise'
import { air as haze, Grade, Shafts, Smear } from './post'
import { keepLevel, LEVEL_AFTER, LEVELS, savedLevel, type Gfx, type Level } from './quality'
import { pads, wheelMaps } from './pad'
import { Windscreen } from './Rain'
import { Thumbs } from './Thumbs'
import { HOURS, lookOf, nextOf, SKIES, type Air, type Look } from './weather'

const touch = matchMedia('(pointer: coarse)').matches, calm = !matchMedia(MOTION_OK).matches
const KEYS = [['Drive', 'W or ↑'], ['Steer', 'A D or ← →'], ['Brake and reverse', 'S or ↓'], ['Handbrake', 'Space'], ['Horn', 'B'], ['Gear up and down', 'E and Q'], ['Driver’s seat', 'C'], ['Garage', 'G'], ['Live car screen', 'V'], ['Driving help', 'H'], ['Look around', 'Drag the mouse'], ['Weather', 'T'], ['Day, evening, night', 'N'], ['Radio', 'M'], ['Graphics', 'L'], ['Back to the start', 'R']]
const PADS = [['Steer', 'Slide your left thumb'], ['Drive', 'Gas'], ['Brake and reverse', 'Brake'], ['Weather and garage', 'Menu'], ['Look around', 'Drag the view']]
/** For tests: sim.html?hold draws a frame only when asked to. */
const HOLD = import.meta.env.DEV && new URLSearchParams(location.search).has('hold')
const PICTURES = Array.from({ length: touch ? 8 : FACES }, (_, i) => `./sim/people/${i}.webp`)
const TEX = ['asphalt_d', 'asphalt_n', 'asphalt_r', 'concrete_d', 'concrete_n', 'concrete_r', 'grass_d', 'grass_n', 'rock_d', 'rock_n'] as const

function specFromAddress(): Spec {
  const q = new URLSearchParams(location.search), spec = { ...DEFAULT_SPEC }
  for (const [key, set] of [['paint', PAINTS], ['accent', ACCENTS], ['wheel', WHEELS]] as const) { const v = q.get(key); if (v && Object.hasOwn(set, v)) Object.assign(spec, { [key]: v }) }
  return spec
}

function airFromAddress(): Air {
  const q = new URLSearchParams(location.search), sky = q.get('weather') ?? '', hour = q.get('hour') ?? ''
  return { sky: Object.hasOwn(SKIES, sky) ? sky as Air['sky'] : 'clear', hour: Object.hasOwn(HOURS, hour) ? hour as Air['hour'] : 'day' }
}
/** The shading in corners is laid over everything at once. To look for glass first would mean to draw the car twice. */
const plain = (n: { autoDetectTransparency?: boolean; configuration: { transparencyAware?: boolean } } | null) => { if (n) { n.autoDetectTransparency = false; n.configuration.transparencyAware = false } }
const DARK = 280 // milliseconds until the picture is dark, while the light is worked out again

/** Counts the frames of the last second. */
function Meter({ to }: { to: RefObject<HTMLSpanElement | null> }) {
  const { gl } = useThree(), n = useRef({ frames: 0, from: 0, worst: 0 })
  useEffect(() => { gl.info.autoReset = false }, [gl])
  useFrame((_, dt) => {
    const t = performance.now(), a = n.current
    a.frames++
    a.worst = Math.max(a.worst, dt)
    if (t - a.from > 1000) {
      if (to.current) to.current.textContent = `${Math.round((a.frames * 1000) / (t - a.from))} frames a second, slowest ${Math.round(a.worst * 1000)} ms, ${(gl.info.render.triangles / a.frames / 1e6).toFixed(1)} M triangles, sharpness ${gl.getPixelRatio().toFixed(2)}`
      gl.info.reset()
      Object.assign(a, { frames: 0, from: t, worst: 0 })
    }
  })
  return null
}

/** Dust in the light, while the sun shines. */
function Dust({ look, ride, most }: { look: Look; ride: RefObject<{ open: number }>; most: number }) {
  const mesh = useMemo(() => buildDust(most), [most])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose() }, [mesh])
  useFrame(({ gl, camera }) => {
    const u = mesh.material.uniforms, sunny = look.power > 1
    mesh.visible = most > 0 && sunny && ride.current.open > 0
    u.uTime.value = performance.now() / 1000
    u.uTall.value = gl.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov) / 2)
    u.uSun.value.copy(SUN); u.uColour.value.set(look.colour).multiplyScalar(look.power); u.uShow.value = 0.32
  })
  return <primitive object={mesh} />
}

function World(p: Omit<Parameters<typeof Car>[0], 'street' | 'life' | 'group' | 'weather' | 'ride'> & { air: Air; gfx: Gfx; shafts: Shafts; onLit: () => void }) {
  const kit = useGLTF('./sim/street.glb', false, true), tex = useTexture(Object.fromEntries(TEX.map((t) => [t, `./sim/${t}.webp`]))) as Tex, [first] = useState(() => lookOf(p.air)), img = useLoader(THREE.ImageLoader, `./sim/${first.picture}.webp`)
  const { advance, gl, scene, camera } = useThree(), [cars, bodies] = useLoader(THREE.FileLoader, ['./sim/cars.bin', './sim/people/people.bin'], (l) => l.setResponseType('arraybuffer')) as unknown as ArrayBuffer[], faces = useTexture(PICTURES)
  const street = useMemo(() => buildCity(gl, kit.scene, tex, touch), [gl, kit, tex]), life = useMemo(() => { const l = buildLife(cars, bodies, faces, street.parked, touch); street.group.add(l.group); return l }, [cars, bodies, faces, street]), group = useRef<THREE.Group>(null!), ride = useRef({ vx: 0, vz: 0, open: 1 })
  const [shown, setShown] = useState<{ look: Look; sky: THREE.Texture }>(() => ({ look: first, sky: readSky(img, first.tint) })), now = useRef(p.air), { air, onLit } = p
  // another weather: the picture goes dark for a moment, and comes back with the new light
  useEffect(() => {
    if (now.current === air) return
    let off = false
    const look = lookOf(air)
    Promise.all([new THREE.ImageLoader().loadAsync(`./sim/${look.picture}.webp`), new Promise((r) => setTimeout(r, DARK))]).then(([picture]) => {
      if (off) return
      now.current = air
      const sky = readSky(picture, look.tint)
      setShown((was) => { setTimeout(() => was.sky.dispose(), 500); return { look, sky } })
    }, () => { if (!off) onLit() })
    return () => { off = true }
  }, [air, onLit])
  useEffect(() => { if (HOLD) Object.assign(window, { sim: { advance, gl, scene, camera, view, life, haze } }) }, [advance, gl, scene, camera, life])
  const { smear, shafts } = p
  useEffect(() => { smear.mainCamera = shafts.mainCamera = camera }, [smear, shafts, camera])
  return <><primitive object={street.group} /><Car {...p} street={street} life={life} group={group} weather={shown.look} ride={ride} /><Falling ride={ride} light={touch} calm={p.calm} /><Dust look={shown.look} ride={ride} most={p.gfx.dust} /><Light sky={shown.sky} air={shown.look} street={street} car={group} gfx={p.gfx} onLit={p.onLit} /></>
}

export function Sim() {
  const [spec] = useState(specFromAddress), [ready, setReady] = useState(false), [going, setGoing] = useState(false), [heard, setHeard] = useState(savedSound), [step, setStep] = useState(0)
  const [seat, setSeat] = useState<Seat>(() => (new URLSearchParams(location.search).get('seat') === 'driver' ? 'driver' : 'chase')), [meter, setMeter] = useState(() => new URLSearchParams(location.search).has('fps'))
  const radio = useRef<Radio>(null), [tuned, setTuned] = useState<RadioState>({ stations: [], at: -1 })
  const onRadio = useCallback(() => radio.current?.turn(1), []), onSeat = useCallback(() => setSeat((s) => (s === 'chase' ? 'driver' : 'chase')), [])
  const [level, setLevel] = useState<Level>(savedLevel), gfx = LEVELS[level], onLevel = useCallback(() => { setLevel((l) => LEVEL_AFTER[l]); setStep(0) }, [])
  const [menu, setMenu] = useState(false), around = useRef<ReturnType<typeof streetSound>>(null), onGarage = useCallback(() => setGarage((v) => !v), [])
  const [setup, setSetup] = useState(savedSetup), [garage, setGarage] = useState(false), [live, setLive] = useState(() => ({ chase: !touch && innerWidth > 1000, driver: false })), [said, setSaid] = useState('')
  const hud = useRef<HudHandle>(null), fps = useRef<HTMLSpanElement>(null), ctx = useRef<AudioContext>(null), sound = useRef<ReturnType<typeof driveSound>>(null), { progress } = useProgress()
  const start = () => {
    ctx.current ??= new AudioContext()
    sound.current ??= driveSound(ctx.current)
    sound.current.start()
    around.current ??= streetSound(ctx.current)
    radio.current ??= carRadio(ctx.current, setTuned)
    setGoing(true)
  }
  useEffect(() => {
    keepSound(heard)
    const hush = () => {
      sound.current?.volume(heard ? 1 : 0)
      around.current?.volume(heard ? 1 : 0)
      radio.current?.volume(heard)
      radio.current?.rest(document.hidden)
      if (document.hidden) ctx.current?.suspend()
      else ctx.current?.resume()
    }
    hush()
    document.addEventListener('visibilitychange', hush)
    return () => document.removeEventListener('visibilitychange', hush)
  }, [going, heard])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyF') setMeter((v) => !v)
      if (!going) return
      if (e.code === 'KeyG') setGarage((v) => !v)
      if (e.code === 'KeyL') onLevel()
      if (e.code === 'KeyV') setLive((v) => ({ ...v, [seat]: !v[seat] }))
      if (e.code === 'KeyH') setSetup((s) => ({ ...s, help: ((s.help + 2) % 3) as Help }))
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [going, seat, onLevel])
  useEffect(() => keepSetup(setup), [setup])
  // says in words what a key has just changed
  const help = useRef(setup.help)
  useEffect(() => {
    if (help.current === setup.help) return
    help.current = setup.help
    setSaid(HELPS[setup.help].label)
    const t = setTimeout(() => setSaid(''), 1800)
    return () => clearTimeout(t)
  }, [setup.help])
  const [air, setAir] = useState(airFromAddress), [dim, setDim] = useState(false), onLit = useCallback(() => { setDim(false); setReady(true) }, [])
  const onSky = useCallback(() => { setDim(true); setAir((a) => ({ ...a, sky: nextOf(SKIES, a.sky) })) }, []), onHour = useCallback(() => { setDim(true); setAir((a) => ({ ...a, hour: nextOf(HOURS, a.hour) })) }, [])
  // says what came, and helps with the snow
  const first = useRef(air), tyre = setup.tyre
  useEffect(() => {
    if (first.current === air) return
    const sky = first.current.sky !== air.sky
    first.current = air
    setSaid(sky ? (air.sky === 'snow' && tyre !== 'winter' ? 'Snow. Winter tyres are in the garage' : SKIES[air.sky]) : HOURS[air.hour])
    const t = setTimeout(() => setSaid(''), 2600)
    return () => clearTimeout(t)
  }, [air, tyre])
  const glass = useMemo(() => new Windscreen(), [])
  useEffect(() => {
    let t = 0
    const met = () => {
      const p = pads().at(-1)
      if (!p) return
      setSaid(wheelMaps()[p.id] ? 'Steering wheel ready' : p.mapping === 'standard' ? 'Gamepad ready' : 'Steering wheel found. Set it up in the garage')
      clearTimeout(t)
      t = window.setTimeout(() => setSaid(''), 3200)
    }
    addEventListener('gamepadconnected', met)
    return () => { clearTimeout(t); removeEventListener('gamepadconnected', met) }
  }, [])
  const smooth = step > 2 ? 0 : gfx.smooth
  const smear = useMemo(() => new Smear(), []), shafts = useMemo(() => new Shafts(), []), grade = useMemo(() => new Grade(), []), drawn = useRef(level)
  useEffect(() => {
    if (drawn.current === level) return
    drawn.current = level
    keepLevel(level)
    setSaid(`${LEVELS[level].label} graphics`)
    const t = setTimeout(() => setSaid(''), 1800)
    return () => clearTimeout(t)
  }, [level])
  const change = useCallback((s: Setup) => setSetup(s), [])
  const link = 'min-h-11 cursor-pointer underline-offset-4 hover:underline'

  return (
    <main className="fixed inset-0 overflow-hidden select-none" style={{ background: '#aebfce' }}>
      <Canvas frameloop={HOLD ? 'never' : 'always'} shadows="percentage" dpr={Math.min(devicePixelRatio, gfx.sharp[Math.min(step, gfx.sharp.length - 1)])} camera={{ fov: 48, near: 0.08, far: 3200 }} gl={{ antialias: false, powerPreference: 'high-performance', toneMappingExposure: 0.98 }}>
        <Suspense fallback={null}>
          <World spec={spec} setup={setup} going={going} seat={seat} calm={calm} hud={hud} sound={sound} air={air} gfx={gfx} glass={glass} smear={smear} shafts={shafts} onSky={onSky} onHour={onHour} onLit={onLit} onRadio={onRadio} onSeat={onSeat} onGarage={onGarage} around={around} />
          {ready && <PerformanceMonitor bounds={() => [50, 200]} onDecline={() => setStep((s) => Math.min(s + 1, gfx.sharp.length - 1))} />}
          {meter && <Meter to={fps} />}
        </Suspense>
        <EffectComposer multisampling={smooth}>
          {!gfx.ao ? <></> : <N8AO ref={plain} halfRes aoRadius={seat === 'driver' ? 0.35 : 1.6} distanceFalloff={1} intensity={seat === 'driver' ? 1.4 : 2.6} quality="medium" />}
          {seat === 'driver' && (air.sky === 'rain' || air.sky === 'snow') ? <primitive object={glass} /> : <></>}
          {gfx.shafts ? <primitive object={shafts} /> : <></>}
          {gfx.blur && !calm ? <primitive object={smear} /> : <></>}
          <Bloom mipmapBlur intensity={0.4} luminanceThreshold={1.1} luminanceSmoothing={0.5} radius={0.72} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <primitive object={grade} />
          <Vignette offset={0.25} darkness={0.45} />
        </EffectComposer>
      </Canvas>
      <div className="pointer-events-none absolute inset-0 bg-ink transition-opacity" style={{ opacity: dim ? 1 : 0, transitionDuration: `${DARK - 20}ms` }} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5 text-[15px] font-medium text-white [text-shadow:0_1px_10px_rgb(0_0_0/0.6)] md:px-8">
        <a href="./drive.html" className="flex min-h-11 items-center underline-offset-4 hover:underline">Exit to the island</a>
        {going && touch && <button type="button" aria-expanded={menu} onClick={(e) => { setMenu(!menu); e.currentTarget.blur() }} className={link}>{menu ? 'Close' : 'Menu'}</button>}
        {going && (!touch || menu) && <div className={touch ? 'absolute top-16 right-5 z-10 grid min-w-44 justify-items-start rounded-lg bg-ink/85 px-5 py-3' : 'flex gap-6'}>
          <button type="button" onClick={(e) => { onGarage(); setMenu(false); e.currentTarget.blur() }} className={link}>Garage</button>
          <button type="button" onClick={(e) => { onSky(); e.currentTarget.blur() }} className={link}><span className={touch ? '' : 'sr-only'}>Weather: </span>{SKIES[air.sky]}</button>
          <button type="button" onClick={(e) => { onHour(); e.currentTarget.blur() }} className={link}><span className={touch ? '' : 'sr-only'}>Time: </span>{HOURS[air.hour]}</button>
          <button type="button" onClick={(e) => { onSeat(); setMenu(false); e.currentTarget.blur() }} className={link}>{seat === 'chase' ? 'Driver’s seat' : 'Outside view'}</button>
          <button type="button" onClick={(e) => { onLevel(); e.currentTarget.blur() }} className={link}><span className={touch ? '' : 'max-lg:sr-only'}>Graphics: </span>{gfx.label}</button>
          <button type="button" onClick={(e) => { setHeard(!heard); e.currentTarget.blur() }} className={link}>Sound {heard ? 'on' : 'off'}</button>
        </div>}
      </div>
      {going && touch && !garage && <Thumbs />}
      {going && (!touch || menu) && <div className={touch ? 'absolute inset-x-0 top-20 z-10 h-0' : 'max-xl:absolute max-xl:inset-x-0 max-xl:top-14 max-xl:h-0 xl:contents max-xl:[&>div]:top-4!'}><RadioBar radio={radio} state={tuned} touch={touch} /></div>}
      {meter && <span ref={fps} className="absolute top-20 left-8 rounded bg-ink/70 px-3 py-2 text-sm text-white tabular-nums" />}
      {going && <Hud ref={hud} live={live[seat] && !garage} touch={touch} />}
      {garage && <Garage setup={setup} set={change} onClose={() => setGarage(false)} />}
      <p role="status" className="pointer-events-none absolute inset-x-0 top-1/4 text-center text-2xl font-semibold text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.6)]">{said}</p>
      {!going && (
        <div className="absolute inset-x-5 bottom-5 max-h-[calc(100%-2.5rem)] overflow-y-auto rounded-lg bg-white p-6 md:inset-x-auto md:bottom-8 md:left-8 md:w-[23rem] md:p-8 [@media(max-height:480px)]:bottom-5 [@media(max-height:480px)]:w-[27rem] [@media(max-height:480px)]:p-5">
          <h1 className="title text-4xl [@media(max-height:480px)]:text-2xl">Drive the {CAR}</h1>
          <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-2 text-[15px] [@media(max-height:480px)]:mt-3 [@media(max-height:480px)]:gap-y-0.5">{(touch ? PADS : KEYS).map(([what, key]) => <div key={what} className="contents"><dt className="text-muted">{what}</dt><dd className="font-medium">{key}</dd></div>)}</dl>
          <button type="button" disabled={!ready} onClick={start} className="btn mt-7 w-full [@media(max-height:480px)]:mt-3 disabled:cursor-default disabled:opacity-60">{ready ? 'Start driving' : `Loading ${Math.round(progress)}%`}</button>
          <p className="mt-4 text-[13px] text-muted">City cars by <a className="underline underline-offset-2" href="https://3dcity.live" target="_blank" rel="noreferrer">Michael van Bonn, 3dcity.live</a>, <a className="underline underline-offset-2" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
        </div>
      )}
    </main>
  )
}
