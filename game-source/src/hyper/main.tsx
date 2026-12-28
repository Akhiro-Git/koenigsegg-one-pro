import '@fontsource-variable/instrument-sans'
import '../drive/drive.css'
import './quip.css'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three/webgpu'
import { Drive } from './Drive'
import { burn, crackle } from './flame'
import type { buildStage } from './stage'
import { view } from '../drive/view'
import { makeCar } from '../sim/chassis'
import { light } from './kit'
import { wetLens } from './lens'
import { climb, ground, height, marks, shore } from './world'

createRoot(document.getElementById('root')!).render(<Drive />)

// for tests: puts the car on the road and the camera near it
Object.assign(window, {
  place(at: number, back = 6.5, up = 1.6, side = 0, turn = 0, fov = 50, lane = -1.9, cars = 0) {
    const s = (window as unknown as { stage: Awaited<ReturnType<typeof buildStage>> }).stage, m = marks[Math.round(at / 2) % marks.length], c = s.camera
    s.car.group.position.set(m.x + m.dz * lane, m.y + lane * m.bank, m.z - m.dx * lane); s.car.group.rotation.set(-Math.atan2(marks[(m.s / 2 + 1 | 0) % marks.length].y - marks[(m.s / 2 - 1 | 0) % marks.length].y, 4), Math.atan2(m.dx, m.dz), Math.atan(m.bank), 'YXZ')
    const f = s.car.group.rotation.y + turn, p = s.car.group.position
    c.position.set(p.x - Math.sin(f) * back + Math.cos(f) * side, p.y + up, p.z - Math.cos(f) * back - Math.sin(f) * side)
    c.position.y = Math.max(c.position.y, height(c.position.x, c.position.z) + 0.3)
    if (cars) { const T = s.traffic; T.cars.forEach((o, i) => { o.s = m.s + 9 + i * 11 + (o.way > 0 ? 0 : 5) }); T.update(undefined, undefined, 0.001, c.position) }
    c.lookAt(p.x + Math.sin(f) * 6, p.y + Math.max(0.8, up * 0.55), p.z + Math.cos(f) * 6); c.fov = fov; c.updateProjectionMatrix()
  },
})

// for tests: a row of the other cars, seen from close by
Object.assign(window, {
  parade(at: number, from = 0, back = 9, up = 1.4, fov = 42, behind = 0) {
    const s = (window as unknown as { stage: Awaited<ReturnType<typeof buildStage>> }).stage, m = marks[Math.round(at / 2) % marks.length], c = s.camera, a = Math.atan2(m.dx, m.dz)
    s.car.group.position.set(0, -500, 0)
    s.traffic.cars.forEach((o, i) => { const k = (i - from + 18) % 18; Object.assign(o, { s: k < 4 ? m.s + k * 6.5 : m.s + 1500 + i * 20, way: k < 4 ? (behind ? 1 : -1) : o.way }) })
    c.position.set(m.x - Math.sin(a) * back - Math.cos(a) * (behind ? 4 : -4.5), m.y + up, m.z - Math.cos(a) * back + Math.sin(a) * (behind ? 4 : -4.5))
    s.traffic.update(undefined, undefined, 0.0001, c.position)
    c.lookAt(m.x + m.dx * 6 + m.dz * (behind ? -1.9 : 1.9), m.y + 0.75, m.z + m.dz * 6 - m.dx * (behind ? -1.9 : 1.9)); c.fov = fov; c.updateProjectionMatrix()
  },
})

// for tests on machines that cannot show the canvas: draws into memory and gives the picture back
Object.assign(window, {
  async grab(frames: number, dt = 1 / 60) {
    const s = (window as unknown as { stage: Awaited<ReturnType<typeof buildStage>> }).stage, w = innerWidth, h = innerHeight, rt = new THREE.RenderTarget(w, h, { depthBuffer: false }), dev = (s.renderer.backend as unknown as { device: GPUDevice }).device
    for (let i = 0; i < frames; i++) { s.renderer.setRenderTarget(rt); (s.renderer as unknown as { _nodes: { nodeFrame: { update(): void } } })._nodes.nodeFrame.update(); s.draw(10 + i * dt); await dev.queue.onSubmittedWorkDone() }
    s.renderer.setRenderTarget(null)
    const d = new Uint8ClampedArray((await s.renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h)) as unknown as ArrayLike<number>), c = document.createElement('canvas')
    c.width = w; c.height = h
    const row = d.length / h, img = new ImageData(w, h)
    for (let y = 0; y < h; y++) img.data.set(d.subarray(y * row, y * row + w * 4), y * w * 4)
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
    c.getContext('2d')!.putImageData(img, 0, 0)
    rt.dispose()
    return c.toDataURL('image/jpeg', 0.93)
  },
})

// for tests: looks into the distance from a place on the road
Object.assign(window, {
  gaze(at: number, turn = 0, tilt = 0, fov = 20, up = 3) {
    const s = (window as unknown as { stage: Awaited<ReturnType<typeof buildStage>> }).stage, m = marks[Math.round(at / 2) % marks.length], c = s.camera, a = Math.atan2(m.dx, m.dz) + turn
    s.car.group.position.set(0, -500, 0); s.traffic.group.visible = false
    c.position.set(m.x, m.y + up, m.z); c.lookAt(m.x + Math.sin(a), m.y + up + tilt, m.z + Math.cos(a)); c.fov = fov; c.updateProjectionMatrix()
  },
})

// for tests: sits down behind the wheel somewhere on the road
Object.assign(window, {
  sit(at: number, turn = 0) {
    const g = (window as unknown as { game: { put(c: unknown): void; step(i: object, dt: number, seat: string, s: null): void } }).game, m = marks[Math.round(at / 2) % marks.length]
    g.put(makeCar(m.x - m.dz * 1.9, m.z + m.dx * 1.9, Math.atan2(m.dx, m.dz), ground))
    view.az = turn
    for (let i = 0; i < 30; i++) g.step({ gas: 0.6, brake: 0, steer: 0.15, hand: false }, 1 / 60, 'driver', null)
  },
})

// for tests: the exhaust, a moment after the crackle began
Object.assign(window, {
  flame(at: number, back: number, up: number, side: number, turn: number, fov: number, when = 0.23, kind = 6) {
    const w = window as unknown as { stage: Awaited<ReturnType<typeof buildStage>>; place(...a: number[]): void }
    w.place(at, back, up, side, turn, fov); crackle(1, kind); burn(w.stage.car.group, w.stage.camera, when, w.stage.expose())
  },
})

// for tests: drives for a while without drawing, and then looks at the car and what it left behind
Object.assign(window, {
  ride(at: number, speed: number, lane: number, what: string, secs: number, back = 6, up = 1.8, side = 2, turn = 0, fov = 50, ahead = 0) {
    const w = window as unknown as { stage: Awaited<ReturnType<typeof buildStage>>; game: { put(c: unknown): void; c: ReturnType<typeof makeCar>; step(i: unknown, dt: number, seat: string, s: null): void } }, s = w.stage, m = marks[Math.round(at / 2) % marks.length], yaw = Math.atan2(m.dx, m.dz)
    const c = makeCar(m.x + m.dz * lane, m.z - m.dx * lane, yaw, ground); c.v = [Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed]; for (const q of c.wheels) q.spin = speed / q.r
    c.speed = speed; c.gear = c.next = 4
    w.game.put(c)
    const go: Record<string, (t: number) => object> = { brake: () => ({ brake: 1 }), hand: (t) => ({ hand: t > 0.15, steer: t < 0.5 ? 0.8 : -0.3 }), roll: () => ({ gas: 0.25 }), spin: () => ({ gas: 1, steer: 0.5 }), left: (t) => ({ gas: 0.3, steer: t < 0.5 ? 0.35 : -0.05 }), right: (t) => ({ gas: 0.3, steer: t < 0.5 ? -0.35 : 0.05 }) }
    for (let t = 0; t < secs; t += 1 / 60) { w.game.step({ gas: 0, brake: 0, steer: 0, hand: false, ...go[what](t) }, 1 / 60, 'chase', null); light.time.value += 1 / 60; s.loose.update(s.camera, 900, s.look().rain, s.look().flakes) }
    const p = s.car.group.position, f = w.game.c.yaw + turn, k = s.camera
    k.position.set(p.x - Math.sin(f) * back + Math.cos(f) * side, 0, p.z - Math.cos(f) * back - Math.sin(f) * side); k.position.y = Math.max(height(k.position.x, k.position.z) + 0.4, p.y + up)
    k.lookAt(p.x + Math.sin(f) * ahead, p.y + 0.5, p.z + Math.cos(f) * ahead); k.fov = fov; k.updateProjectionMatrix(); k.updateMatrixWorld()
    console.log('ride', w.game.c.speed.toFixed(1), s.loose.bits.length, 'shore', shore(p.x, p.z).toFixed(0), 'y', p.y.toFixed(2), 'sink', w.game.c.wheels.map((q) => q.sink.toFixed(3)).join())
  },
})
Object.assign(window, { wetLens, climb, marks })

// for tests: puts the car down anywhere on the land
Object.assign(window, { drop(x: number, z: number, yaw: number) { (window as unknown as { game: { put(c: ReturnType<typeof makeCar>): void } }).game.put(makeCar(x, z, yaw, ground)) } })
