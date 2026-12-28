import * as THREE from 'three'

const c = (v: string) => ({ value: new THREE.Color(v) })
const n = (value = 0) => ({ value })
/** Uniforms shared by every car material. */
export const look = {
  uUnder: c('#fff'), uPaint: c('#fff'), uAccent: c('#fff'), uWheel: c('#fff'),
  uPaintMR: { value: new THREE.Vector2(0, 0.5) }, uAccentMR: { value: new THREE.Vector2() }, uWheelMR: { value: new THREE.Vector2() },
  uBare: n(1), uFlow: n(-9), uTrace: n(-9), uRim: n(), uGhost: n(), uCabin: n(), uHead: n(), uTail: n(), uSpin: n(),
  uAxles: { value: new THREE.Vector4() }, // front z, front y, rear z, rear y
}
