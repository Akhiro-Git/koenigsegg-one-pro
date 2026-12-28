import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { Model } from '../car/Model'
import { ACCENTS, PAINTS, WHEELS, type Spec } from '../car/options'
import type { driveSound } from '../drive/engine'
import { watchKeys } from '../drive/keys'
import { settleView, view, watchView } from '../drive/view'
import { look } from '../story/look'
import { CENTRE, driveCar, knock, LIMIT, makeCar, TOP, type Input, type Setup } from './chassis'
import { makeDash, makeMirrors, rigCockpit, turnHand, turnWiper } from './cockpit'
import type { HudHandle } from './Hud'
import { drawInner, makeInner } from './inner'
import { ground, inTown, road, START, TUNNEL, wallAt } from './plan'
import { shore } from './land'
import { sortCrowds, type City } from './city'
import type { Life } from './life'
import { beam } from './glow'
import type { streetSound } from './noise'
import { watchPads, type Press } from './pad'
import { wiperAt, type Windscreen } from './Rain'
import { buildSpray } from './spray'
import { toCar, type Smear } from './post'
import type { Look } from './weather'
import { moveWheels, rigWheels } from './wheels'
import { makeWing, tiltWing } from './wing'

export type Seat = 'chase' | 'driver'
const PARKED: Input = { gas: 0, brake: 0, steer: 0, hand: false }, ease = (k: number, dt: number) => 1 - Math.exp(-k * dt)
const HALF_W = 1.0, HALF_L = 2.2, REV = LIMIT / (60 / (2 * Math.PI))
const EYE = new THREE.Vector3(0.345, 0.905, -0.12)

export function Car({ spec, setup, going, seat, calm, street, life, hud, sound, group, weather, ride, glass, smear, onSky, onHour, onRadio, onSeat, onGarage, around }: { spec: Spec; setup: Setup; going: boolean; seat: Seat; calm: boolean; street: City; life: Life; hud: RefObject<HudHandle | null>; sound: RefObject<ReturnType<typeof driveSound> | null>; group: RefObject<THREE.Group>; weather: Look; ride: RefObject<{ vx: number; vz: number; open: number }>; glass: Windscreen; smear: Smear; onSky: () => void; onHour: () => void; onRadio: () => void; onSeat: () => void; onGarage: () => void; around: RefObject<ReturnType<typeof streetSound> | null> }) {
  const { camera, gl, scene } = useThree()
  const q = useMemo(() => new URLSearchParams(location.search).get('spot')?.split(',').map(Number), [])
  const fresh = useMemo(() => () => (q ? makeCar(q[0], q[1], q[2] ?? 0, ground) : makeCar(START.x, START.z, START.yaw, ground)), [q])
  const g = useMemo(() => ({ c: fresh(), aim: q?.[2] ?? 0, far: 0, hurt: 0, tail: 0, gas: 0, gear: 1, head: new THREE.Vector3(), cut: true, wiper: { clock: 0.425, wet: 0, run: 0 } }), [q, fresh])
  const kit = useMemo(() => ({ mirrors: makeMirrors(), dash: makeDash(), wing: makeWing(), cam: new THREE.PerspectiveCamera(27, 1.6, 0.5, 40), frame: 0, inner: null as ReturnType<typeof makeInner> | null }), [])
  const low = useMemo(() => [street.turf.mesh, ...life.small], [street, life]) // too low to be seen in the lake
  const shift = useRef(0), spray = useMemo(() => buildSpray(220), [])
  const keys = useRef<ReturnType<typeof watchKeys>>(null), pad = useRef<ReturnType<typeof watchPads>>(null)

  useEffect(() => {
    if (!going) return
    const back = () => { g.c = fresh(); g.cut = true; life.reset() }
    keys.current = watchKeys(back, onHour, onSky, onRadio)
    const horn = () => sound.current?.honk(1.6), press: Record<Press, () => void> = { seat: onSeat, garage: onGarage, back, weather: onSky, hour: onHour, radio: onRadio, horn }
    pad.current = watchPads((what) => press[what]())
    const c = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyC') onSeat()
      if (e.code === 'KeyB') horn()
      if (e.code === 'KeyE') shift.current = 1
      if (e.code === 'KeyQ') shift.current = -1
    }
    addEventListener('keydown', c)
    return () => { keys.current?.stop(); keys.current = null; pad.current?.stop(); pad.current = null; removeEventListener('keydown', c) }
  }, [going, g, fresh, onRadio, onSeat, onSky, onHour, onGarage, sound, life])
  // for tests: go(x, z, yaw) puts the car somewhere
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { go: (x: number, z: number, yaw: number) => { g.c = makeCar(x, z, yaw, ground); g.aim = yaw; g.cut = true; life.reset(); return g.c }, car: () => g.c }) }, [g, life])
  useEffect(() => (going ? watchView(gl.domElement.parentElement!) : undefined), [going, gl])
  useEffect(() => { Object.assign(view, { az: 0, el: 0, zoom: 1 }); g.cut = true }, [seat, g])

  useLayoutEffect(() => {
    look.uPaint.value.set(PAINTS[spec.paint].color)
    look.uUnder.value.set(PAINTS[spec.paint].color)
    look.uAccent.value.set(ACCENTS[spec.accent].color)
    look.uWheel.value.set(WHEELS[spec.wheel].color)
    look.uAccentMR.value.set(ACCENTS[spec.accent].metalness, ACCENTS[spec.accent].roughness)
    look.uWheelMR.value.set(WHEELS[spec.wheel].metalness, WHEELS[spec.wheel].roughness)
    look.uPaintMR.value.set(0.3, 0.38)
    look.uBare.value = 0
    look.uFlow.value = -9
    const car = group.current.getObjectByName('car')!
    rigWheels(car)
    rigCockpit(car)
    group.current.add(kit.wing)
    if (!kit.inner) { kit.inner = makeInner(); kit.inner.group.visible = false }
    group.current.add(kit.inner.group)
    for (const o of car.children as THREE.Mesh[]) { o.castShadow = ['Body', 'Base', 'Tyre', 'OutCarbonFiber', 'Rims'].some((n) => (o.material as THREE.Material).name === n); o.receiveShadow = ['Tyre', 'Rims'].includes((o.material as THREE.Material).name) }
  }, [spec, group, kit])

  useLayoutEffect(() => {
    // the lights come on by themselves when it gets dark or grey
    const on = weather.night > 0.15
    look.uHead.value = on ? 0.5 + weather.night : 0.16
    look.uCabin.value = 0.15 + 0.2 * weather.night
    beam.power.value = on ? weather.night ** 2 : 0
    spray.tone.value.copy(weather.fog).lerp(new THREE.Color(1, 1, 1), 0.12 * (1 - weather.night)).multiplyScalar(1.15)
  }, [weather, spray])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), m = g.c, key = going ? keys.current?.read() ?? PARKED : PARKED, stick = going ? pad.current?.read(dt) : null
    // the keys win for as long as one of them is held
    const c: Input = stick && !(key.gas || key.brake || key.steer || key.hand) ? stick : key
    driveCar(m, { ...c, up: shift.current > 0 || c.up, down: shift.current < 0 || c.down }, setup, ground, dt)
    shift.current = 0

    // walls and posts
    let bump = m.thump * 0.4, scrape = m.scrape
    const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw)
    const x = m.p[0] - CENTRE.z * sin, z = m.p[2] - CENTRE.z * cos // the middle of the car
    const push = (nx: number, nz: number, deep: number, lx: number, lz: number) => {
      const hard = knock(m, nx, nz, deep, lx + CENTRE.z * -sin, lz + CENTRE.z * -cos)
      bump = Math.max(bump, hard)
      if (hard && Math.hypot(m.v[0], m.v[2]) > 4) scrape = Math.max(scrape, 0.6)
    }
    for (const [a, b] of [[HALF_W, HALF_L], [-HALF_W, HALF_L], [HALF_W, -HALF_L], [-HALF_W, -HALF_L]]) {
      const lx = a * cos + b * sin, lz = b * cos - a * sin, w = wallAt(x + lx, z + lz, 0.35, m.p[1])
      if (w) push(w.nx, w.nz, w.deep, lx, lz)
    }
    for (const p of street.postsNear(x, z)) {
      const dx = p.x - x, dz = p.z - z
      if (dx * dx + dz * dz > 14) continue
      const a = dx * cos - dz * sin, b = dx * sin + dz * cos, ca = Math.max(-HALF_W, Math.min(HALF_W, a)), cb = Math.max(-HALF_L, Math.min(HALF_L, b)), d = Math.hypot(a - ca, b - cb)
      if (d >= p.r) continue
      let na = ca - a, nb = cb - b, deep = p.r - d
      if (d < 1e-4) { const ea = HALF_W - Math.abs(a), eb = HALF_L - Math.abs(b); if (ea < eb) { na = -Math.sign(a || 1); nb = 0; deep = ea + p.r } else { na = 0; nb = -Math.sign(b || 1); deep = eb + p.r } } else { na /= d; nb /= d }
      push(na * cos + nb * sin, nb * cos - na * sin, deep, ca * cos + cb * sin, cb * cos - ca * sin)
    }
    // the others on the road
    const now = performance.now() / 1000, crash = life.update(m, dt, now, seat === 'driver' ? m.yaw + view.az : g.aim + view.az, Math.max(weather.wet, weather.snow), weather.share)
    if (crash > 0) { bump = Math.max(bump, crash); if (Math.hypot(m.v[0], m.v[2]) > 4) scrape = Math.max(scrape, 0.5) }
    if (bump > 0.08) sound.current?.hit(bump)
    g.hurt = Math.max(g.hurt * Math.exp(-6 * dt), bump)

    // the body hangs on its springs, and the wheels follow the road
    const body = group.current
    body.quaternion.set(...m.q)
    body.position.set(0, -CENTRE.y, -CENTRE.z).applyQuaternion(body.quaternion).add(g.head.fromArray(m.p))
    moveWheels(m)
    const tucked = Math.abs(m.p[2] - TUNNEL.z) < TUNNEL.half && m.p[0] > TUNNEL.down && m.p[0] < TUNNEL.up // under the bridge it stays dry
    Object.assign(ride.current, { vx: m.v[0], vz: m.v[2], open: tucked ? 0 : 1 })
    beam.to.value.set(0, 0, 1).applyQuaternion(body.quaternion)
    beam.side.value.set(1, 0, 0).applyQuaternion(body.quaternion)
    beam.at.value.set(0, 0.62, 1.9).applyQuaternion(body.quaternion).add(body.position)
    spray.update([{ x: body.position.x, y: body.position.y, z: body.position.z, yaw: m.yaw, speed: m.speed, wide: 0.85, back: 1.5 }, ...life.traffic.cars.filter((o) => (o.x - m.p[0]) ** 2 + (o.z - m.p[2]) ** 2 < 4900).map((o) => ({ x: o.x, y: 0, z: o.z, yaw: o.yaw, speed: o.v, wide: 0.7, back: 1.7 }))], tucked ? 0 : Math.max(road.wet, road.snow * 0.8), road.snow > 0, dt)
    turnHand(m.wheel)
    tiltWing(kit.wing, m.wing)
    const slowing = m.brake > 0.05 || (c.hand && going), pace = Math.abs(m.speed), fast = Math.min(1, pace / TOP)
    g.tail += ((slowing ? 1.5 : 0.45) - g.tail) * ease(18, dt)
    look.uTail.value = g.tail

    const cam = camera as THREE.PerspectiveCamera, tall = Math.min(1.75, Math.max(1, 1.2 / cam.aspect)), jolt = calm ? 0 : Math.max(0, fast - 0.35) * 0.02 + g.hurt * 0.1
    settleView(pace, dt)
    if (seat === 'driver') {
      // the head moves a little with the car, and turns when the view is dragged
      const az = Math.max(-2.4, Math.min(2.4, view.az)), lean = calm ? 0 : THREE.MathUtils.clamp(m.side * 0.0016, -0.03, 0.03), nod = calm ? 0 : THREE.MathUtils.clamp(-m.push * 0.0022, -0.02, 0.03)
      cam.position.copy(EYE).add(new THREE.Vector3(-lean, 0, nod))
      body.updateMatrixWorld()
      body.localToWorld(cam.position)
      cam.position.y += (Math.random() - 0.5) * jolt * 0.3
      cam.quaternion.copy(body.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16 + view.el, Math.PI + az + m.wheel * 0.18, 0, 'YXZ')))
      cam.rotateX(-0.25 - view.el * 2)
      cam.fov = (cam.aspect < 1 ? 80 : 54) * Math.min(1.25, Math.max(0.7, view.zoom))
    } else {
      const drift = pace > 3 ? Math.atan2(m.slip, pace) * 0.5 : 0
      let gap = m.yaw + drift - g.aim
      gap = Math.atan2(Math.sin(gap), Math.cos(gap))
      if (g.cut) { g.aim += gap; g.far = 0 } else g.aim += gap * ease(4.2, dt)
      g.far += ((calm ? 0 : THREE.MathUtils.clamp(m.push * 0.06, -0.5, 0.7)) - g.far) * ease(3, dt)
      const round = Math.min(1, Math.hypot(Math.atan2(Math.sin(view.az), Math.cos(view.az)), view.el * 1.4) * 1.2), way = g.aim + view.az, front = 5 * (1 - round)
      const d = (6.4 + g.far) * tall * view.zoom * Math.cos(Math.max(0, view.el))
      let cx = m.p[0] - Math.sin(way) * d, cz = m.p[2] - Math.cos(way) * d
      const w = wallAt(cx, cz, 0.6, m.p[1]) // the camera stays out of the houses
      if (w) { cx += w.nx * w.deep; cz += w.nz * w.deep }
      cam.position.set(cx + (Math.random() - 0.5) * jolt, m.p[1] - CENTRE.y + Math.max(0.4, 1.55 * tall + (view.zoom - 1) * 0.8 + Math.sin(view.el) * 6.4 * tall * view.zoom) + (Math.random() - 0.5) * jolt, cz)
      cam.position.y = Math.max(cam.position.y, ground.height(cx, cz, m.p[1]) + 0.45)
      cam.lookAt(m.p[0] + Math.sin(way) * front, m.p[1] - CENTRE.y + 0.95 - 0.25 * round, m.p[2] + Math.cos(way) * front)
      cam.fov = 48 + (calm ? 0 : 22 * fast ** 0.8)
    }
    if (g.cut) smear.cut()
    g.cut = false
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    smear.speed = calm ? 0 : pace
    body.updateMatrixWorld()
    toCar.value.copy(body.matrixWorld).invert()
    kit.frame++
    // the wiper runs while it rains or snows, and goes back to its place in the middle afterwards
    const falls = tucked ? 0 : Math.max(weather.rain, weather.flakes), w_ = g.wiper
    w_.wet += (falls - w_.wet) * ease(2, dt)
    if (going && (falls || Math.abs(wiperAt(w_.clock)) > 0.06)) w_.clock += dt
    turnWiper(wiperAt(w_.clock))
    w_.run += dt * Math.min(0.5, Math.max(0, Math.abs(m.speed) - 14) / 60)
    if (seat === 'driver') glass.look(cam, body, w_.wet, w_.clock, w_.run)
    street.houses.update(cam.position)
    street.signals.update(now)
    street.land.update(now, m, dt)
    street.boards.update(m.p[0], m.p[2], m.v[0], m.v[2], now)
    street.lake.update(now)
    street.turf.update(cam.position)
    life.draw(cam.position, now)
    body.updateMatrixWorld()
    if (seat === 'driver') {
      if (kit.frame % 4 === 1) kit.dash.draw(m, setup)
      if (kit.frame % 2 === 0) { kit.mirrors.place(body); sortCrowds(street.crowds, kit.mirrors.cam, true); kit.mirrors.draw(gl, scene, body) }
    } else kit.mirrors.off()
    sortCrowds(street.crowds, cam)
    street.lake.reflect(gl, scene, cam, shore(m.p[0], m.p[2]) > 25 ? [...low, body] : low)

    const gas = m.gas, revs = Math.min(1, m.revs / REV)
    if (going && revs > 0.6 && ((g.gas > 0.5 && c.gas < 0.5) || m.gear > g.gear)) sound.current?.pop(m.gear > g.gear ? 0.4 : 0.9)
    g.gas = c.gas; g.gear = m.gear
    const slide = Math.max(...m.wheels.map((w) => (w.load > 300 ? Math.min(1, w.slide / 7) : 0)))
    sound.current?.set(m.limit > 0 ? revs * 0.97 : revs, m.limit > 0 ? 0 : gas, fast, Math.max(scrape * 0.7, slide))
    // the houses answer the engine. Night and snow only keep the sea and the crickets of the island quiet
    sound.current?.place(inTown(m.p[0], m.p[2]) ? 1 : 0.25, seat === 'driver' ? 0.12 : 0.3)
    sound.current?.ground(Math.min(0.2, Math.max(...m.wheels.map((w) => Math.abs(w.v))) * 0.12), weather.rain * ride.current.open, 1, 0)
    around.current?.update(life.traffic.cars, m.p[0], m.p[2], seat === 'driver' ? m.yaw + view.az : g.aim + view.az, weather.wet, weather.snow, seat === 'driver' ? 1 : 0, inTown(m.p[0], m.p[2]) ? 1 : 0.15, (loud) => sound.current?.honk(loud))
    pad.current?.shake(Math.max(bump, m.thump * 0.6), Math.max(slide * 0.35, m.working.abs ? 0.5 : 0))
    hud.current?.show(m)
  }, -2)
  // after the picture is finished, the see-through car goes on top
  useFrame(() => {
    const at = hud.current?.screen()
    if (!at || !kit.inner) return
    kit.inner.move(g.c, setup)
    drawInner(gl, group.current, kit.inner.group, kit.cam, g.c.yaw, at, gl.domElement.getBoundingClientRect())
  }, 2)

  return <><group ref={group}><Model /></group><primitive object={spray.mesh} /></>
}
