/**
 * What a rim looks like when it turns too fast for the eye: its spokes run together into a disc. Without it the spokes would
 * jump from one place to another in every picture and seem to stand still, flicker or turn backwards.
 */
import * as THREE from 'three/webgpu'

const RINGS = 26, ROUND = 72
/**
 * Works out the disc for one rim, whose axle runs along x through (cy, cz). `sign` is the side of the car it is on, `R` how far
 * the disc reaches. Every ring lies as far out as the spokes do there, and knows how much of a turn they cover.
 */
export function whirl(rim: THREE.BufferGeometry, mine: (x: number, z: number) => boolean, cy: number, cz: number, R: number, sign: number) {
  const p = rim.getAttribute('position'), shade = rim.getAttribute('_shade'), ix = rim.index!, A = 200, out = new Float32Array(RINGS * A).fill(-1), dark = new Float32Array(RINGS * A)
  const t = [0, 1, 2].map(() => new THREE.Vector3()), ab = new THREE.Vector3(), ac = new THREE.Vector3()
  for (let i = 0; i < ix.count; i += 3) {
    t.forEach((v, k) => v.fromBufferAttribute(p, ix.getX(i + k)))
    if (!mine(t[0].x, t[0].z)) continue
    const s = [0, 1, 2].map((k) => (shade ? shade.getX(ix.getX(i + k)) : 1)), n = Math.min(60, Math.ceil(Math.max(ab.subVectors(t[1], t[0]).length(), ac.subVectors(t[2], t[0]).length(), t[1].distanceTo(t[2])) / 0.0025))
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
      const u = a / n, w = b / n, x = (t[0].x + ab.x * u + ac.x * w) * sign, y = t[0].y + ab.y * u + ac.y * w - cy, z = t[0].z + ab.z * u + ac.z * w - cz, r = Math.floor((Math.hypot(y, z) / R) * (RINGS - 0.5))
      if (r >= RINGS) continue
      const k = r * A + Math.min(A - 1, Math.floor(((Math.atan2(z, y) + Math.PI) / (2 * Math.PI)) * A))
      if (x > out[k]) { out[k] = x; dark[k] = s[0] + (s[1] - s[0]) * u + (s[2] - s[0]) * w }
    }
  }
  const ring = Array.from({ length: RINGS }, (_, r) => {
    const row = out.subarray(r * A, (r + 1) * A), top = Math.max(...row)
    let n = 0, x = 0, d = 0
    for (let k = 0; k < A; k++) if (row[k] > top - 0.045) { n++; x += row[k]; d += dark[r * A + k] }
    return { x: n ? x / n : 0, full: n / A, shade: n ? d / n : 1 }
  })
  const pos: number[] = [], nor: number[] = [], full: number[] = [], index: number[] = []
  for (let r = 0; r < RINGS; r++) {
    const a = ring[Math.max(0, r - 1)], b = ring[Math.min(RINGS - 1, r + 1)], x = (a.x + ring[r].x * 2 + b.x) / 4, rad = (r / (RINGS - 1)) * R, slope = Math.max(-0.8, Math.min(0.8, (b.x - a.x) / ((2 * R) / (RINGS - 1)))), l = Math.hypot(1, slope)
    for (let k = 0; k <= ROUND; k++) {
      const c = Math.cos((k / ROUND) * 2 * Math.PI), s = Math.sin((k / ROUND) * 2 * Math.PI), at = r * (ROUND + 1) + k
      pos.push(x * sign, cy + c * rad, cz + s * rad); nor.push(sign / l, (-slope * c) / l, (-slope * s) / l); full.push(ring[r].full, ring[r].shade, rad)
      if (r && k) { const o = at - ROUND - 1; if (sign > 0) index.push(o - 1, at - 1, o, o, at - 1, at); else index.push(o - 1, o, at - 1, o, at, at - 1) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aFull', new THREE.Float32BufferAttribute(full, 3)); g.setIndex(index)
  return g
}
