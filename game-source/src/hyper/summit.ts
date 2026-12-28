/** What makes the stop on the mountain worth the climb: a paved terrace with a star in the middle, a great bronze ring that frames the valley, a fire, strings of lights, and balloons over the lake. */
import * as THREE from 'three/webgpu'
import { damp, light, noise, snowed, still, T, type N } from './kit'
import { glow } from './lamps'
import { LIGHT } from './level'
import { shining } from './lights'
import { Bag, hold, move, plain, turn } from './places'
import { dice, VIEW } from './world'
const { attribute, vec2, vec3, float, uniform, positionWorld, normalWorldGeometry, mix, smoothstep, uv, step, abs, fract, floor, hash, atan, length, fwidth, max, min, sin, cos, rand, time, varying, positionLocal, cameraPosition } = T

type V3 = [number, number, number]
const BRONZE: V3 = [0.3, 0.15, 0.07], STONE: V3 = [0.36, 0.34, 0.31]
const FIRE: V3 = [Math.sin(2.2) * 5.6, 0, Math.cos(2.2) * 5.6]

function paving() {
  const R = VIEW.r - 0.75, g = new THREE.CircleGeometry(R, 72).rotateX(-Math.PI / 2), m = new THREE.MeshStandardNodeMaterial({ metalness: 0 })
  const c = Math.cos(VIEW.yaw), s = Math.sin(VIEW.yaw), d = positionWorld.xz.sub(vec2(VIEW.x, VIEW.z)), p = vec2(d.x.mul(c).sub(d.y.mul(s)), d.x.mul(s).add(d.y.mul(c))), r = length(p), a = atan(p.x, p.y).div(Math.PI * 2).add(0.5)
  // rings of cut stones, each ring turned a little against the next
  const wide = 0.62, ring = floor(r.div(wide)), many = max(floor(ring.add(0.5).mul(wide * 6.283 / 0.95)), 6), t = a.mul(many).add(hash(ring.add(5))), k = hash(ring.mul(131).add(floor(t).mod(many))), blur = fwidth(r).mul(0.9).add(0.004)
  const gapR = abs(fract(r.div(wide)).sub(0.5)).mul(2).oneMinus().mul(wide / 2), gapT = abs(fract(t).sub(0.5)).mul(2).oneMinus().mul(r.mul(6.283).div(many)).mul(0.5), gap = smoothstep(0.012, blur.add(0.02), min(gapR, gapT)), n = noise(d.div(1.9)), f = noise(d.div(0.33))
  // a star with eight points for the winds, in dark and light stone
  const w = a.mul(8), q = abs(fract(w).sub(0.5)).mul(2), long = step(1, w.add(0.5).mod(2)), tip = mix(float(3.15), float(2.2), long), edge = tip.div(q.oneMinus().mul(3.1).add(1)), star = smoothstep(blur, blur.negate(), r.sub(edge)), side = step(0.5, fract(w.add(0.5))), band = smoothstep(0.05, 0.03, abs(r.sub(3.45))).max(smoothstep(0.05, 0.03, abs(r.sub(3.7))))
  const base = mix(vec3(0.27, 0.25, 0.225), vec3(0.42, 0.395, 0.35), k).mul(f.y.mul(0.35).add(0.82)).mul(n.x.mul(0.3).add(0.85)), laid = mix(mix(base, vec3(0.085, 0.09, 0.1), band), mix(vec3(0.07, 0.075, 0.085), vec3(0.5, 0.42, 0.28), side), star)
  m.colorNode = snowed(damp(laid.mul(mix(float(0.32), 1, mix(gap, float(1), star.max(smoothstep(20, 60, length(positionWorld.sub(cameraPosition)))))))), normalWorldGeometry.y.mul(0.8), n.y); m.roughnessNode = float(0.78).sub(f.x.mul(0.2)).sub(light.wet.mul(0.4)); m.mrtNode = still
  const o = new THREE.Mesh(g, m); o.position.set(VIEW.x, VIEW.y + 0.028, VIEW.z); o.receiveShadow = true
  return o
}

/** The flames: one picture that always faces the camera, built from rising noise. */
function flames(at: THREE.Vector3) {
  const g = new THREE.PlaneGeometry(1.5, 1.9).translate(0, 0.95, 0), m = new THREE.MeshBasicNodeMaterial(), turnTo = uniform(0), p = positionLocal
  m.positionNode = vec3(p.x.mul(cos(turnTo)), p.y, p.x.mul(sin(turnTo)).negate())
  const u = varying(uv()), y = u.y, rise = light.time, a = noise(vec2(u.x.mul(0.55), y.mul(0.5).sub(rise.mul(0.62)))), b = noise(vec2(u.x.mul(1.1).add(0.4), y.mul(0.75).sub(rise.mul(1.05)))), x = u.x.sub(0.5).mul(2).add(a.x.sub(0.5).mul(y.mul(1.3))).add(b.y.sub(0.5).mul(y.mul(0.6)))
  const wide = mix(0.62, 0.05, y.pow(0.8)), body = abs(x).div(wide).oneMinus().sub(a.z.sub(0.35).mul(y.mul(1.7))).toVar(), hot = body.clamp(0, 1).mul(y.mul(-0.55).add(1))
  const seen = smoothstep(0.02, 0.4, body).mul(smoothstep(0, 0.06, y))
  m.maskNode = seen.greaterThan(rand(uv().add(time.fract())).mul(0.92).add(0.06))
  m.colorNode = mix(mix(vec3(1, 0.13, 0.015), vec3(1, 0.4, 0.06), smoothstep(0.05, 0.4, hot)), vec3(1, 0.78, 0.4), smoothstep(0.45, 0.95, hot)).mul(hot.mul(1.6).add(0.55)).mul(mix(float(5), float(0.42), light.night)); m.mrtNode = still; m.side = THREE.DoubleSide
  const o = new THREE.Mesh(g, m); o.position.copy(at)
  return { o, face(cam: THREE.Vector3) { turnTo.value = Math.atan2(cam.x - at.x, cam.z - at.z) } }
}

/** Five balloons that drift slowly over the valley. */
function balloons() {
  const group = new THREE.Group(), r = dice(808), cloth = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide }), id = attribute('aTint', 'vec3'), low = uv().y, pulse: N = uniform(0)
  cloth.colorNode = id; cloth.mrtNode = still
  cloth.emissiveNode = id.mul(vec3(1, 0.72, 0.42)).mul(smoothstep(0.9, 0.05, low).mul(1.5).add(0.12)).mul(smoothstep(0.35, 0.75, light.night)).mul(pulse.mul(0.6).add(0.55)).mul(0.9)
  const TONES: V3[][] = [[[0.62, 0.05, 0.03], [0.78, 0.7, 0.58], [0.7, 0.3, 0.03]], [[0.02, 0.1, 0.3], [0.75, 0.72, 0.64], [0.7, 0.42, 0.04]], [[0.42, 0.7, 0.05], [0.03, 0.035, 0.04], [0.42, 0.7, 0.05]], [[0.6, 0.16, 0.05], [0.7, 0.5, 0.12], [0.36, 0.03, 0.06]], [[0.04, 0.3, 0.3], [0.78, 0.74, 0.62], [0.6, 0.06, 0.08]]]
  const PLACES = [[610, 196, -330, 0], [470, 158, -30, 1], [330, 214, -250, 2], [250, 132, 150, 3], [40, 176, -90, 4]].slice(0, LIGHT ? 4 : 5), all: { o: THREE.Mesh; x: number; y: number; z: number; k: number }[] = []
  // from the mouth up to the crown
  const line = Array.from({ length: 17 }, (_, i) => { const t = i / 16, a = t * 2.72; return new THREE.Vector2(i ? Math.max(0.05, 7.6 * Math.sin(Math.PI - a) ** 0.92 + 1.15 * (1 - t) ** 3) : 1.2, 4.4 + 17.4 * (1 - Math.cos(a * 0.98 + 0.12)) / 1.93 - 0.2) })
  for (const [x, y, z, k] of PLACES) {
    const b = new Bag(820 + k), I = new THREE.Matrix4(), G = 20, tone = TONES[k]
    for (let i = 0; i < G; i++) { const g = new THREE.LatheGeometry(line, 2, (i / G) * Math.PI * 2, (Math.PI * 2) / G), c = tone[k % 2 ? (i % 4 < 2 ? 0 : i % 4 === 2 ? 1 : 2) : i % 2 ? 1 : i % 4 ? 2 : 0], v = g.getAttribute('uv') as THREE.BufferAttribute; for (let j = 0; j < v.count; j++) v.setXY(j, v.getY(j), v.getY(j)); b.put(g, I, c) }
    for (const s of [-1, 1]) for (const e of [-1, 1]) b.rod(I, [s * 0.62, 1.2, e * 0.62], [s * 0.85, 4.5, e * 0.85], 0.025, 0.025, [0.05, 0.045, 0.04], 4)
    b.box(I, 0, 0.6, 0, 1.4, 1.15, 1.4, [0.2, 0.11, 0.05]); b.box(I, 0, 1.2, 0, 1.5, 0.12, 1.5, [0.1, 0.05, 0.025]); b.box(I, 0, 2.9, 0, 0.4, 0.3, 0.4, [0.3, 0.3, 0.3])
    // two people in the basket
    for (const s of [-1, 1]) { b.rod(I, [s * 0.3, 1.1, 0.1 * s], [s * 0.3, 1.65, 0.1 * s], 0.2, 0.16, s > 0 ? [0.5, 0.06, 0.04] : [0.05, 0.12, 0.3], 8); b.put(new THREE.SphereGeometry(0.13, 8, 6), move(s * 0.3, 1.86, 0.1 * s), [0.5, 0.32, 0.22]) }
    const o = b.mesh(cloth, false); o.rotation.y = r() * 6; group.add(o); all.push({ o, x, y, z, k: r() * 9 })
  }
  return { group, move(t: number) { pulse.value = Math.max(0, Math.sin(t * 0.7)) ** 3; for (const { o, x, y, z, k } of all) o.position.set(x + Math.sin(t * 0.011 + k) * 60, y + Math.sin(t * 0.05 + k * 2) * 6, z + Math.cos(t * 0.013 + k) * 70) } }
}

export function buildSummit(solid: { x: number; z: number; r: number }[]) {
  const group = new THREE.Group(), near = new THREE.Group(), V = hold(VIEW, VIEW.y), metal = new Bag(500), stone = new Bag(501), odd = new Bag(502), lamp = new Bag(503), strip = new Bag(504), r = dice(505)
  const at = (a: number, d: number, y = 0): V3 => [Math.sin(a) * d, y, Math.cos(a) * d], world = (p: V3) => new THREE.Vector3(...p).applyMatrix4(V), firm = (p: V3, rad: number) => { const q = world(p); solid.push({ x: q.x, z: q.z, r: rad }) }
  // ---- the ring: it stands before the fence, and the lake lies in the middle of it
  const D = 8.35, C = 3.12, OUTER = 3.28, INNER = 2.94, S = 108, step1 = (Math.PI * 2) / S
  for (let i = 0; i < S; i++) {
    const a = (i + 0.5) * step1, P = V.clone().multiply(move(0, C, D)).multiply(new THREE.Matrix4().makeRotationZ(-a)), v = 0.92 + 0.16 * r()
    metal.box(P, 0, (OUTER + INNER) / 2, 0, OUTER * step1 * 1.02, OUTER - INNER, 0.5, [BRONZE[0] * v, BRONZE[1] * v, BRONZE[2] * v])
    strip.box(P, 0, INNER - 0.008, 0, INNER * step1 * 1.02, 0.012, 0.07)
  }
  stone.box(V, 0, 0.16, D, 3.3, 0.34, 1.05, STONE); stone.box(V, 0, 0.02, D, 3.7, 0.12, 1.4, [0.3, 0.285, 0.26])
  for (const x of [-1.3, 0, 1.3]) firm([x, 0, D], 0.62)
  { const q = world([0, 3.1, D - 1.7]); glow(q.x, q.y, q.z, [1, 0.7, 0.42], 15, 17) }
  // ---- the fire in its steel bowl, with log seats around it
  const F = V.clone().multiply(move(...FIRE)), bowl = new THREE.LatheGeometry([[0.02, 0.12], [0.3, 0.14], [0.56, 0.3], [0.7, 0.52], [0.72, 0.54], [0.68, 0.54], [0.52, 0.34], [0.02, 0.24]].map(([x, y]) => new THREE.Vector2(x, y)), 36)
  metal.put(bowl, F, [0.05, 0.045, 0.042]); metal.rod(F, [0, 0, 0], [0, 0.16, 0], 0.34, 0.26, [0.05, 0.045, 0.042], 24)
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + r(), t = 0.42; odd.rod(F, [Math.sin(a) * t, 0.42, Math.cos(a) * t], [-Math.sin(a) * 0.1, 0.62 + r() * 0.1, -Math.cos(a) * 0.1], 0.06, 0.05, [0.045, 0.028, 0.018], 7) }
  firm(FIRE, 0.75)
  for (const a of [0.55, 1.75, 2.95, 4.15]) { const p: V3 = [FIRE[0] + Math.sin(a) * 1.75, 0, FIRE[2] + Math.cos(a) * 1.75], q = V.clone().multiply(move(...p)), k = 0.85 + r() * 0.3; odd.rod(q, [0, 0, 0], [0, 0.46, 0], 0.27, 0.25, [0.17 * k, 0.11 * k, 0.07 * k], 14); odd.put(new THREE.CircleGeometry(0.245, 14).rotateX(-Math.PI / 2), q.clone().multiply(move(0, 0.464, 0)), [0.5 * k, 0.36 * k, 0.2 * k]); firm(p, 0.24) }
  const hearth = world([FIRE[0], 0.42, FIRE[2]]), blaze = flames(hearth); glow(hearth.x, hearth.y + 0.75, hearth.z, [1, 0.42, 0.13], 44, 15, { day: 0.25, flicker: 0.4 })
  // ---- strings of small lamps from the top of the ring to posts along the fence
  const top: V3 = [0, C + OUTER, D], poles = [-1.02, 0.98, 1.72, 2.42, 3.1].map((a) => at(a, VIEW.r - 0.35, 3.7)), bulbs: V3[] = []
  for (const p of poles) { odd.rod(V, [p[0], -0.7, p[2]], [p[0], 3.8, p[2]], 0.06, 0.05, [0.1, 0.065, 0.04], 9) }
  const string = (a: V3, b: V3, sag: number) => { const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.62), at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < n; i++) { odd.rod(V, at(i / n), at((i + 1) / n), 0.009, 0.009, [0.02, 0.02, 0.02], 4); if (i) bulbs.push(at(i / n)) } }
  string(top, poles[0], 0.75); string(top, poles[1], 0.75); for (let i = 1; i < poles.length - 1; i++) string(poles[i], poles[i + 1], 0.55)
  const drop = new THREE.SphereGeometry(0.052, LIGHT ? 6 : 10, LIGHT ? 5 : 8); for (const b of bulbs) lamp.put(drop, V.clone().multiply(move(b[0], b[1] - 0.075, b[2])), [1, 1, 1])
  for (const a of [1.35, 2.05]) { const q = world(at(a, VIEW.r - 0.9, 3)); glow(q.x, q.y, q.z, [1, 0.68, 0.38], 26, 14) }
  // ---- stone troughs full of flowers on both sides of the ring
  const petal = new THREE.IcosahedronGeometry(1, 0), leaf = new THREE.PlaneGeometry(1, 1), COLORS: V3[] = [[0.62, 0.02, 0.03], [0.7, 0.62, 0.56], [0.36, 0.08, 0.42], [0.72, 0.4, 0.03]]
  for (const [x, z, a] of [[-2.55, D, 0], [2.55, D, 0], [-3.3, -9.3, 0.33]] as const) {
    const P = V.clone().multiply(move(x, 0, z)).multiply(turn(0, a, 0)); stone.box(P, 0, 0.26, 0, 1.25, 0.52, 0.56, STONE); stone.box(P, 0, 0.53, 0, 1.33, 0.07, 0.64, [0.42, 0.4, 0.36]); firm([x, 0, z], 0.55)
    for (let i = 0; i < (LIGHT ? 180 : 420); i++) { const u = (r() - 0.5) * 1.2, v = (r() - 0.5) * 0.52, h = 0.62 + (1 - (u / 0.7) ** 2) * 0.2 * r() + r() * 0.06, k = 0.6 + r() * 0.6, M = P.clone().multiply(move(u, h, v)).multiply(turn(r() * 6, r() * 6, r() * 6)); if (r() < 0.55) odd.put(leaf, M.multiply(new THREE.Matrix4().makeScale(0.09, 0.1, 1)), [0.045 * k, 0.11 * k, 0.025 * k]); else { const c = COLORS[(Math.floor(u * 2.2 + 7) + (r() < 0.2 ? 1 : 0)) % 4]; odd.put(petal, M.multiply(new THREE.Matrix4().makeScale(0.032, 0.022, 0.032)), [c[0] * k, c[1] * k, c[2] * k]) } }
  }
  const colours = plain(0.7); colours.side = THREE.DoubleSide
  near.add(paving(), metal.mesh(plain(0.42, 0.75)), stone.mesh(plain(0.85)), odd.mesh(colours), lamp.mesh(shining([1, 0.66, 0.32], 7, 0.12), false), strip.mesh(shining([1, 0.7, 0.42], 4.5, 0.35), false), blaze.o)
  const sky = balloons(); group.add(near, sky.group)
  return { group, near, update(cam: THREE.Vector3, t: number) { near.visible = Math.hypot(cam.x - VIEW.x, cam.z - VIEW.z) < 700; if (near.visible) blaze.face(cam); sky.move(t) } }
}
