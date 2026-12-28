/** The car from the driver's seat: the wheel turns, the screens are live and the mirrors show what is behind. */
import * as THREE from 'three/webgpu'
import type { CarState, Setup } from '../sim/chassis'
import { HUB, makeDash, markHand, turnHand, uni } from '../sim/cockpit'
import { T, type N } from './kit'
import { P } from './phone'
const { attribute, uniform, vec2, vec3, float, texture, uv, abs, select, smoothstep, mix, If, Fn, varying } = T

export const HANDS = ['InCarbonFiber', 'Cockpit', 'Steel', 'Emissive']
const hand = uniform(uni.uHand.value), seated = uniform(0)
const dash = makeDash(), behind = new THREE.RenderTarget(P.mirrors[0], P.mirrors[1], { type: THREE.HalfFloatType, generateMipmaps: false }), back = new THREE.PerspectiveCamera(2 * Math.atan(1 / 3.36) * (180 / Math.PI), 4, 0.6, 7000)

/** Turns the pieces that belong to the steering wheel. Gives back the place and direction of a point. */
export function turning(g: THREE.BufferGeometry, p: N, n: N) {
  markHand(g as never)
  const a = g.getAttribute('aHand'), f = new Float32Array(a.count)
  for (let i = 0; i < a.count; i++) f[i] = a.getX(i)
  g.setAttribute('aHand', new THREE.BufferAttribute(f, 1))
  const on = attribute('aHand', 'float').greaterThan(0.5), hub = vec3(HUB.x, HUB.y, HUB.z)
  return { p: select(on, hub.add(hand.mul(p.sub(hub))), p), n: select(on, hand.mul(n), n) }
}
/** Daylight that comes in through the glass, as strong as the driver's eyes make it once they are used to it. */
export const cabin = (at: N) => {
  const inside = smoothstep(0.86, 0.74, abs(at.x)).mul(smoothstep(0.1, 0.35, at.y)).mul(smoothstep(-1.15, -0.8, at.z)).mul(smoothstep(0.98, 0.8, at.z)), high = smoothstep(0.35, 0.85, at.y).mul(0.32).add(0.48)
  return { in: inside.mul(seated), light: high }
}
export const seat = seated
/** The four screens. x is below nought where there is none. */
export const screen = (at: N) => Fn(() => {
  const t = uv(), px = vec2(-1).toVar(), within = (x0: number, x1: number, y0: number, y1: number) => t.x.greaterThan(x0).and(t.x.lessThan(x1)).and(t.y.greaterThan(y0)).and(t.y.lessThan(y1)), put = (x: number, w: number, W: number, y: number, h: number, H: number, ox = 0, oy = 0) => { px.assign(vec2(float(x).sub(at.x).div(w).mul(W).add(ox), float(y).sub(at.y).div(h).mul(H).add(oy))) }
  If(at.z.greaterThan(0.4).and(at.z.lessThan(0.7)), () => {
    If(within(0.483, 0.752, 0.39, 0.72), () => put(0.381, 0.115, 576, 0.771, 0.09, 450))
      .ElseIf(within(0.24, 0.44, 0.405, 0.665), () => put(0.435, 0.092, 448, 0.706, 0.066, 320, 576))
      .ElseIf(within(0.75, 0.942, 0.43, 0.69), () => put(0.304, 0.092, 448, 0.706, 0.066, 320, 576, 320))
      .ElseIf(within(0.285, 0.483, -1, 0.442), () => put(0.083, 0.166, 576, 0.619, 0.068, 236, 0, 450))
  })
  return px
})()
export const shown = (px: N) => texture(uni.uDash.value as THREE.Texture, px.div(vec2(1024, 768))).level(0).rgb.mul(1.1)
/** The three mirrors: the picture behind the car, or a value below nought in w where there is no mirror. */
export const mirror = (at: N, metal: N) => {
  const mid = abs(at.z.sub(0.547)).lessThan(0.003).and(at.y.greaterThan(0.9)), out = abs(at.x).greaterThan(0.99).and(at.y.greaterThan(0.82)).and(at.z.greaterThan(0.24)).and(at.z.lessThan(0.33))
  const look = select(mid, vec2(at.x.div(0.1025).mul(0.40), at.y.sub(0.9375).div(0.0265).mul(0.11)), vec2(at.x.sign().mul(mix(0.02, 0.62, abs(at.x).sub(0.994).div(0.136))), at.y.sub(0.875).div(0.048).mul(0.24).sub(0.05)))
  void metal
  return { on: mid.or(out).and(seated.greaterThan(0.5)), rgb: texture(behind.texture, look.mul(vec2(0.42, -1.68)).add(0.5)).level(0).rgb.mul(0.8) }
}
void varying
/** Splits the panes from the rest of the cockpit, by how clear the picture on them is. */
export function panes(g: THREE.BufferGeometry, map: THREE.Texture) {
  const S = 1024, c = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d', { willReadFrequently: true })!
  c.drawImage(map.image as CanvasImageSource, 0, 0, S, S)
  const seen = c.getImageData(0, 0, S, S).data, q = g.getAttribute('uv'), old = g.index!, solid: number[] = [], glass: number[] = [], wrap = (v: number) => v - Math.floor(v)
  for (let i = 0; i < old.count; i += 3) {
    const t = [old.getX(i), old.getX(i + 1), old.getX(i + 2)], u = wrap(t.reduce((s, k) => s + q.getX(k), 0) / 3), v = wrap(t.reduce((s, k) => s + q.getY(k), 0) / 3)
    ;(seen[(Math.floor((map.flipY ? 1 - v : v) * (S - 1)) * S + Math.floor(u * (S - 1))) * 4 + 3] < 225 ? glass : solid).push(...t)
  }
  const shell = g.clone()
  g.setIndex(solid); shell.setIndex(glass)
  return shell
}
const spot = new THREE.Vector3()
let n = 0
export const inside = {
  /** For every picture from the driver's seat. `around` is the plain copy of the world that the paint mirrors. */
  update(renderer: THREE.WebGPURenderer, around: THREE.Scene, car: THREE.Object3D, s: CarState, setup: Setup, on: boolean) {
    seated.value = on ? 1 : 0
    turnHand(s.wheel)
    if (!on) return
    n++
    if (n % 3 === 1) dash.draw(s, setup)
    if (n % 2) return
    car.updateMatrixWorld()
    back.position.copy(car.localToWorld(spot.set(0, 1, -0.9))); back.quaternion.copy(car.quaternion); back.updateMatrixWorld()
    const was = renderer.getRenderTarget()
    renderer.setRenderTarget(behind); renderer.render(around, back); renderer.setRenderTarget(was)
  },
}
