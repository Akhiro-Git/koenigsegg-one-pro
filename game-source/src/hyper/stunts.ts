/** The wooden ramps: boards on a frame of beams, a painted edge, arrows, and two flags that can be seen from the road. */
import * as THREE from 'three/webgpu'
import { Bag, hold, move, plain, turn, wooden } from './places'
import { dice, height, plank, RAMPS } from './world'

const RED: [number, number, number] = [0.42, 0.028, 0.02], WHITE: [number, number, number] = [0.72, 0.7, 0.65]

export function buildRamps() {
  const group = new THREE.Group(), deck = wooden('deck', 0.84, [1.75, 1.6, 1.42], 1.3), paint = plain(0.6), r = dice(91), all: { o: THREE.Group; x: number; z: number }[] = []
  paint.side = THREE.DoubleSide
  for (const p of RAMPS) {
    // the ramp's own axes: z the way the car goes, 0 at the end; y is the height in the world
    const g = new THREE.Group(), F = hold(p, 0), wood = new Bag(61), odd = new Bag(62), W = p.wide / 2, y = (z: number) => plank(p, Math.max(-p.long, Math.min(0, z)))
    const land = (x: number, z: number) => { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); return height(p.x + s * z + c * x, p.z + c * z - s * x) }, tilt = (z: number) => -Math.atan2(y(z + 0.3) - y(z - 0.3), Math.min(0, z + 0.3) - Math.max(-p.long, z - 0.3))
    const n = Math.round(p.long / 0.235), step = p.long / n
    for (let i = 0; i < n; i++) {
      const z = -p.long + (i + 0.5) * step, v = 0.72 + r() * 0.42, len = p.wide + (r() - 0.5) * 0.07
      wood.box(F, (r() - 0.5) * 0.03, y(z) - 0.025, z, len, 0.05, step - 0.014, [v, v * (0.92 + r() * 0.06), v * 0.86], turn(tilt(z), 0, 0))
    }
    // long beams under the boards, the painted boards along the edge, and the posts with their braces
    const m = Math.round(p.long / 1.2), at = (i: number) => -p.long + (p.long * i) / m
    for (let i = 0; i < m; i++) {
      const a = at(i), b = at(i + 1), mid = (a + b) / 2, slope = Math.atan2(y(b) - y(a), b - a), l = Math.hypot(b - a, y(b) - y(a))
      for (const x of [-W + 0.1, 0, W - 0.1]) wood.box(F, x, (y(a) + y(b)) / 2 - 0.15, mid, 0.09, 0.2, l + 0.02, [0.62, 0.55, 0.46], turn(-slope, 0, 0))
      for (const s of [-1, 1]) odd.box(F, s * (W + 0.03), (y(a) + y(b)) / 2 - 0.1, mid, 0.05, 0.26, l, i % 2 ? RED : WHITE, turn(-slope, 0, 0))
    }
    for (let i = 1; i * 2.4 < p.long + 0.1; i++) {
      const z = -p.long + i * 2.4 > -0.5 ? -0.14 : -p.long + i * 2.4, top = y(z) - 0.22
      for (const x of [-W + 0.1, 0, W - 0.1]) { const f = land(x, z) - 0.3; if (top > f + 0.1) wood.box(F, x, (top + f) / 2, z, 0.14, top - f, 0.14, [0.7, 0.62, 0.52]) }
      if (top - land(0, z) < 0.5) continue
      wood.box(F, 0, top - 0.02, z, p.wide - 0.1, 0.16, 0.08, [0.66, 0.58, 0.48])
      // crossed boards at the back and between the posts at the sides
      const brace = (a: [number, number, number], b: [number, number, number]) => wood.rod(F, a, b, 0.05, 0.05, [0.8, 0.7, 0.58], 4)
      if (z > -1) for (const s of [-1, 1]) brace([s * (W - 0.15), top, z + 0.1], [s * 0.1, land(s * 0.1, z) + 0.05, z + 0.1])
      for (const s of [-1, 1]) brace([s * (W - 0.06), top, z], [s * (W - 0.06), land(s * W, z - 2.2) + 0.05, z - 2.2])
    }
    // arrows on the boards
    for (const k of [0.34, 0.52, 0.7]) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * (0.12 + i * 0.2), z = -p.long * (1 - k) - i * 0.2; odd.box(F, x, y(z) + 0.004, z, 0.21, 0.006, 0.36, WHITE, turn(tilt(z), 0, 0)) }
    // flags at the foot
    for (const s of [-1, 1]) {
      const x = s * (W + 0.7), z = -p.long - 0.4, f = land(x, z), cloth = new THREE.PlaneGeometry(1.5, 0.75, 12, 3), q = cloth.getAttribute('position')
      odd.rod(F, [x, f - 0.4, z], [x, f + 3.9, z], 0.035, 0.022, WHITE, 8); odd.put(new THREE.SphereGeometry(0.05, 10, 8), F.clone().multiply(move(x, f + 3.92, z)), WHITE)
      for (let i = 0; i < q.count; i++) { const u = q.getX(i) / 1.5 + 0.5; q.setXYZ(i, 0.03 + u * 1.45, q.getY(i) * (1 - u * 0.75) - u * u * 0.16, Math.sin(u * 7 + s) * 0.11 * u) }
      cloth.computeVertexNormals(); odd.put(cloth, F.clone().multiply(move(x, f + 3.4, z)).multiply(turn(0, 0.7 - p.yaw, 0)), RED)
    }
    g.add(wood.mesh(deck), odd.mesh(paint)); group.add(g); all.push({ o: g, x: p.x, z: p.z })
  }
  return { group, update(cam: THREE.Vector3) { for (const a of all) a.o.visible = Math.hypot(cam.x - a.x, cam.z - a.z) < 460 } }
}
