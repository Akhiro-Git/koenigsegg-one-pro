import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three/webgpu'
import { CAR } from '../brand'
import { ACCENTS, DEFAULT_SPEC, PAINTS, WHEELS, type Spec } from '../car/options'
import { keepSound, savedSound, savedSpec } from '../drive/door'
import { driveSound } from '../drive/engine'
import { hear } from './speakers'
import { watchKeys } from '../drive/keys'
import { canFill, fill, useFull } from './fullscreen'
import { grabView, settleView, view, watchView } from '../drive/view'
import { CENTRE, LIMIT, makeCar, TOP, type CarState, type Input, type Setup } from '../sim/chassis'
import { keepSetup, savedSetup } from '../sim/Garage'
import { watchPads } from '../sim/pad'
import { Thumbs } from '../sim/Thumbs'
import { askTilt, keepTilt, savedTilt, Tilt } from './Tilt'
import { burn, crackle, ignite } from './flame'
import { Controls, First } from './Controls'
import { Garage } from './Garage'
import { makeHorn, type Horn } from './horn'
import { inside } from './inside'
import { keepLook, savedLook, type Look } from './look'
import { Menu } from './Menu'
import { BY_HAND, GL, keepLevel, LEVEL, LIGHT, loading, PHONE, SLOW, thrift, type Level } from './level'
import { Music, musicKey } from './Music'
import { P } from './phone'
import { aimShot, openShot, Photo } from './Photo'
import { rolling } from './roll'
import { buildStage } from './stage'
import { ears } from './traffic'
import { after, HOUR, SKY, type Air } from './weather'
import { nearestRoad } from './rescue'
import { solid, type Thing } from './solid'
import { COUNT, fromShop, ground, guide, inShop, marks, onRoad, RAMPS, road, SHOP, START, VIEW } from './world'

type Stage = Awaited<ReturnType<typeof buildStage>>
const q = new URLSearchParams(location.search), HOLD = q.has('hold')
/** How sharp the picture is drawn before it is enlarged. */
const LEVELS: Record<Level, { label: string; scale: number }> = PHONE ? { high: { label: 'High', scale: 0.8 }, medium: { label: 'Medium', scale: 0.62 }, low: { label: 'Low', scale: 0.46 } } : { high: { label: 'High', scale: 0.8 }, medium: { label: 'Medium', scale: 0.65 }, low: { label: 'Low', scale: 0.54 } }
const lower = (l: Level): Level => (l === 'high' ? 'medium' : 'low'), next = (l: Level): Level => (l === 'low' ? 'high' : lower(l))
/** On a computer Low has simpler shapes, so the page loads anew to get there or back. The car then stands where it was. */
const anew = (l: Level) => !PHONE && !GL && (l === 'low') !== LIGHT, PLACE = 'hyper-place'
type Place = { x: number; z: number; yaw: number; air: Air; seat: 'chase' | 'driver' }
const place = ((): Place | null => { try { const v = sessionStorage.getItem(PLACE); sessionStorage.removeItem(PLACE); return v && !q.has('hold') ? (JSON.parse(v) as Place) : null } catch { return null } })()
/** A phone that runs out of memory closes the page without a word. The note that loading had begun is then still there the next time. */
const NOTE = 'phone-loading', note = (on: boolean) => { loading(on); if (PHONE) try { if (on) sessionStorage.setItem(NOTE, '1'); else sessionStorage.removeItem(NOTE) } catch { /* then nothing is noticed */ } }
const gaveUp = () => { try { return PHONE && sessionStorage.getItem(NOTE) === '1' } catch { return false } }
/** The two keys, or buttons on a phone, that tip the car while it flies. */
const tip = { up: false, down: false }
/** Keys of the game that would do something in the browser together with Ctrl, such as Ctrl + S or Ctrl + R. Ctrl + W, T and N the browser keeps to itself. */
const OURS = /^(Key[WASDEHPBOGFLCRNTMK]|Arrow\w+|Space)$/
const PARKED: Input = { gas: 0, brake: 0, steer: 0, hand: false }, ease = (k: number, dt: number) => 1 - Math.exp(-k * dt)
const REV = LIMIT / (60 / (2 * Math.PI)), EYE = new THREE.Vector3(0.345, 0.905, -0.12)
const link = 'min-h-11 cursor-pointer underline-offset-4 hover:underline'

/** The colours from the website: in the address, or remembered in this tab. */
function chosen(): Spec {
  const spec = savedSpec()
  for (const [key, set] of [['paint', PAINTS], ['accent', ACCENTS], ['wheel', WHEELS]] as const) {
    const v = q.get(key)
    if (v && Object.hasOwn(set, v)) Object.assign(spec, { [key]: v })
    else if (!Object.hasOwn(set, spec[key as keyof Spec])) Object.assign(spec, { [key]: DEFAULT_SPEC[key as keyof Spec] })
  }
  return spec
}

const MODELS = [
  ['Koenigsegg One Pro', 'Allay Design', 'koenigsegg-one-pro-26d50f742f3241f5a36081d93205c764'],
  ['Toyota Supra', 'Blue3D', 'toyota-supra-694c9f59f7494c0eae747828562a6a55'],
  ['Dodge Challenger 1970', 'Artem P', 'dodge-challenger-1970-915d29c2e6af4ef8a48a93337835f3c8'],
  ['Audi e-tron GT', 'gbarzu', 'audi-e-tron-gt-made-with-blender-a48a8c4ac4474c47b8ddf5bba754db40'],
  ['Porsche 911', 'Lionsharp Studios', 'none-8568d9d14a994b9cae59499f0dbed21e'],
  ['Mercedes AMG GT', 'Yan Carvalho', 'none-661dcab94455463784651a3ebc63cfb9'], ['Range Rover Sport', 'diw3d', 'none-d1fe581b3baf4af89275e9aa9a1392e2'],
]
function Credits() {
  const a = 'underline underline-offset-2', out = { target: '_blank', rel: 'noreferrer', className: a }
  return <details className="mt-5 text-[13px] text-muted">
    <summary className="cursor-pointer">Credits</summary>
    <div className="mt-2 max-h-40 space-y-2 overflow-y-auto leading-relaxed">
      <p>An unofficial fan project, not connected to any car maker.</p>
      <p>Cars, simplified and repainted, <a href="https://creativecommons.org/licenses/by/4.0/" {...out}>CC BY 4.0</a>: {MODELS.map(([what, who, at], i) => <span key={at}>{i ? ', ' : ''}<a href={`https://sketchfab.com/3d-models/${at}`} {...out}>{what}</a> by {who}</span>)}.</p>
      <p>Engine sound from recordings of other cars, cut and mixed: <a href="https://freesound.org/s/73748/" {...out}>Aston Martin DB9</a> by tall.alex (<a href="https://creativecommons.org/licenses/by/3.0/" {...out}>CC BY 3.0</a>), <a href="https://freesound.org/s/457733/" {...out}>Audi R8</a> by Jonas_Jocys (CC BY 4.0) and <a href="https://freesound.org/s/564373/" {...out}>a start-up</a> by JaimeLopes (CC0).</p>
      <p>Horns from recordings, all CC0: <a href="https://freesound.org/s/569613/" {...out}>car</a> by wanaki, <a href="https://freesound.org/s/505322/" {...out}>sports car</a> by marcelweiss, <a href="https://freesound.org/s/174819/" {...out}>truck</a> by goose278 and <a href="https://freesound.org/s/378351/" {...out}>scooter</a> by 13FPanska_Mikova_Adela.</p>
      <p>Trees, ground, skies and furniture: <a href="https://polyhaven.com" {...out}>Poly Haven</a>, CC0. The moon: <a href="https://svs.gsfc.nasa.gov/4720" {...out}>NASA’s Scientific Visualization Studio</a>.</p>
    </div>
  </details>
}

/** A line at the end of the map: it slides in, stays long enough to read, and fades. */
function Quip({ text }: { text: string }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => { const time = 2800 + text.length * 55; el.current?.animate([{ opacity: 0, transform: 'translateX(-0.6em)', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }, { opacity: 1, transform: 'none', offset: 380 / time }, { opacity: 1, transform: 'none', offset: 0.9 }, { opacity: 0, transform: 'none' }], { duration: time, fill: 'both' }) }, [text])
  return <span ref={el} className={`quip inline-block max-w-[19em] ${PHONE ? 'text-4xl' : 'text-6xl'} leading-[1.02] text-balance`}>{text}</span>
}

function Map({ to }: { to: React.RefObject<SVGCircleElement | null> }) {
  return <svg viewBox="-190 -620 1520 1160" className={PHONE ? 'pointer-events-none absolute top-[calc(4rem+env(safe-area-inset-top))] left-[max(1rem,env(safe-area-inset-left))] h-20 opacity-90 drop-shadow' : 'absolute top-20 right-8 h-44 overflow-visible opacity-90 drop-shadow'} aria-hidden="true"><path d={`M${marks.filter((_, i) => i < COUNT && i % 6 === 0).map((m) => `${-m.x + 660} ${-m.z - 60}`).join('L')}ZM${marks.filter((_, i) => i >= COUNT && (i % 6 === 0 || i === marks.length - 1)).map((m) => `${-m.x + 660} ${-m.z - 60}`).join('L')}`} fill="none" stroke="#fff" strokeWidth="16" strokeLinejoin="round" />{RAMPS.map((q) => <path key={q.x} d={`M${-q.x + 660} ${-q.z - 60 - 27}l25 44h-50z`} fill="#fff" stroke="#111" strokeWidth="6" />)}{[[SHOP, 'Workshop', 1], [VIEW, 'View', -1]].map(([at, name, side]) => { const { x, z } = at as { x: number; z: number }; return <g key={name as string}><rect x={-x + 660 - 26} y={-z - 60 - 26} width="52" height="52" rx="8" fill="#fff" stroke="#111" strokeWidth="8" />{!PHONE && <text x={-x + 660 + 44 * (side as number)} textAnchor={side === 1 ? 'start' : 'end'} y={-z - 60 + 30} fill="#fff" fontSize="88" fontWeight="600">{name as string}</text>}</g> })}<circle ref={to} r="30" fill="#b9ff2e" stroke="#111" strokeWidth="8" /></svg>
}

/** How far the loading is. The bar is moved by the graphics card, so it glides on while the page is busy. */
function Loading({ what, done }: { what: string; done: number }) {
  return <div className="pb-1.5">
    <p className="flex justify-between text-[15px]"><span className="text-muted">{what}</span><span className="font-medium tabular-nums">{Math.round(done * 100)}%</span></p>
    <div role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)} className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/12"><div className="h-full w-full origin-left rounded-full bg-ink transition-transform duration-300 ease-out" style={{ transform: `scaleX(${done})` }} /></div>
  </div>
}

export function Drive() {
  const box = useRef<HTMLDivElement>(null), [load, setLoad] = useState({ what: 'Loading', done: 0.02 }), [ready, setReady] = useState(false), [failed, setFailed] = useState(''), [crashed, setCrashed] = useState(gaveUp), [going, setGoing] = useState(false), [quip, setQuip] = useState({ text: '', n: 0 }), [heard, setHeard] = useState(savedSound), [meter, setMeter] = useState(q.has('fps')), [level, setLevel] = useState<Level>(LEVEL), [air, setAir] = useState<Air>(() => { if (place) return { ...place.air, sky: place.air.sky in SKY ? place.air.sky : 'clear' }; const s = q.get('sky'), h = q.get('hour'); return { sky: s && Object.hasOwn(SKY, s) ? (s as Air['sky']) : 'clear', hour: h && Object.hasOwn(HOUR, h) ? (h as Air['hour']) : 'day' } }), [seat, setSeat] = useState<'chase' | 'driver'>(place?.seat ?? (q.get('seat') === 'driver' ? 'driver' : 'chase'))
  const stage = useRef<Stage>(null), live = useRef({ going, seat, level, air, photo: false, garage: false, music: false, help: false, horn: 'sport' as Horn }), speed = useRef<HTMLSpanElement>(null), gear = useRef<HTMLSpanElement>(null), revs = useRef<HTMLDivElement>(null), fps = useRef<HTMLSpanElement>(null), dot = useRef<SVGCircleElement>(null)
  const ctx = useRef<AudioContext>(null), sound = useRef<ReturnType<typeof driveSound>>(null), reset = useRef(() => {}), chosenLevel = useRef(BY_HAND), later = useRef(0), kept = useRef<Level>(LEVEL)
  const [look, setLook] = useState<Look>(() => savedLook(chosen())), [tyre, setTyre] = useState(() => savedSetup().tyre), [garage, setGarage] = useState(false), [photo, setPhoto] = useState(false), [music, setMusic] = useState(false), [help, setHelp] = useState(false), [tilt, setTilt] = useState(savedTilt)
  const full = useFull()
  const horn = useRef<ReturnType<typeof makeHorn>>(null), honking = useRef(false), tipper = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement>(null), sider = useRef<HTMLButtonElement>(null), height = useRef<HTMLParagraphElement>(null), game = useRef<ReturnType<typeof play>>(null), grab = useRef<(() => void) | null>(null)
  live.current = { going, seat, level, air, photo, garage, music, help, horn: look.horn }

  /** Whether something is open that is used with the pointer. */
  const panel = () => live.current.music || live.current.help || live.current.garage || live.current.photo
  useEffect(() => {
    if (crashed) return
    note(true)
    const el = box.current!, canvas = document.createElement('canvas')
    canvas.style.cssText = 'width:100%;height:100%;display:block;opacity:0;transition:opacity 0.7s ease-out'
    el.append(canvas)
    const leave = () => note(false)
    addEventListener('pagehide', leave)
    let stop = false, raf = 0, off = () => {}
    buildStage(canvas, (what, done) => setLoad((l) => ({ what, done: Math.max(l.done, done) })), { scale: Number(q.get('scale')) || LEVELS[live.current.level].scale * (live.current.level === 'low' && thrift.now ? 0.76 : 1), taa: !q.has('notaa'), gi: P.bounce && !q.has('nogi'), clouds: Number(q.get('clouds')) || undefined, air: live.current.air }).then(async (s) => {
      if (stop) { s.renderer.dispose(); return }
      const lost = () => { if (stop) return; s.renderer.setAnimationLoop(null); setGoing(false); if (!chosenLevel.current) keepLevel(lower(live.current.level), false); setFailed(`The ${PHONE ? 'phone' : 'computer'} stopped the graphics, perhaps because the memory ran out. Reload the page to drive on.`) }
      ;(s.renderer.backend as unknown as { device?: GPUDevice }).device?.lost.then((why) => { if (why.reason !== 'destroyed') lost() })
      canvas.addEventListener('webglcontextlost', lost)
      stage.current = s; s.car.dress(savedLook(chosen())); s.car.tyre(savedSetup().tyre)
      const fit = () => s.size(innerWidth, innerHeight, Math.min(devicePixelRatio, P.dots) * (live.current.level === 'low' && !live.current.photo && thrift.now > 1 ? 0.75 : 1))
      refit.current = fit
      fit(); addEventListener('resize', fit)
      const g = play(s, (text) => setQuip((q) => ({ text, n: q.n + 1 })), setGarage, () => setSeat('chase')), keys = watchKeys(() => { if (!live.current.photo) g.back() }, () => setAir((a) => ({ ...a, hour: after(HOUR, a.hour) })), () => setAir((a) => ({ ...a, sky: after(SKY, a.sky) })), () => { if (live.current.going && !live.current.photo && !musicKey('toggle')) { setHelp(false); setMusic((v) => !v) } }, () => live.current.going), pad = watchPads((w) => { if (w === 'back') g.back(); if (w === 'horn') { ears.horn = 0.5; if (ctx.current?.state === 'running') horn.current?.toot(live.current.horn) } if (w === 'radio') musicKey('toggle'); if (w === 'seat') setSeat((v) => (v === 'chase' ? 'driver' : 'chase')) }), unwatch = watchView(el, () => !PHONE && live.current.going && !panel())
      reset.current = g.back; game.current = g; let clock = 0, lag = 0
      off = () => { removeEventListener('resize', fit); keys.stop(); pad.stop(); unwatch(); cancelAnimationFrame(raf); s.renderer.setAnimationLoop(null); s.renderer.dispose() }
      let last = performance.now(), n = 0, from = last, worst = 0, slow = 0, settled = false, best = 0, good = 0, up = LEVEL !== 'low', tried: { pace: number; sum: number; n: number; undo: () => void } | null = null
      const frame = (dt: number, t: number) => {
        const l = live.current
        // in photo mode the world stands still and only the camera moves
        if (l.photo) { lag = t - clock; g.still(dt); g.listen(); s.draw(clock, true); grab.current?.(); grab.current = null; return }
        clock = t - lag; if (honking.current) ears.horn = 0.3
        const k = l.going ? keys.read() : PARKED, p = l.going ? pad.read(dt) : null, how: Input = p && !(k.gas || k.brake || k.steer || k.hand) ? p : k, lean = l.going ? Number(tip.up) - Number(tip.down) : 0
        g.step(lean ? { ...how, tilt: lean } : how, dt, l.seat, sound.current); g.listen()
        if (tipper.current) tipper.current.hidden = !g.aloft
        if (height.current) { const h = g.high, text = h > 0 ? `${h < 9.95 ? h.toFixed(1) : Math.round(h)} m` : ''; if (text && height.current.textContent !== text) height.current.textContent = text; height.current.style.opacity = text ? '1' : '0' }
        if (opener.current) { const b = opener.current, words = g.lid.want ? 'Close' : 'Open engine'; b.hidden = !(g.lid.want || g.rest > 0.5) || g.flank.want; if (b.textContent !== words) b.textContent = words }
        if (sider.current) { const b = sider.current, words = g.flank.want ? 'Close doors' : 'Open doors'; b.hidden = !(g.flank.want || g.rest > 0.5) || g.lid.want; if (b.textContent !== words) b.textContent = words }
        const c = g.c
        if (speed.current) speed.current.textContent = String(Math.round(Math.abs(c.speed) * 3.6))
        if (gear.current) gear.current.textContent = c.gear < 0 ? 'R' : String(c.gear)
        if (revs.current) revs.current.style.transform = `scaleX(${Math.min(1, c.revs / REV).toFixed(3)})`
        dot.current?.setAttribute('cx', String(-c.p[0] + 660)); dot.current?.setAttribute('cy', String(-c.p[2] - 60))
        s.draw(clock)
      }
      // the bar is only full when the first pictures are through as well: they used to stop the page for seconds
      let warm = 0
      await s.warm(() => frame(1 / 60, (warm += 1 / 60)))
      if (stop) return
      note(false); if (place) g.put(makeCar(place.x, place.z, place.yaw, ground)); else g.cut = true; last = from = performance.now()
      Object.assign(window, { stage: s, game: g, frame, land: { onRoad, marks, ground } })
      canvas.style.opacity = '1'
      if (!HOLD) s.renderer.setAnimationLoop(() => {
        const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000)
        n++; worst = Math.max(worst, t - last); last = t
        frame(dt, t / 1000)
        if (t - from > 1000) { const text = `${Math.round((n * 1000) / (t - from))} frames a second, slowest ${Math.round(worst)} ms, ${(s.renderer.info.render.triangles / 1e6).toFixed(1)} M triangles, ${innerWidth} × ${innerHeight}`; if (fps.current) fps.current.textContent = text; Object.assign(window, { fpsText: text }); 
          // a machine that can't keep up gets a less sharp picture, unless a level was chosen by hand
          const pace = (n * 1000) / (t - from)
          slow = live.current.going && !live.current.photo && !document.hidden && pace < 38 && !settled ? slow + 1 : 0
          if (slow > 0) best = slow === 1 ? pace : Math.max(best, pace)
          // when a step down brought nothing, the pictures are held back by something else, such as a battery saver, and the sharper one returns
          if (tried && live.current.going && !live.current.photo && !document.hidden) { tried.sum += pace; if (++tried.n === 5) { if (tried.sum / 5 < tried.pace * 1.08) { settled = true; tried.undo() } tried = null; slow = 0 } }
          if (slow > 3 && live.current.level === 'low' && thrift.now < 2) { const was = thrift.now; slow = -9; spare.current(was + 1); tried = { pace: best, sum: 0, n: 0, undo: () => spare.current(was) } }
          else if (slow > 3 && live.current.level !== 'low' && !chosenLevel.current) { const was = live.current.level; slow = -9; setLevel(lower); tried = { pace: best, sum: 0, n: 0, undo: () => { if (!chosenLevel.current) setLevel(was) } } } // simpler shapes come with the next visit, so that nobody is stopped on the road
          // without WebGPU nobody can ask how fast the graphics card is, so the picture gets sharper by itself once, if it runs smoothly
          if (GL && !PHONE && !SLOW && !up && !thrift.now && live.current.level === 'low' && !chosenLevel.current && live.current.going && !live.current.photo && !document.hidden) { good = pace > 56 ? good + 1 : 0; if (good === 12) { up = true; setLevel('medium') } }
          n = 0; worst = 0; from = t }
      })
      setLoad({ what: 'Ready', done: 1 }); setTimeout(() => setReady(true), 350)
      Object.assign(window, { ready: true })
    }).catch((e: Error) => { note(false); console.error(e); setFailed(e.message === 'no-webgpu' ? `This browser can’t use the graphics chip: it offers neither WebGPU nor WebGL 2. ${PHONE ? 'Updating Chrome or Safari' : 'Updating the browser, or turning on graphics acceleration in its settings,'} may help.` : `The road could not be loaded. Reload the page to try again. If it happens again, this helps to find out why: ${String(e.message ?? e).slice(0, 140)}`); Object.assign(window, { failed: String(e?.stack ?? e) }) })
    return () => { stop = true; removeEventListener('pagehide', leave); off(); canvas.remove() }
  }, [crashed])

  const refit = useRef(() => {}), sharpness = useRef(() => {}), spare = useRef((_n: number) => {})
  sharpness.current = () => { if (!stage.current) return; const own = LEVELS[level].scale * (level === 'low' && thrift.now ? 0.76 : 1); refit.current(); stage.current.post.sharpen(photo ? Math.min(1, LEVELS[level].scale * (PHONE ? 1.2 : 1.5)) : own); stage.current.cut() }
  spare.current = (n) => { thrift.keep(n); sharpness.current() }
  useEffect(() => sharpness.current(), [level, photo])
  /** The next level, by hand. A page that has to load anew waits a moment, in case the person is only passing by. */
  const change = useRef(() => {})
  change.current = () => {
    const l = next(level)
    chosenLevel.current = true; thrift.keep(0); setLevel(l); if (!q.has('graphics')) keepLevel(l, true); clearTimeout(later.current)
    if (anew(l)) later.current = window.setTimeout(() => {
      const c = (window as unknown as { game?: { c: { p: number[]; yaw: number } } }).game?.c, { air, seat } = live.current
      try { if (c) sessionStorage.setItem(PLACE, JSON.stringify({ x: c.p[0], z: c.p[2], yaw: c.yaw, air, seat } satisfies Place)) } catch { /* then the car starts at the beginning */ }
      const to = new URL(location.href); to.searchParams.delete('graphics'); keepLevel(l, true); location.replace(to)
    }, 1400)
  }
  useEffect(() => { if (level !== kept.current) { kept.current = level; if (!chosenLevel.current) keepLevel(level, false) } }, [level])
  useEffect(() => { stage.current?.change(air) }, [air])
  useEffect(() => { Object.assign(view, { az: 0, el: 0, zoom: 1 }); stage.current?.cut() }, [seat])
  useEffect(() => {
    keepSound(heard)
    const hush = () => { sound.current?.volume(heard ? 1 : 0); if (document.hidden || !heard || photo) ctx.current?.suspend(); else ctx.current?.resume() }
    hush(); document.addEventListener('visibilitychange', hush)
    return () => document.removeEventListener('visibilitychange', hush)
  }, [going, heard, photo])
  useEffect(() => {
    let ctrl = false
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Control') ctrl = true
      if (e.metaKey || e.altKey || live.current.photo) return
      if (e.ctrlKey && e.key !== 'Control' && live.current.going && OURS.test(e.code) && !(e.target as HTMLElement).closest?.('input, textarea')) e.preventDefault()
      if (e.repeat) return
      if (e.key === 'Control') tip.up = true
      if (e.key === 'Shift') tip.down = true
      if (e.ctrlKey) { if (e.code === 'KeyE') tip.up = true; return }
      if (e.code === 'KeyH') honk.current(true)
      if (e.code === 'KeyE') tip.up = true
      if (e.code === 'KeyP') picture.current()
      if (e.code === 'KeyB') musicKey('next')
      if (e.code === 'KeyO' && live.current.going) game.current?.hood()
      if (e.code === 'KeyG' && live.current.going) game.current?.sides()
      if (e.code === 'KeyK') keys.current()
      if (e.code === 'Escape' && live.current.garage) game.current?.leave()
      else if (e.code === 'Escape') setHelp(false)
      if (e.code === 'KeyF') setMeter((v) => !v)
      if (e.code === 'KeyL') change.current()
      if (e.code === 'KeyC') setSeat((v) => (v === 'chase' ? 'driver' : 'chase'))
    }
    const quiet = (e?: Event) => { if (!e || e.type === 'blur' || (e as KeyboardEvent).code === 'KeyH') honk.current(false); const k = e as KeyboardEvent | undefined; if (k?.type !== 'keyup' || k.key === 'Control') ctrl = false; if (k?.type !== 'keyup' || k.code === 'KeyE' || k.key === 'Control') tip.up = false; if (k?.type !== 'keyup' || k.key === 'Shift') tip.down = false }
    // W is the gas, so Ctrl + W can happen by accident, and no page may stop it from closing the tab. The browser is asked to check first.
    const stay = (e: BeforeUnloadEvent) => { if (!ctrl || !live.current.going) return; e.preventDefault(); e.returnValue = true; setTimeout(() => dispatchEvent(new Event('blur'))) }
    addEventListener('keydown', f); addEventListener('keyup', quiet); addEventListener('blur', quiet); addEventListener('beforeunload', stay)
    return () => { removeEventListener('keydown', f); removeEventListener('keyup', quiet); removeEventListener('blur', quiet); removeEventListener('beforeunload', stay) }
  }, [])
  /** The horn, for as long as it is held. */
  const honk = useRef((_on: boolean) => {})
  honk.current = (on) => { if (on === honking.current || (on && !going)) return; honking.current = on; if (!on) horn.current?.end(); else if (ctx.current?.state === 'running') horn.current?.begin(look.horn) }
  const picture = useRef(() => {})
  picture.current = () => { const s = stage.current; if (!s || !going || photo) return; honk.current(false); openShot(s.camera, s.car.group); setMusic(false); setHelp(false); setPhoto(true) }
  const back = () => setPhoto(false)
  const lookNow = useRef(look), paint = (part: Partial<Look>) => { const l = (lookNow.current = { ...lookNow.current, ...part }); setLook(l); keepLook(l, chosen()); stage.current?.car.dress(l); if (game.current) game.current.show = part.stripe || part.rim || part.wheel ? 7 : 0 }
  const fit = (t: typeof tyre) => { setTyre(t); stage.current?.car.tyre(t); if (game.current) { game.current.show = 7; for (const w of game.current.c.wheels) w.angle = 0; game.current.setup.tyre = t; keepSetup(game.current.setup) } }
  // the workshop needs the pointer, and the camera goes round the car there
  const inShop = useRef(false)
  useEffect(() => {
    if (garage) { inShop.current = true; setMusic(false); setHelp(false); Object.assign(view, { az: 0, el: 0, zoom: 1, idle: 0 }) }
    else if (inShop.current) { inShop.current = false; Object.assign(view, { az: 0, el: 0, zoom: 1 }) }
    stage.current?.cut()
  }, [garage])
  // a line that was read before should not come back with the other displays
  useEffect(() => { if (garage || photo) setQuip((q) => ({ ...q, text: '' })) }, [garage, photo])
  const canvas = useCallback(() => box.current?.querySelector('canvas') ?? null, []), sharp = useCallback((then: () => void) => { grab.current = then }, []), showMusic = useCallback(() => { setHelp(false); setMusic(true) }, [])
  // both panels are in the same corner
  const songs = () => { setHelp(false); setMusic((v) => !v) }, keys = useRef(() => {})
  keys.current = () => { if (going && !garage) { setMusic(false); setHelp((v) => !v) } }
  // a panel needs the pointer, however it was opened. Once the last one is closed the mouse turns the view again
  const pointed = useRef(false)
  useEffect(() => {
    const open = music || help || garage || photo, free = () => { if (open && document.pointerLockElement) document.exitPointerLock() }
    free()
    if (!open && pointed.current && going && !PHONE) grabView(box.current!)
    pointed.current = open
    // the browser may only just be handing the pointer over
    document.addEventListener('pointerlockchange', free)
    return () => document.removeEventListener('pointerlockchange', free)
  }, [music, help, garage, photo, going])
  /** Tilting needs the phone's motion sensor. Without it the buttons come back, so that nobody stands on the road without a steering wheel. */
  const wheel = () => {
    void askTilt().then((ok) => { if (!ok) { setTilt(false); setQuip((q) => ({ text: 'No motion sensor, so here are the buttons.', n: q.n + 1 })) } })
  }
  const swap = (on: boolean) => { keepTilt(on); setTilt(on); if (on && going) { wheel(); hold() } else if (!on) screen.orientation?.unlock?.() }
  // a picture that turns round while somebody steers would be no fun. Only possible in full screen, and not on an iPhone
  const hold = () => { try { void (screen.orientation as unknown as { lock?: (t: string) => Promise<void> })?.lock?.(screen.orientation.type).catch(() => {}) } catch { /* then it may turn */ } }
  const start = () => { if (PHONE && tilt) wheel(); ctx.current ??= new AudioContext(); sound.current ??= driveSound(ctx.current, '../hyper/start'); sound.current.volume(heard ? 1 : 0); sound.current.start(); horn.current ??= makeHorn(ctx.current); void horn.current.load(look.horn).catch(() => {}); (window as unknown as { game?: { light(): void } }).game?.light(); setGoing(true); if (!PHONE) grabView(box.current!); if (PHONE) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => { if (tilt) hold() }, () => {}) }

  return (
    <main className="touch-manipulation fixed inset-0 overflow-hidden bg-[#15171a] select-none">
      <div ref={box} className="absolute inset-0" />
      {!photo && <div className={`absolute inset-x-0 top-0 flex items-center justify-between text-[15px] font-medium text-white [text-shadow:0_1px_10px_rgb(0_0_0/0.6)] ${PHONE ? 'z-10 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]' : 'p-5 md:px-8'}`}>
        <a href="./#configure" className="flex min-h-11 items-center underline-offset-4 hover:underline">{PHONE && going ? <span aria-label="Back to the website">Back</span> : 'Back to the website'}</a>
        {going && PHONE && <Menu choices={[
          { what: seat === 'chase' ? 'Driver’s seat' : 'Outside view', do: () => setSeat(seat === 'chase' ? 'driver' : 'chase'), shut: true },
          { what: 'Photo mode', do: () => picture.current(), shut: true },
          { what: 'Music', do: songs, shut: true },
          { what: 'Steering', now: tilt ? 'Tilt' : 'Buttons', do: () => swap(!tilt) },
          { what: 'Controls', do: () => keys.current(), shut: true },
          { what: 'Weather', now: SKY[air.sky], do: () => setAir({ ...air, sky: after(SKY, air.sky) }) },
          { what: 'Time of day', now: HOUR[air.hour], do: () => setAir({ ...air, hour: after(HOUR, air.hour) }) },
          { what: 'Graphics', now: LEVELS[level].label, do: () => change.current() },
          { what: 'Sound', now: heard ? 'On' : 'Off', do: () => setHeard(!heard) },
          { what: 'Frames a second', now: meter ? 'Shown' : 'Hidden', do: () => setMeter(!meter) },
          { what: 'Back to the road', do: () => reset.current(), shut: true },
        ]} />}
        {going && !PHONE && <div className="flex gap-6">
          <button type="button" className={link} onClick={(e) => { e.currentTarget.blur(); picture.current() }}>Photo mode</button>
          <button type="button" className={link} aria-expanded={music} onClick={(e) => { e.currentTarget.blur(); songs() }}>Music</button>
          <button type="button" className={link} aria-expanded={help} onClick={(e) => { e.currentTarget.blur(); keys.current() }}>Controls</button>
          <button type="button" className={link} onClick={(e) => { setSeat(seat === 'chase' ? 'driver' : 'chase'); e.currentTarget.blur() }}>{seat === 'chase' ? 'Driver’s seat' : 'Outside view'}</button>
          <button type="button" className={link} onClick={(e) => { setAir({ ...air, sky: after(SKY, air.sky) }); e.currentTarget.blur() }}>{SKY[air.sky]}</button>
          <button type="button" className={link} onClick={(e) => { setAir({ ...air, hour: after(HOUR, air.hour) }); e.currentTarget.blur() }}>{HOUR[air.hour]}</button>
          <button type="button" className={link} onClick={(e) => { change.current(); e.currentTarget.blur() }}>Graphics: {LEVELS[level].label}{chosenLevel.current && anew(level) ? ', loading' : ''}</button>
          <button type="button" className={link} onClick={(e) => { setHeard(!heard); e.currentTarget.blur() }}>Sound {heard ? 'on' : 'off'}</button>
          {canFill() && <button type="button" className={link} onClick={(e) => { fill(); e.currentTarget.blur() }}>{full ? 'Exit full screen' : 'Full screen'}</button>}
        </div>}
      </div>}
      {meter && !photo && <span ref={fps} className={`pointer-events-none absolute rounded bg-ink/70 px-3 py-2 text-white tabular-nums ${PHONE ? 'inset-x-0 top-[calc(4.4rem+env(safe-area-inset-top))] mx-auto w-fit max-w-[16rem] text-center text-xs' : 'top-20 left-8 text-sm'}`} />}
      {going && <Music shown={music && !photo} close={() => setMusic(false)} show={showMusic} />}
      {going && help && !photo && !garage && <Controls tilt={tilt} close={() => setHelp(false)} />}
      {going && garage && !photo && <Garage look={look} set={paint} tyre={tyre} fit={fit} toot={(h) => { if (ctx.current?.state === 'running') horn.current?.toot(h) }} leave={() => game.current?.leave()} />}
      {going && photo && <Photo canvas={canvas} sharp={sharp} leave={back} />}
      {going && !photo && !garage && <>
        {(PHONE || !(music || help)) && <Map to={dot} />}
        <p role="status" className="pointer-events-none absolute inset-x-6 top-[17%] text-center">{quip.text && <Quip key={quip.n} text={quip.text} />}</p>
        <p ref={height} aria-hidden style={{ opacity: 0 }} className={`title pointer-events-none absolute inset-x-0 text-center text-white tabular-nums transition-opacity duration-300 [text-shadow:0_1px_12px_rgb(0_0_0/0.5)] ${PHONE ? 'top-[24%] text-4xl' : 'top-[12%] text-7xl'}`} />
        {PHONE && (tilt ? <Tilt /> : <Thumbs />)}
        {PHONE && <div ref={tipper} hidden className="absolute right-5 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+8.75rem)]"><div className="flex gap-3">{(['up', 'down'] as const).map((w) => { const rest = () => { tip[w] = false }; return <button key={w} type="button" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); tip[w] = true }} onPointerUp={rest} onPointerCancel={rest} onLostPointerCapture={rest} className="h-12 w-22 touch-none rounded-2xl bg-ink/45 text-[13px] font-semibold text-white active:bg-ink/75">Nose {w}</button> })}</div></div>}
        {PHONE && <div className="pointer-events-none absolute right-5 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+8.75rem)] flex gap-3 *:pointer-events-auto"><button ref={sider} type="button" hidden onClick={() => game.current?.sides()} className="h-12 rounded-2xl bg-ink/45 px-5 text-[13px] font-semibold text-white active:bg-ink/75">Open doors</button><button ref={opener} type="button" hidden onClick={() => game.current?.hood()} className="h-12 rounded-2xl bg-ink/45 px-5 text-[13px] font-semibold text-white active:bg-ink/75">Open engine</button></div>}
        {PHONE && <button type="button" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); honk.current(true) }} onPointerUp={() => honk.current(false)} onPointerCancel={() => honk.current(false)} onLostPointerCapture={() => honk.current(false)} className="absolute bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+6.75rem)] left-5 h-10 w-22 touch-none rounded-2xl bg-ink/45 text-[13px] font-semibold text-white active:bg-ink/75">Horn</button>}
        <div className={PHONE ? 'pointer-events-none absolute inset-x-0 top-[max(0.4rem,env(safe-area-inset-top))] mx-auto w-40 text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]' : 'absolute right-8 bottom-7 text-right text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]'}>
          <p className={`flex items-baseline ${PHONE ? 'justify-center gap-2' : 'justify-end gap-4'}`}><span ref={gear} className={`title tabular-nums ${PHONE ? 'text-2xl' : 'text-5xl'}`} aria-label="Gear" /><span ref={speed} className={`title min-w-[1.7em] text-right tabular-nums ${PHONE ? 'text-4xl' : 'text-7xl'}`}>0</span><span className={PHONE ? 'text-sm' : 'text-lg'}>km/h</span></p>
          <div className={`overflow-hidden rounded-full bg-black/35 ${PHONE ? 'mt-1 h-1' : 'mt-3 h-1.5 w-72 max-w-[60vw]'}`}><div ref={revs} className="h-full origin-left bg-white" /></div>
        </div>
      </>}
      {!going && (
        <div className={`absolute overflow-y-auto rounded-lg bg-white ${PHONE ? 'inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto max-h-[calc(100dvh-4.5rem)] max-w-[26rem] p-5' : 'inset-x-5 bottom-5 max-h-[calc(100dvh-6rem)] p-6 md:inset-x-auto md:bottom-8 md:left-8 md:w-[23rem] md:p-8'}`}>
          <h1 className={`title ${PHONE ? 'text-3xl' : 'text-4xl'}`}>Drive the {CAR}</h1>
          {failed ? <><p role="alert" className="mt-4 text-[15px]">{failed}</p><a href={`./drive.html${location.search}`} className="mt-4 inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4">Drive the simpler version instead</a></> : crashed ? <><p role="alert" className="mt-4 text-[15px]">Loading stopped last time, perhaps because the phone ran out of memory. Closing other apps and tabs helps.</p><button type="button" onClick={() => setCrashed(false)} className="btn mt-5 w-full">Try again</button><a href={`./drive.html${location.search}`} className="mt-3 inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4">Drive the simpler version instead</a></> : <>
            {SLOW && <p className="mt-4 text-[15px]">This browser draws without the graphics chip, so driving here will be very slow. Turning on graphics acceleration in the browser’s settings helps a lot. <a href={`./drive.html${location.search}`} className="font-medium underline underline-offset-4">Drive the simpler version</a></p>}
            <First tilt={tilt} swap={() => swap(!tilt)} />
            <div className={`${PHONE ? 'mt-5' : 'mt-7'} flex min-h-[52px] flex-col justify-end`}>{ready ? <button type="button" onClick={start} className="btn w-full">Start driving</button> : <Loading {...load} />}</div>
            <Credits />
          </>}
        </div>
      )}
    </main>
  )
}

/** The driving itself: the car on the road, what it hits, and the camera behind it. */
function play(s: Stage, say: (line: string) => void, shop: (open: boolean) => void, outside: () => void) {
  const spot = q.get('spot')?.split(',').map(Number), setup = savedSetup()
  const fresh = () => (spot ? makeCar(spot[0], spot[1], spot[2] ?? 0, ground) : makeCar(START.x - START.dz * 1.9, START.z + START.dx * 1.9, START.yaw, ground))
  /** Lays a car down along the slope, so that it doesn't drop onto its wheels. */
  const level = (c: CarState) => {
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), h = (x: number, z: number) => ground.height(c.p[0] + x * cs + z * sn, c.p[2] + z * cs - x * sn), pitch = -Math.atan2(h(0, 1.4) - h(0, -1.4), 2.8), roll = Math.atan2(h(0.9, 0) - h(-0.9, 0), 1.8)
    c.q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, c.yaw, roll, 'YXZ')).toArray() as CarState['q']
    return c
  }
  const cells = new globalThis.Map<number, { x: number; z: number; r: number }[]>(), key = (x: number, z: number) => Math.floor(x / 12 + 500) * 2000 + Math.floor(z / 12 + 500)
  const rocks = new globalThis.Map<number, { x: number; z: number; r: number }[]>(), into = (to: typeof cells, t: { x: number; z: number; r: number }) => { const k = key(t.x, t.z), l = to.get(k); if (l) l.push(t); else to.set(k, [t]) }
  for (const t of s.trees) if (t.size > 0.3) into(cells, { x: t.x, z: t.z, r: t.r * t.size })
  for (const t of [...s.roadside.solid, ...s.places.solid]) into(rocks, t)
  const g = { c: fresh() as CarState, aim: START.yaw, far: 0, climb: 0, hurt: 0, tail: 0.45, flap: 0, gas: 0, gear: 1, crackle: 0, calm: 9, cut: true, /** After a reset the handbrake holds the car, also on a slope, until somebody drives. */ parked: false, /** Other tyres or wheels were just put on: for so many more seconds the front wheels are turned and the camera is beside one, `close` from 0 to 1. */ show: 0, close: 0, /** On a ramp or in the air. */ aloft: false, /** The height to show, for how long the car has been in the air, the highest so far, and for how long that still stays. */ high: 0, rise: 0, peak: 0, stay: 0, drop: 0, /** How far the snow chains are on, from 0 to 1. The car then also stands higher. */ chain: 0, setup, /** In the workshop: whether the car stands on the ring, was already looked after, and the pedals have been let go since. */ held: false, served: false, free: false, met: false,
    /** The cover over the engine: whether it should be open, how far it is, how close the camera is to it, and from where that looks. */
    lid: { want: false, k: 0, near: 0, a: 1.1, e: 0.6, zoom: 1, was: [0, 0] }, /** For how long the car has been standing. */ rest: 0,
    /** The doors: whether they should be open, how far each one is, and the camera beside the car. */
    flank: { want: false, l: 0, r: 0, near: 0, a: 2, e: 0.24, zoom: 1, was: [0, 0] },
    sides() {
      const d = g.flank
      if (d.want) { close(); return }
      if (Math.abs(g.c.speed) >= 0.5) { say('Stop first, then the doors open'); return }
      if (fetching) return
      shut(); fetching = true; const wait = setTimeout(() => say('Getting the doors ready'), 500)
      // without the fine detail the doors still open
      s.car.trim.prepare().catch(console.error).then(() => {
        clearTimeout(wait); fetching = false; if (d.want || Math.abs(g.c.speed) >= 0.5) return
        d.want = true; d.was = [view.az, view.el]
        // whoever sits in the car stays there
        if (!g.sits && !g.held) { d.a = (Math.sin(view.az) > 0.3 ? -1 : 1) * 2.02; d.e = 0.5; d.zoom = 0.84; Object.assign(view, { az: 0, el: 0, zoom: 0.84 }) }
        if (!PHONE && !shown) { shown = true; say('Press G again to close them') }
      })
    }, /** In the driver's seat. */ sits: false,
    hood() {
      const l = g.lid, still = () => Math.abs(g.c.speed) < 0.5
      if (l.want) { shut(); return }
      if (!still()) { say('Stop first, then the cover opens'); return }
      if (loading) return
      close(); loading = true; const wait = setTimeout(() => say('Getting the engine ready'), 500)
      s.car.bay.prepare().then(() => { if (l.want || !still()) return; const side = Math.sin(view.az) > 0.3 ? -1 : 1; l.want = true; l.a = 1.12 * side; l.e = 0.66; l.zoom = 1; l.was = [view.az, view.el]; Object.assign(view, { az: 0, el: 0, zoom: 1 }); outside(); if (!PHONE && !told) { told = true; say('Press O again to close it') } }, (e) => { console.error(e); say('The engine could not be loaded') }).finally(() => { clearTimeout(wait); loading = false })
    },
    leave() { if (g.held) { g.held = false; g.show = 0; shop(false) } },
    /** A picture in photo mode: nothing moves, only the camera. */
    still(dt: number) { s.car.move(g.c, g.chain); s.car.doors.set(g.flank.l, g.flank.r); s.car.trim.set(Math.max(g.flank.l, g.flank.r), false); inside.update(s.renderer, s.probe.scene, s.car.group, g.c, setup, false); s.post.exposure.value += (s.expose() - s.post.exposure.value) * ease(4, dt); aimShot(cam, s.car.group, dt) },
    light: ignite, back() { const { p, yaw } = g.c, to = nearestRoad(p[0], p[1], p[2], yaw, s.traffic.cars); g.put(level(makeCar(to.x, to.z, to.yaw, ground))); g.parked = true; s.roadside.mend() }, put(c: CarState) { g.c = c; g.cut = true; Object.assign(g.lid, { want: false, k: 0, near: 0 }); s.car.bay.set(0, 0); Object.assign(g.flank, { want: false, l: 0, r: 0, near: 0 }); g.parked = false; g.hurt = 0; g.high = g.rise = g.stay = 0; g.leave() }, step, listen }
  const moved = solid((x, z) => { const l: Thing[] = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(x + i * 12, z + j * 12); l.push(...(cells.get(k) ?? []), ...(rocks.get(k) ?? [])) } return l })
  const off = new THREE.Vector3(), cam = s.camera, canopy = (x: number, z: number) => {
    let all = 0
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cells.get(key(x + i * 12, z + j * 12)) ?? []) all += Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / 10.5)
    return Math.min(1, all * 1.1)
  }, wheels = rolling(s.loose, canopy)
  /** The side of the car that the workshop's camera is on. */
  const flank = () => Math.sign(Math.sin(0.62 + view.az)) || 1
  let loading = false, fetching = false, told = false, shown = false, asked = false
  const from0 = new THREE.Vector3(), aim0 = new THREE.Vector3()
  const shut = () => { const l = g.lid; if (!l.want) return; l.want = false; Object.assign(view, { az: l.was[0], el: l.was[1], zoom: 1, idle: 0 }) }
  const close = () => { const d = g.flank; if (!d.want) return; d.want = false; if (d.near) Object.assign(view, { az: d.was[0], el: d.was[1], zoom: 1, idle: 0 }) }
  /** The camera beside the open doors. It can go all the way round and close to the seats, but not into the car. */
  function beside(dt: number) {
    const d = g.flank, clamp = THREE.MathUtils.clamp, on = d.want && !g.sits && !g.held
    if (on) { d.a += view.az; d.e = clamp(d.e + view.el * 0.8, 0.02, 1.2); view.az = view.el = 0; view.zoom = clamp(view.zoom, 0.55, 1.5); d.zoom += (view.zoom - d.zoom) * ease(9, dt) }
    d.near += ((on ? 1 : 0) - d.near) * (1 - Math.exp(-(on ? 3 : 5) * dt)); if (!on && (d.near < 0.004 || g.sits || g.held)) d.near = 0
    if (!d.near) return
    const k = d.near, tight = clamp((1 - d.zoom) / 0.45, 0, 1), r = 3.7 * Math.max(0.6, d.zoom) * clamp(1.25 / cam.aspect, 1, 2.45), c = Math.cos(d.e), side = Math.sin(d.a)
    s.car.group.updateMatrixWorld()
    const to = s.car.group.localToWorld(aim0.set(0.5 * side, 0.68 - 0.08 * tight, 0.12 * (1 - tight))), eye = s.car.group.localToWorld(from0.set(0.5 * side + side * c * r, 0.62 + Math.sin(d.e) * r, Math.cos(d.a) * c * r))
    eye.y = Math.max(eye.y, ground.height(eye.x, eye.z) + 0.25)
    const was = cam.position.clone().sub(to), will = eye.sub(to), ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(was.length()).add(cam.position)
    const th0 = Math.atan2(was.x, was.z); let turn = Math.atan2(will.x, will.z) - th0; turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    const th = th0 + turn * k, flat = THREE.MathUtils.lerp(Math.hypot(was.x, was.z), Math.hypot(will.x, will.z), k)
    cam.position.set(to.x + Math.sin(th) * flat, to.y + THREE.MathUtils.lerp(was.y, will.y, k), to.z + Math.cos(th) * flat); cam.lookAt(ahead.lerp(to, Math.min(1, k * 1.6))); cam.fov += (THREE.MathUtils.lerp(46, 30, tight) - cam.fov) * k
  }
  /** The camera beside the open car. It goes round the engine, over the roof, and stays out of the cover behind it. */
  function peek(dt: number) {
    const l = g.lid, clamp = THREE.MathUtils.clamp
    if (l.want) {
      l.a = clamp(l.a + view.az, -1.95, 1.95); const low = 0.74 - 0.56 * THREE.MathUtils.smoothstep(Math.abs(l.a), 0.5, 1.25); l.e = clamp(l.e + view.el * 0.8, low, 1.36); view.az = view.el = 0; view.zoom = clamp(view.zoom, 0.6, 1.5); l.zoom += (view.zoom - l.zoom) * ease(9, dt)
    }
    l.near += ((l.want ? 1 : 0) - l.near) * (1 - Math.exp(-(l.want ? 3.4 : 5) * dt)); if (!l.want && l.near < 0.004) l.near = 0
    if (!l.near) return
    const k = l.near, tight = clamp((1 - l.zoom) / 0.4, 0, 1), r = 1.95 * Math.max(0.68, l.zoom) * clamp(1.15 / cam.aspect, 1, 1.95), c = Math.cos(l.e), a = Math.sin(l.a) * (0.10 + 0.24 * tight), b = -1.13 + 0.12 * Math.cos(l.a)
    s.car.group.updateMatrixWorld()
    const eye = s.car.group.localToWorld(from0.set(a * 0.4 + Math.sin(l.a) * c * r, 0.62 + Math.sin(l.e) * r, b + Math.cos(l.a) * c * r)), to = s.car.group.localToWorld(aim0.set(a, 0.62, b))
    // round the car, never through it: the way, the height and the distance change one by one
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), d = cam.position.distanceTo(to), was = cam.position.clone().sub(to), will = eye.sub(to), flat0 = Math.hypot(was.x, was.z), flat1 = Math.hypot(will.x, will.z), th0 = Math.atan2(was.x, was.z), side = Math.sign(l.a) || 1
    let turn = Math.atan2(will.x, will.z) - th0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (turn * side > 0.6) turn -= side * Math.PI * 2
    const th = th0 + turn * k, r1 = THREE.MathUtils.lerp(flat0, flat1, k * k) , up = THREE.MathUtils.lerp(was.y, will.y, Math.min(1, k * 1.6)); dir.multiplyScalar(d).add(cam.position)
    cam.position.set(to.x + Math.sin(th) * r1, to.y + up, to.z + Math.cos(th) * r1); cam.lookAt(dir.lerp(to, Math.min(1, k * 2.2))); cam.fov += (THREE.MathUtils.lerp(44, 27, tight ** 1.5) - cam.fov) * k
    // the workshop's panel covers one side, so the engine is put in the middle of what is left
    if (g.held && !PHONE) cam.rotateY(-Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * Math.min(0.5, 400 / innerWidth)) * k)
  }
  const looks = new THREE.Vector3(), over = new THREE.Vector3(), within = new THREE.Vector3()
  /** Where the ears are, for the music that plays in the car. */
  function listen() {
    cam.getWorldDirection(looks); over.set(0, 1, 0).applyQuaternion(cam.quaternion)
    const [x, y, z] = s.car.group.worldToLocal(within.copy(cam.position)); hear(s.car.group.position, cam.position, looks, over, Math.abs(x) < 0.8 && y > 0.3 && y < 1.2 && Math.abs(z + 0.1) < 1, Math.max(g.flank.l, g.flank.r))
  }
  function step(input: Input, dt: number, seat: 'chase' | 'driver', sound: ReturnType<typeof driveSound> | null) {
    const m = g.c, l = g.lid
    g.rest = Math.abs(m.speed) < 0.3 ? g.rest + dt : 0
    // whoever drives off closes the cover first
    if (l.want && (input.gas > 0.2 || input.brake > 0.2 || Math.abs(m.speed) > 1.5)) shut()
    if (l.want || l.k > 0) { input = { ...PARKED, hand: true, brake: Math.abs(m.speed) > 0.3 ? 0.5 : 0 }; seat = 'chase'; l.k = Math.max(0, Math.min(1, l.k + (l.want ? dt / 1.6 : -dt / 0.9))); s.car.bay.set(l.k, 1) }
    const d = g.flank; g.sits = seat === 'driver' && !g.held
    if (d.want && (input.gas > 0.2 || input.brake > 0.2 || Math.abs(m.speed) > 1.5)) close()
    if (d.want || d.l > 0 || d.r > 0) {
      input = { ...PARKED, hand: true, brake: Math.abs(m.speed) > 0.3 ? 0.5 : 0 }
      // the passenger's door follows a moment later
      const go = d.want ? dt / 2.3 : -dt / 1.5, held = d.want ? d.l < 0.06 : d.l > 0.94
      d.l = Math.max(0, Math.min(1, d.l + go)); if (!held) d.r = Math.max(0, Math.min(1, d.r + go))
    }
    // the fine detail inside is fetched once somebody sits down there
    if (g.sits && !asked) { asked = true; s.car.trim.prepare().catch(console.error) }
    s.car.doors.set(d.l, d.r); s.car.trim.set(Math.max(d.l, d.r), g.sits)
    // the workshop: whoever stops on the ring stays there until the gas is pressed again
    const [ox, oz] = inShop(m.p[0], m.p[2]), near = Math.hypot(ox, oz), indoors = Math.abs(ox) < SHOP.wide / 2 && Math.abs(oz) < SHOP.long / 2
    if (!indoors) g.served = g.met = false
    else if (!g.met) { g.met = true; say('Stop on the ring') }
    if (!g.held && !g.served && near < 2.6 && Math.abs(m.speed) < 1.6 && input !== PARKED) { g.held = g.served = true; g.free = false; shop(true) }
    if (g.held) {
      const pressed = input.gas > 0.2 || input.brake > 0.2
      if (!pressed) g.free = true
      if (pressed && g.free) g.leave(); else input = { ...PARKED, steer: g.show > 0 ? -0.8 * flank() : 0, brake: Math.abs(m.speed) > 0.3 ? 0.5 : 0, hand: true }
      seat = 'chase'
    }
    s.shop.call.value += ((g.held || g.served ? 0.25 : 1) - s.shop.call.value) * ease(3, dt)
    if (input.gas > 0.02 || input.brake > 0.02) g.parked = false
    if (g.parked) input = { ...input, hand: true }
    g.chain = Math.max(0, Math.min(1, g.chain + (road.snow > 0.2 ? dt : -dt) * (g.cut ? 99 : 0.7)))
    const lift = 45 * g.chain, fitted: Setup = g.chain ? { ...setup, tyre: g.chain > 0.4 ? 'chain' : setup.tyre, rideF: setup.rideF + lift, rideR: setup.rideR + lift } : setup
    let { bump, scrape } = moved(m, input.exact ? input : { ...input, guide: guide(m.p[0], m.p[2], m.yaw, m.speed, input.steer) }, fitted, dt)
    const line = s.edge.hold(m, input.gas > 0.4, dt)
    if (line) say(line)
    const flying = m.wheels.every((w) => !w.load)
    const high = (m.fly > 0 && (m.wheels.filter((w) => w.load > 0).length < 3 || (ground.launch?.(m.p[0], m.p[2]) ?? false))) || (flying && m.p[1] - CENTRE.y - ground.height(m.p[0], m.p[2]) > 0.5)
    // for a moment longer, so that the two buttons on a phone don't flicker
    g.drop = high && !g.held ? 0.4 : g.drop - dt; g.aloft = g.drop > 0
    if (!g.aloft && PHONE) tip.up = tip.down = false
    // how high a jump goes: counting while the car is in the air, then the highest for a moment. Bumps are not worth a number
    const over = m.p[1] - CENTRE.y - ground.height(m.p[0], m.p[2]), up = flying && !g.held
    if (up) { if (!g.rise) g.peak = 0; g.rise += dt; g.peak = Math.max(g.peak, over); if (m.fly > 0 ? g.peak > 0.25 : g.rise > 0.3 && g.peak > 0.7) { g.high = Math.max(0.1, over); g.stay = 1.8 } }
    else { g.rise = 0; g.stay -= dt; g.high = g.stay > 0 ? g.peak : 0 }
    const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), x = m.p[0] - CENTRE.z * sin, z = m.p[2] - CENTRE.z * cos
    // fences and signs give way, and take a little of the speed with them
    const floor = m.p[1] - CENTRE.y - ground.height(m.p[0], m.p[2])
    if (floor < 0.9) for (const p of s.roadside.touch(x, z, sin, cos, m.v[0], m.v[2], dt)) {
      const pace = Math.hypot(m.v[0], m.v[2]), k = 1 - Math.min(0.12, p.weight + 0.12 / Math.max(3, pace)); m.v[0] *= k; m.v[2] *= k; bump = Math.max(bump, Math.min(0.5, pace * 0.012))
      if (p.long) for (let i = 0; i < 14; i++) { const t = Math.random(), y = s.loose.floor(p.x, p.z); s.loose.add({ x: p.x + (p.long.x - p.x) * t, y: y + 0.3 + Math.random() * 0.7, z: p.z + (p.long.z - p.z) * t, vx: m.v[0] * (0.3 + Math.random() * 0.7) + (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 3.5, vz: m.v[2] * (0.3 + Math.random() * 0.7) + (Math.random() - 0.5) * 3, size: 0.03 + Math.random() ** 2 * 0.09, grow: 0, life: 2 + Math.random() * 1.5, a: 1, c: Math.random() < 0.6 ? [0.42, 0.30, 0.17] : [0.27, 0.24, 0.2], kind: Math.random() < 0.6 ? 'blade' : 'clod', pull: 9.8, hold: 0.3, floor: y + 0.02 }) }
    }
    const on = onRoad(m.p[0], m.p[2]), crash = s.traffic.update(on && on.i < COUNT && on.far < 7 && floor < 1.3 ? { s: on.s, off: on.off, along: m.v[0] * on.m.dx + m.v[2] * on.m.dz, across: m.v[0] * on.m.dz - m.v[2] * on.m.dx } : undefined, m, dt, cam.position)
    if (crash > 0) { bump = Math.max(bump, crash); scrape = Math.max(scrape, 0.5) }
    if (bump > 0.08) sound?.hit(bump)
    g.hurt = Math.max(g.hurt * Math.exp(-6 * dt), bump)
    const body = s.car.group
    body.quaternion.set(...m.q)
    body.position.set(0, -CENTRE.y, -CENTRE.z).applyQuaternion(body.quaternion).add(off.fromArray(m.p))
    s.car.move(m, g.chain, dt)
    inside.update(s.renderer, s.probe.scene, body, m, setup, seat === 'driver')
    s.post.exposure.value += (s.expose() * (seat === 'driver' ? 1.25 : 1) - s.post.exposure.value) * ease(4, dt)
    const pace = Math.abs(m.speed), fast = Math.min(1, pace / TOP), slowing = m.brake > 0.05 || input.hand
    g.tail += ((slowing ? 1.6 : 0.4) - g.tail) * ease(slowing ? 16 : 6, dt)
    s.car.light.tail.value = g.tail
    g.flap += ((slowing && pace > 8 ? 1 : 0) - g.flap) * ease(9, dt); s.car.wing(g.flap)
    const tall = Math.min(1.75, Math.max(1, 1.2 / cam.aspect)), jolt = Math.max(0, fast - 0.35) * 0.02 + g.hurt * 0.1, wild = () => (Math.random() - 0.5) * jolt
    settleView(pace, dt)
    if (seat === 'driver') {
      const az = Math.max(-2.4, Math.min(2.4, view.az)), lean = THREE.MathUtils.clamp(m.side * 0.0016, -0.03, 0.03), nod = THREE.MathUtils.clamp(-m.push * 0.0022, -0.02, 0.03)
      cam.position.copy(EYE).add(off.set(-lean, 0, nod)); body.updateMatrixWorld(); body.localToWorld(cam.position); cam.position.y += wild() * 0.3
      cam.quaternion.copy(body.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16 + view.el, Math.PI + az + m.wheel * 0.18, 0, 'YXZ')))
      cam.rotateX(-0.25 - view.el * 2)
      cam.fov = 54 * Math.min(1.25, Math.max(0.7, view.zoom))
    } else {
      const drift = pace > 3 ? Math.atan2(m.slip, pace) * 0.5 : 0
      let gap = m.yaw + drift - g.aim
      gap = Math.atan2(Math.sin(gap), Math.cos(gap))
      if (g.cut) { g.aim += gap; g.far = 0 } else g.aim += gap * ease(4.2, dt)
      g.far += (THREE.MathUtils.clamp(m.push * 0.06, -0.5, 0.7) - g.far) * ease(3, dt)
      const round = Math.min(1, Math.hypot(Math.atan2(Math.sin(view.az), Math.cos(view.az)), view.el * 1.4) * 1.2), way = g.aim + view.az, front = 5 * (1 - round), d = (6.4 + g.far) * tall * view.zoom * Math.cos(Math.max(0, view.el))
      // the camera tilts with the road, so on a slope the car stays where it is in the picture
      const fx = Math.sin(m.yaw) * 6, fz = Math.cos(m.yaw) * 6, rise = THREE.MathUtils.clamp(Math.atan2(ground.height(m.p[0] + fx, m.p[2] + fz) - ground.height(m.p[0] - fx, m.p[2] - fz), 12), -0.4, 0.4)
      if (g.cut) g.climb = rise; else g.climb += (rise - g.climb) * ease(5, dt)
      const tilt = g.climb * Math.cos(view.az), up = Math.sin(tilt), on = Math.cos(tilt), high = Math.max(0.4, 1.5 * tall + (view.zoom - 1) * 0.8 + Math.sin(view.el) * 6.4 * tall * view.zoom), aim = 0.95 - 0.25 * round
      const back = d * on + high * up, fore = front * on - aim * up, cx = m.p[0] - Math.sin(way) * back, cz = m.p[2] - Math.cos(way) * back, base = m.p[1] - CENTRE.y
      cam.position.set(cx + wild(), base + high * on - d * up + wild(), cz)
      cam.position.y = Math.max(cam.position.y, ground.height(cx, cz) + 0.45)
      // a ceiling and two gates are low: near them the camera stays under the beams, and between the walls
      { const [a, b] = inShop(cam.position.x, cam.position.z), away = Math.hypot(Math.max(0, Math.abs(a) - SHOP.wide / 2), Math.max(0, Math.abs(b) - SHOP.long / 2 - 1.6)), [ca, cb] = inShop(m.p[0], m.p[2])
        if (away < 4 && Math.abs(ca) < SHOP.wide / 2 && Math.abs(cb) < SHOP.long / 2 + 9) {
          const k = Math.max(0, Math.min(1, 2 - away / 2)), near = Math.abs(b) < SHOP.long / 2 + 1.8 ? 1 : 0, most = Math.abs(b) > SHOP.long / 2 - 0.6 ? SHOP.gate / 2 - 0.25 : SHOP.wide / 2 - 0.4, [x, z] = fromShop(near ? Math.max(-most, Math.min(most, a)) : a, b)
          cam.position.set(x, Math.min(cam.position.y, SHOP.y + SHOP.tall - 0.35 + (1 - k) * 4), z)
        } }
      cam.lookAt(m.p[0] + Math.sin(way) * fore, base + aim * on + front * up, m.p[2] + Math.cos(way) * fore)
      cam.fov = 48 + 22 * fast ** 0.8
    }
    if (g.held) {
      // round the car, inside the walls. The panel covers one side, so the car is put in the middle of what is left
      if (view.idle > 6) view.az += dt * 0.07
      const a = m.yaw - SHOP.yaw + 0.62 + view.az, tall = cam.aspect < 1, high = THREE.MathUtils.clamp(1.25 + Math.sin(view.el) * 3.6, 0.35, 3.7), r = THREE.MathUtils.clamp(view.zoom, 0.76, 1), y0 = m.p[1] - CENTRE.y
      const [ex, ez] = fromShop(Math.sin(a) * 3.95 * r, Math.cos(a) * 4.95 * r); cam.position.set(ex, y0 + high, ez)
      // what is near looks larger, so the middle of the picture is a little closer than the middle of the car
      const tx = m.p[0] + (cam.position.x - m.p[0]) * 0.17, tz = m.p[2] + (cam.position.z - m.p[2]) * 0.17, d = Math.hypot(cam.position.x - tx, cam.position.z - tz), side = PHONE ? (tall ? 0 : 340 / innerWidth) : Math.min(0.5, 400 / innerWidth), half = d * THREE.MathUtils.clamp(2.75 / (d * cam.aspect * (1 - side)), 0.42, 0.86), fx = (tx - cam.position.x) / d, fz = (tz - cam.position.z) / d, by = half * cam.aspect * side
      const aim = off.set(tx - fz * by, y0 + 0.6 - (PHONE && tall ? half * 0.5 : 0), tz + fx * by)
      let open = half / d
      g.show = Math.max(0, g.show - dt); g.close += ((g.show > 0 ? 1 : 0) - g.close) * ease(4, dt)
      if (g.close > 0.002) {
        const k = g.close * g.close * (3 - 2 * g.close), f = flank(), sn = Math.sin(m.yaw), cs = Math.cos(m.yaw), at = (a: number, b: number, y: number) => new THREE.Vector3(m.p[0] + a * cs + b * sn, y, m.p[2] + b * cs - a * sn), hub = at(f * 0.95, 1.3, y0 + 0.34), eye = at(f * 3.15, 2.25, y0 + 0.62), dx = hub.x - eye.x, dz = hub.z - eye.z, l = Math.hypot(dx, dz), wide = Math.max(0.27, Math.min(0.5, 0.62 / (l * cam.aspect * (1 - side))))
        hub.x -= dz * wide * cam.aspect * side; hub.z += dx * wide * cam.aspect * side; if (PHONE && tall) hub.y -= l * wide * 0.5
        cam.position.lerp(eye, k); aim.lerp(hub, k); open += (wide - open) * k
      }
      cam.fov = (Math.atan(open) * 360) / Math.PI
      cam.lookAt(aim)
    }
    peek(dt); beside(dt)
    if (g.cut) { s.cut(); wheels.cut() }
    wheels.step(m, dt)
    g.cut = false
    cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    const r = Math.min(1, m.revs / REV), slide = Math.max(...m.wheels.map((w) => (w.load > 300 ? Math.min(1, w.slide / 7) : 0)))
    // the exhaust crackles when the foot comes off at high revs, goes on while the revs fall, and answers each change up
    const lifted = g.gas > 0.5 && input.gas < 0.5
    if (lifted) g.crackle = 2.4
    g.crackle = input.gas > 0.5 ? 0 : g.crackle - dt
    const loud = r > 0.6 && (lifted || m.gear > g.gear) ? (m.gear > g.gear ? 0.5 : 1) : g.crackle > 0 && r > 0.42 ? 0.25 + 0.6 * (r - 0.42) : 0
    g.calm += dt
    if (loud && g.calm > 0.72) { g.calm = 0; sound?.pop(loud); crackle(Math.min(1, 0.45 * Math.max(0, (r - 0.4) / 0.6) + 0.62 * Math.min(1, pace / 72) * (0.6 + 0.4 * r) + (m.gear > g.gear ? 0 : 0.05))) }
    burn(body, cam, dt, s.expose())
    g.gas = input.gas; g.gear = m.gear
    sound?.set(m.limit > 0 ? r * 0.97 : r, m.limit > 0 ? 0 : m.gas, fast, Math.max(scrape * 0.7, slide))
    sound?.place(0.25, seat === 'driver' ? 0.12 : 0.3)
    sound?.ground(Math.min(0.2, Math.max(...m.wheels.map((w) => Math.abs(w.v))) * 0.12), s.look().rain, 1, 0)
  }
  return g
}
