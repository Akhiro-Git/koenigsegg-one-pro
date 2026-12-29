/**
 * The doors. They open the way the real ones do: an arm swings them out and forwards while they turn a quarter round its end, until
 * they stand upright beside the front wheel. The car stays one shape: the graphics card moves the points that belong to a door.
 */
import * as THREE from 'three/webgpu'
import { light, T, type N } from './kit'
import { LIGHT } from './level'
const { attribute, uniform, vec3, vec4, mix, float, select, positionGeometry, normalGeometry, normalLocal, positionPrevious, smoothstep, varying, step, Fn } = T

/** Which points of each part belong to 1 the left door, 2 the right door, 3 the left arm, 4 the right arm, 0 none: the number, how many points in a row, and so on. Made by tools/doors/find.mjs. */
const PARTS: Record<string, number[]> = LIGHT
  ? { Body: [0, 1969, 2, 755, 1, 769, 0, 3185, 1, 526, 2, 522, 0, 5893], InCarbonFiber: [0, 279, 1, 900, 2, 893, 0, 3930, 2, 293, 1, 292, 0, 1289], Cockpit: [0, 8609, 1, 254, 0, 1358, 2, 254, 0, 897, 1, 196, 2, 199, 0, 1178, 1, 47, 2, 48, 0, 1164], Steel: [0, 2209, 3, 182, 4, 163, 0, 112, 1, 34, 2, 36, 0, 87, 2, 9, 0, 18, 1, 9, 0, 923, 1, 180, 2, 277, 1, 110, 0, 3911, 1, 902, 3, 832, 4, 818, 2, 844] }
  : { Body: [0, 3548, 2, 1262, 1, 1262, 0, 5795, 1, 811, 2, 811, 0, 11223], InCarbonFiber: [0, 626, 1, 1583, 2, 1583, 0, 8851, 2, 487, 1, 487, 0, 2543], Cockpit: [0, 15758, 1, 502, 0, 2731, 2, 502, 0, 1937, 1, 221, 2, 221, 0, 2165, 1, 81, 2, 81, 0, 1947], Steel: [0, 6683, 3, 328, 4, 272, 0, 346, 1, 175, 2, 169, 0, 197, 2, 29, 0, 85, 1, 25, 0, 1491, 1, 555, 2, 566, 1, 206, 0, 11046, 1, 2120, 3, 2151, 4, 1589, 2, 1405] }
export const DOORED = Object.keys(PARTS)

/** On the left side: where the arm turns in the body, and the end of the arm, that carries the door. */
const ROOT = new THREE.Vector3(0.80, 0.378, 0.835), END = new THREE.Vector3(0.80, 0.378, 0.523)
const SWING = THREE.MathUtils.degToRad(78), LIFT = Math.PI / 2, TOE = THREE.MathUtils.degToRad(8), SLIDE = 0.085
const mats = Array.from({ length: 4 }, () => ({ now: uniform(new THREE.Matrix4()), was: uniform(new THREE.Matrix4()) }))
/** How far the doors are open, left and right. */
const ajar = uniform(new THREE.Vector2())
const { smoothstep: soft } = THREE.MathUtils

/** The places of the left door and its arm when it is open by `k`, from 0 to 1. */
export function pose(k: number) {
  const a = SWING * soft(k, 0, 0.62), t = LIFT * soft(k, 0.22, 1), y = TOE * soft(k, 0.1, 0.8), at = (v: THREE.Vector3, s = 1) => new THREE.Matrix4().makeTranslation(v.x * s, v.y * s, v.z * s)
  const arm = new THREE.Matrix4().makeTranslation(SLIDE * soft(k, 0, 0.5), 0, 0).multiply(at(ROOT)).multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(at(ROOT, -1))
  const door = at(END.clone().applyMatrix4(arm)).multiply(new THREE.Matrix4().makeRotationY(y)).multiply(new THREE.Matrix4().makeRotationX(t)).multiply(at(END, -1))
  return { door, arm }
}
const flip = new THREE.Matrix4().makeScale(-1, 1, 1), other = (m: THREE.Matrix4) => flip.clone().multiply(m).multiply(flip)

/** Marks the points of a part that move with a door. */
export function mark(g: THREE.BufferGeometry, part: string) {
  const runs = PARTS[part], f = new Float32Array(g.getAttribute('position').count)
  let i = 0
  for (let r = 0; r < runs.length; r += 2) { f.fill(runs[r], i, i + runs[r + 1]); i += runs[r + 1] }
  if (i !== f.length) { console.error(`The doors do not fit the model: ${part} has ${f.length} points, not ${i}`); f.fill(0) } // a door that stays shut is better than a torn one
  g.setAttribute('aDoor', new THREE.BufferAttribute(f, 1))
}
/** Where a point is and which way it faces with the doors as they are now. `p` and `n`: the same before. */
export function hinged(p: N = positionGeometry, n: N = normalGeometry) {
  const id = attribute('aDoor', 'float'), of = (what: 'now' | 'was') => select(id.lessThan(1.5), mats[0][what], select(id.lessThan(2.5), mats[1][what], select(id.lessThan(3.5), mats[2][what], mats[3][what]))) as N
  const on = id.greaterThan(0.5)
  return {
    p: Fn(() => {
      normalLocal.assign(select(on, of('now').mul(vec4(n, 0)).xyz, n)); positionPrevious.assign(select(on, of('was').mul(vec4(p, 1)).xyz, p))
      return select(on, of('now').mul(vec4(p, 1)).xyz, p)
    })(),
    n: select(on, of('now').mul(vec4(n, 0)).xyz, n) as N,
  }
}
/** Eyes get used to the dark deep inside the cabin, and more so in the footwell. */
export const lift = (at: N, door: N): N => mix(smoothstep(0.82, 0.5, at.x.abs()).mul(1.9).add(smoothstep(0.55, 0.3, at.y).mul(smoothstep(0.66, 0.5, at.x.abs())).mul(2.2)).add(0.9), 0.9, door)
/** How far the door on this side of the car is open, for places on the car. */
export const beside = (at: N): N => at.x.greaterThan(0).select(ajar.x, ajar.y)
/** Daylight that comes in where a door is open. `at`: the place on the closed car. `door`: 1 for the points that belong to a door. `floor`: also down to the carpet. */
export function daylight(at: N, face: N, door: N | false, floor = false) {
  const k = beside(at), side = at.x.abs()
  const room = smoothstep(0.02, 0.62, side).mul(0.7).add(0.3).mul(step(side, 0.93)).mul(floor ? smoothstep(0.04, 0.1, at.y) : smoothstep(0.12, 0.3, at.y)).mul(smoothstep(-1.0, -0.62, at.z)).mul(floor ? smoothstep(1.12, 0.98, at.z) : smoothstep(0.95, 0.72, at.z))
  const mine = door || float(0)
  const open = room.max(mine).mul(k)
  // the lamp sits in the roof between the seats: what faces it and is near it gets the most, a door that stands outside the least
  const to = vec3(0, 1.0, -0.12).sub(at) as N, far = to.length()
  const lit = face.normalize().dot(to.div(far)).mul(0.75).add(0.25).max(0.06).div(far.mul(far).mul(5).add(0.5)).mul(mix(1, 0.4, mine))
  /** The shine of the lamp on leather and carbon. */
  const gleam = (rough: N): N => {
    const eye = varying(T.modelWorldMatrixInverse.mul(vec4(T.cameraPosition, 1)).xyz).sub(at).normalize() as N, half = eye.add(to.div(far)).normalize()
    return face.normalize().dot(half).max(0).pow(mix(70, 9, rough)).mul(mix(0.05, 0.012, rough)).div(far.mul(far).mul(3).add(0.5)).mul(open).mul(mine.oneMinus()).mul(light.night)
  }
  return { in: open, /** The lamp in the cabin, for the evening and the night. */ lamp: open.mul(light.night).mul(lit), gleam }
}

let last = [-1, -1], still = false
export const doors = {
  /** `l`, `r`: how far each door is open, from 0 to 1. Called for every picture. */
  set(l: number, r: number) {
    if (l === last[0] && r === last[1]) { if (!still) { still = true; for (const m of mats) m.was.value.copy(m.now.value) } return }
    last = [l, r]; still = false
    for (const m of mats) m.was.value.copy(m.now.value)
    const a = pose(l), b = l === r ? a : pose(r)
    mats[0].now.value.copy(a.door); mats[2].now.value.copy(a.arm); mats[1].now.value.copy(other(b.door)); mats[3].now.value.copy(other(b.arm))
    ajar.value.set(soft(l, 0, 0.6), soft(r, 0, 0.6))
  },
}
