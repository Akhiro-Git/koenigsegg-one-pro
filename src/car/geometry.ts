import * as THREE from 'three'
import { AXLE, CANOPY, NOSE, TAIL, T_MAX, WHEEL, body, bodyNormal, canopy } from './surface'

type Fn = (u: number, v: number) => THREE.Vector3

/** Grid mesh with uvs in metres (for the carbon weave) and an optional cut mask. */
function grid(fn: Fn, nu: number, nv: number, flip = false, mask?: (p: THREE.Vector3, u: number, v: number) => number) {
  const pos: number[] = [], uv: number[] = [], cut: number[] = [], idx: number[] = []
  for (let i = 0; i <= nu; i++) {
    let arc = 0
    let prev: THREE.Vector3 | null = null
    for (let j = 0; j <= nv; j++) {
      const p = fn(i / nu, j / nv).clone()
      if (prev) arc += p.distanceTo(prev)
      prev = p
      pos.push(p.x, p.y, p.z)
      uv.push(p.z, arc)
      if (mask) cut.push(mask(p, i / nu, j / nv))
      if (i < nu && j < nv) {
        const a = i * (nv + 1) + j, b = a + nv + 1
        if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1)
        else idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (mask) g.setAttribute('aCut', new THREE.Float32BufferAttribute(cut, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const lerp = THREE.MathUtils.lerp
const mirror = (p: THREE.Vector3, s: number) => p.setX(p.x * s)

/** Distance inside a convex polygon in 2D: > 0 inside. Points counter-clockwise. */
function inside(px: number, py: number, poly: [number, number][]) {
  let d = Infinity
  poly.forEach(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length]
    const l = Math.hypot(bx - ax, by - ay)
    d = Math.min(d, ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / l)
  })
  return d
}

// Side intake ahead of the rear wheel, in (z, y).
const INTAKE: [number, number][] = [[-0.93, 0.27], [-0.62, 0.25], [-0.3, 0.42], [-0.62, 0.61], [-0.9, 0.62]]

const fullBody = (offset: number): Fn => (u, v) => {
  const z = lerp(NOSE, TAIL, u)
  const s = v * 2 - 1
  const t = (1 - Math.abs(s)) * T_MAX
  const p = body(z, t)
  if (offset) p.addScaledVector(bodyNormal(z, t), offset)
  return mirror(p, s < 0 ? 1 : -1)
}

export const bodyShell = () =>
  grid(fullBody(0), 320, 144, false, (p) => (Math.abs(p.x) > 0.7 ? -inside(p.z, p.y, INTAKE) : 0.1))

/** Dark skin just under the paint, seen through the intakes. */
export const innerShell = () => grid(fullBody(-0.07), 120, 60)

/** Positive where the canopy is glass, negative where it is painted. */
const glassMask = (p: THREE.Vector3) => {
  const ax = Math.abs(p.x)
  const rear = p.z + 0.62 - (p.y - 0.7) * 0.75
  const roof = Math.max(ax - 0.33 - Math.max(0, p.z) * 0.12, p.z - 0.34 + ax * 0.25)
  return Math.min(rear, roof)
}
export const canopyShell = () =>
  grid((u, v) => canopy(lerp(CANOPY.front, CANOPY.rear, u), v * Math.PI), 200, 120, false, glassMask)

export function cap(z: number, inset = 0) {
  const shape = new THREE.Shape()
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 60; i++) pts.push(body(z, (i / 60) * T_MAX))
  const all = [...pts, ...pts.slice(0, -1).reverse().map((p) => new THREE.Vector3(-p.x, p.y, p.z))]
  all.forEach((p, i) => (i ? shape.lineTo(p.x, p.y) : shape.moveTo(p.x, p.y)))
  const g = new THREE.ShapeGeometry(shape)
  const a = g.attributes.position
  // follow the plan-view sweep so the panel meets the body edge
  const dir = Math.sign(z)
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i)
    a.setZ(i, z - (dir > 0 ? 0.55 : -0.12) * x * x - dir * inset)
  }
  return g
}

/** A panel laid on the body surface: corners in (z, t), lifted by `lift`. */
export function patch(c: [number, number][], side: number, lift = 0.002, nu = 80, nv = 60) {
  return grid((u, v) => {
    const z = lerp(lerp(c[0][0], c[1][0], u), lerp(c[3][0], c[2][0], u), v)
    const t = lerp(lerp(c[0][1], c[1][1], u), lerp(c[3][1], c[2][1], u), v)
    return mirror(body(z, t).addScaledVector(bodyNormal(z, t), lift), side)
  }, nu, nv)
}

/** A thin line drawn on the body: shut lines, light blades, trim. */
export function trace(pts: [number, number][], side: number, r = 0.0022, lift = 0, tension = 0) {
  const dense: THREE.Vector3[] = []
  const c = new THREE.CatmullRomCurve3(pts.map(([z, t]) => new THREE.Vector3(z, t, 0)), false, 'catmullrom', tension)
  const n = pts.length * 14
  for (let i = 0; i <= n; i++) {
    const p = c.getPoint(i / n)
    dense.push(mirror(body(p.x, p.y).addScaledVector(bodyNormal(p.x, p.y), lift), side))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(dense), n * 2, r, 8)
}

/** Rolled lip where the bodywork meets each wheel arch. */
export function archLip(which: 'front' | 'rear', side: number) {
  const { arch, r } = WHEEL[which]
  const zc = AXLE[which]
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 72; i++) {
    const a = lerp(-0.62, Math.PI + 0.62, i / 72)
    const y = r + Math.sin(a) * arch
    const z = zc + Math.cos(a) * arch
    if (y < body(z, 0).y) continue
    let lo = 0, hi = 3
    for (let k = 0; k < 28; k++) {
      const m = (lo + hi) / 2
      if (body(z, m).y < y) lo = m
      else hi = m
    }
    pts.push(new THREE.Vector3((body(z, lo).x - 0.004) * side, y, z))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.0075, 10)
}

export function archLiner(which: 'front' | 'rear') {
  const g = new THREE.CylinderGeometry(WHEEL[which].arch + 0.004, WHEEL[which].arch + 0.004, 0.42, 72, 1, true)
  g.rotateZ(Math.PI / 2)
  return g
}

/** Carbon floor: splitter, skirts and wheel cut-outs in one flat blade. */
export function floorBlade(grow = 0, thickness = 0.016) {
  const right: [number, number][] = []
  const N = 120
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * body(NOSE, 0).x
    right.push([x * 1.16, NOSE - 0.55 * x * x + 0.085 + grow])
  }
  for (let i = 0; i <= N; i++) {
    const z = lerp(NOSE, -1.74, i / N)
    const p = body(z, 0)
    const near = (a: number, r: number) => Math.abs(z - a) < r + 0.02
    if (near(AXLE.front, WHEEL.front.arch) || near(AXLE.rear, WHEEL.rear.arch)) right.push([0.6, p.z])
    else {
      const nose = THREE.MathUtils.smoothstep(z, 1.6, NOSE)
      const skirt = 0.035 + 0.03 * THREE.MathUtils.smoothstep(-z, -0.6, 0.8)
      right.push([p.x + lerp(skirt, 0.1, nose) + grow, p.z + nose * (0.085 + grow)])
    }
  }
  const s = new THREE.Shape()
  right.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)))
  ;[...right].reverse().forEach(([x, z]) => s.lineTo(-x, z))
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 })
  g.rotateX(Math.PI / 2)
  return g
}

/** Cambered wing section swept across the span with a gentle droop. */
export function wing(span: number, chord: number, thick = 0.1) {
  const ring = 48
  return grid((u, v) => {
    const s = u * 2 - 1
    const a = v * Math.PI * 2
    const xc = (1 + Math.cos(a)) / 2
    const yt = 5 * thick * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4)
    const camber = -0.32 * xc * (1 - xc) + 0.1 * xc * xc
    const c = chord * (1 - 0.18 * s * s)
    return new THREE.Vector3((s * span) / 2, (camber + (Math.sin(a) >= 0 ? yt : -yt)) * c - 0.045 * s ** 4, (0.5 - xc) * c)
  }, 60, ring, true)
}

/** Shark fin whose lower edge follows the roofline. */
export function sharkFin(from: number, to: number, height: number) {
  const top: [number, number][] = [], low: [number, number][] = []
  for (let i = 0; i <= 30; i++) {
    const k = i / 30
    const z = lerp(from, to, k)
    const y = canopy(z, Math.PI / 2).y
    low.push([z, y - 0.02])
    top.push([z - 0.05 * k, y + height * Math.sin((k ** 1.5) * Math.PI * 0.5)])
  }
  return plate([...top, ...low.reverse()], 0.008)
}

/** Dark rib across the engine cover, on one side of the spine. */
export function rib(z: number, side: number, r = 0.006) {
  const pts = Array.from({ length: 20 }, (_, i) => mirror(canopy(z + 0.09 * (i / 19), lerp(1.3, 0.8, i / 19)), side))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 8)
}

export function plate(pts: [number, number][], thickness: number, bevel = 0.0015) {
  const s = new THREE.Shape()
  pts.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 })
  g.translate(0, 0, -thickness / 2)
  g.rotateY(Math.PI / 2)
  return g
}
