import * as THREE from 'three'

/**
 * The bodywork is a loft. Six feature lines run nose to tail and every
 * cross-section is a spline through them, so changing one number reshapes
 * a whole crease. Metres; +z is forward, +y is up, y = 0 is the floor.
 */
export const AXLE = { front: 1.38, rear: -1.37 }
export const WHEEL = {
  front: { r: 0.345, width: 0.27, x: 0.835, arch: 0.368 },
  rear: { r: 0.36, width: 0.34, x: 0.82, arch: 0.384 },
}
export const NOSE = 2.3
export const TAIL = -2.35

// prettier-ignore
const Z =      [2.30, 2.12, 1.75, 1.38, 1.00, 0.55, 0.00, -0.5, -0.95, -1.37, -1.80, -2.10, -2.35]
// prettier-ignore
const LINES: [number[], number[]][] = [
  // sill
  [[.64, .86, .95, .97, .91, .87, .87, .90, .97, 1.00, .98, .93, .86],
   [.17, .14, .12, .12, .12, .12, .12, .12, .13, .14, .20, .30, .42]],
  // waist, pulled in behind the front wheel to feed the side intake
  [[.68, .90, .985, 1.00, .92, .835, .81, .875, .985, 1.02, 1.00, .95, .885],
   [.235, .28, .34, .37, .37, .36, .37, .40, .44, .46, .49, .54, .585]],
  // shoulder
  [[.67, .875, .965, .982, .94, .895, .89, .93, .99, 1.01, .985, .935, .87],
   [.30, .43, .62, .705, .675, .615, .605, .655, .755, .80, .795, .765, .73]],
  // fender crest
  [[.56, .73, .80, .815, .80, .785, .78, .80, .83, .84, .82, .78, .73],
   [.335, .505, .725, .815, .775, .685, .665, .735, .85, .90, .88, .835, .785]],
  // valley between fender and centre body
  [[.36, .45, .47, .48, .52, .58, .60, .58, .52, .48, .46, .44, .42],
   [.34, .435, .545, .615, .655, .665, .66, .70, .755, .77, .765, .755, .745]],
  // centreline
  [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
   [.345, .465, .585, .675, .745, .775, .775, .79, .81, .805, .79, .775, .755]],
]

/** Monotone cubic interpolation (Fritsch–Carlson): smooth, never overshoots. */
export function curve(xsIn: number[], ysIn: number[]) {
  const flip = xsIn[0] > xsIn[xsIn.length - 1]
  const xs = flip ? [...xsIn].reverse() : xsIn
  const ys = flip ? [...ysIn].reverse() : ysIn
  const n = xs.length
  const d = Array.from({ length: n - 1 }, (_, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const m = xs.map((_, i) => {
    if (i === 0) return d[0]
    if (i === n - 1) return d[n - 2]
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])
  })
  return (x: number) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = (x - xs[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]
    )
  }
}

const lines = LINES.map(([x, y]) => [curve(Z, x), curve(Z, y)] as const)
export const T_MAX = LINES.length - 1

/** Plan-view rounding of the nose and tail. */
const sweep = (z: number, x: number) => {
  const f = THREE.MathUtils.smoothstep(z, 1.76, NOSE)
  const r = THREE.MathUtils.smoothstep(-z, 1.85, -TAIL)
  return z - f * 0.55 * x * x + r * 0.12 * x * x
}

/** Point on the right half of the body. t: 0 sill … 5 centreline. */
export function body(z: number, t: number, out = new THREE.Vector3()) {
  const tc = THREE.MathUtils.clamp(t, 0, T_MAX)
  const i = Math.min(Math.floor(tc), T_MAX - 1)
  const f = tc - i
  const p = (k: number, a: 0 | 1) => {
    if (k < 0) return 2 * lines[0][a](z) - lines[1][a](z)
    if (k > T_MAX) return a === 0 ? -lines[T_MAX - 1][0](z) : lines[T_MAX - 1][1](z)
    return lines[k][a](z)
  }
  const cr = (a: 0 | 1) => {
    const p0 = p(i - 1, a), p1 = p(i, a), p2 = p(i + 1, a), p3 = p(i + 2, a)
    return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)
  }
  const x = cr(0)
  return out.set(x, cr(1), sweep(z, x))
}

/** Outward unit normal on the right half. */
export function bodyNormal(z: number, t: number) {
  const e = 0.004
  const a = body(z + e, t).sub(body(z - e, t))
  const b = body(z, Math.min(t + e, T_MAX)).sub(body(z, Math.max(t - e, 0)))
  return b.cross(a).normalize()
}

const cz =     [1.32, 1.10, 0.85, 0.50, 0.10, -0.30, -0.80, -1.30, -1.80, -2.12]
const roofY = curve(cz, [.66, .765, .895, 1.03, 1.105, 1.115, 1.055, .955, .845, .77])
const roofW = curve(cz, [.30, .44, .55, .64, .675, .665, .555, .375, .20, .07])
export const CANOPY = { front: cz[0], rear: cz[cz.length - 1] }

/** Teardrop canopy. a: 0 right base … π left base. */
export function canopy(z: number, a: number, out = new THREE.Vector3()) {
  const base = 0.56
  const c = Math.cos(a)
  const s = Math.sin(a)
  const x = roofW(z) * Math.sign(c) * Math.abs(c) ** 0.86
  const y = base + (roofY(z) - base) * Math.max(s, 0) ** 0.8
  return out.set(x, y, z - 0.42 * x * x * THREE.MathUtils.smoothstep(z, -0.4, 1.0))
}
