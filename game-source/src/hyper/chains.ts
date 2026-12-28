/** Snow chains: a net of links round every tyre. They come out of the rubber when it snows and go back when it thaws. */
import * as THREE from 'three/webgpu'
import { P } from './phone'

type V3 = [number, number, number]
/** One link: a bent wire of steel, stretched along z. */
function link(wire: number, round: number, turn: number) {
  const pos: number[] = [], nor: number[] = [], ix: number[] = [], W = 0.0105, L = 0.011
  for (let i = 0; i < round; i++) {
    const a = (i / round) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), cy = c * W, cz = s * W + Math.sign(Math.round(s * 100)) * L
    for (let j = 0; j < turn; j++) { const b = (j / turn) * 2 * Math.PI, o = Math.cos(b), u = Math.sin(b); pos.push(u * wire, cy + c * o * wire, cz + s * o * wire); nor.push(u, c * o, s * o) }
  }
  for (let i = 0; i < round; i++) for (let j = 0; j < turn; j++) { const a = i * turn + j, b = ((i + 1) % round) * turn + j, c = i * turn + ((j + 1) % turn), d = ((i + 1) % round) * turn + ((j + 1) % turn); ix.push(a, c, b, b, c, d) }
  return { pos, nor, ix }
}

/** The chains of all four wheels, where the wheels are. `aOut` is the way out of the rubber. */
export function chains(tyre: THREE.BufferGeometry, axles: number[]) {
  const p = tyre.getAttribute('position'), one = P.boulder > 1 ? link(0.0042, 10, 5) : link(0.0045, 6, 3), pos: number[] = [], nor: number[] = [], out: number[] = [], ix: number[] = []
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3()
  for (const side of [1, -1]) for (const b of [0, 1]) {
    const cz = axles[b * 2], cy = axles[b * 2 + 1], pts: [number, number][] = []
    for (let i = 0; i < p.count; i++) if (p.getX(i) * side > 0 && p.getZ(i) > 0 === !b) pts.push([p.getX(i) * side, Math.hypot(p.getY(i) - cy, p.getZ(i) - cz)])
    const R = Math.max(...pts.map((q) => q[1])), wide = pts.filter((q) => q[1] > R * 0.75), x1 = Math.max(...wide.map((q) => q[0])), x0 = Math.min(...wide.map((q) => q[0])), BINS = 24
    // how far out the rubber is at each place across the tyre
    const top = Array.from({ length: BINS + 1 }, (_, k) => { const x = x0 + ((x1 - x0) * k) / BINS, near = wide.filter((q) => Math.abs(q[0] - x) < (x1 - x0) / BINS); return near.length ? Math.max(...near.map((q) => q[1])) : R })
    // a path over the tyre from the outer side to the inner one: place across it, distance from the axle, and which way is out
    const path: [number, number, number, number][] = [[x1 + 0.004, R * 0.84, 1, 0]]
    for (let k = BINS - 1; k > 0; k--) path.push([x0 + ((x1 - x0) * k) / BINS, top[k] + 0.004, 0, 1])
    path.push([x0 - 0.004, R * 0.84, -1, 0])
    const far = [0]; for (let k = 1; k < path.length; k++) far.push(far[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]))
    const at = (t: number): [number, number, number, number] => { const d = Math.max(0, Math.min(1, t)) * far.at(-1)!; let k = 0; while (k < far.length - 2 && far[k + 1] < d) k++; const f = (d - far[k]) / (far[k + 1] - far[k]); return path[k].map((q, i) => q + (path[k + 1][i] - q) * f) as [number, number, number, number] }
    const place = (t: number, a: number) => { const [x, r, ox, or] = at(t), c = Math.cos(a), s = Math.sin(a), l = Math.hypot(ox, or) || 1; return { p: [x * side, cy + c * r, cz + s * r] as V3, o: [(ox * side) / l, (c * or) / l, (s * or) / l] as V3 } }
    /** Lays links along a line of places. */
    const lay = (f: (u: number) => { p: V3; o: V3 }, n: number) => {
      for (let i = 0; i < n; i++) {
        const q = f((i + 0.5) / n), a = f(i / n), c = f((i + 1) / n), from = pos.length / 3
        Z.set(c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]).normalize(); X.set(...q.o); X.addScaledVector(Z, -X.dot(Z)).normalize(); Y.crossVectors(Z, X)
        // every other link stands up, leaning a little
        const lean = i % 2 ? 0.95 : -0.35, C = Math.cos(lean), S = Math.sin(lean), x = X.clone().multiplyScalar(C).addScaledVector(Y, S), y = Y.clone().multiplyScalar(C).addScaledVector(X, -S)
        m.makeBasis(x, y, Z)
        for (let j = 0; j < one.pos.length; j += 3) { v.set(one.pos[j], one.pos[j + 1], one.pos[j + 2]).applyMatrix4(m); pos.push(v.x + q.p[0], v.y + q.p[1], v.z + q.p[2]); v.set(one.nor[j], one.nor[j + 1], one.nor[j + 2]).applyMatrix4(m); nor.push(v.x, v.y, v.z); out.push(...q.o) }
        for (const k of one.ix) ix.push(from + k)
      }
    }
    const N = 9, step = (2 * Math.PI) / N, slant = Math.hypot(far.at(-1)!, step * R)
    // two lines that cross in the middle of the tread make a net of diamonds
    for (let k = 0; k < N; k++) for (const w of [1, -1]) lay((u) => place(u, k * step + w * step * (u - 0.5)), Math.round(slant / 0.036))
    for (const t of [0, 1]) if (t === 0 || P.boulder > 1) lay((u) => place(t, u * 2 * Math.PI), Math.round((2 * Math.PI * R * 0.84) / 0.036 / 2) * 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 3)); g.setIndex(ix)
  return g
}
