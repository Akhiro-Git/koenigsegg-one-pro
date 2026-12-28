/** Other rims for the car. Each keeps the barrel of the original wheel and gets spokes of its own. */
import * as THREE from 'three/webgpu'

export const RIMS = { original: { label: 'Original' }, twin: { label: 'Twin spoke' }, mesh: { label: 'Mesh' }, turbine: { label: 'Turbine' }, aero: { label: 'Aero disc' } } as const
export type Rim = keyof typeof RIMS

/** One blade from the hub to the edge: by how much it is turned, half its width and how thick it is, all by the share of the way out. */
type Blade = { from: number; turn: (t: number) => number; half: (t: number, r: number) => number; thick: number; start?: number; dish?: number }
function blades(kind: Rim, hand: number): Blade[] {
  const round = (n: number, f: (a: number, i: number) => Blade | Blade[]) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i)).flat()
  if (kind === 'twin') return round(5, (a) => [-1, 1].map((s) => ({ from: a, turn: (t) => s * (0.13 + 0.12 * t), half: (t) => 0.0145 - 0.003 * t, thick: 0.034 })))
  if (kind === 'mesh') return round(10, (a) => [-1, 1].map((s) => ({ from: a, turn: (t) => s * 0.44 * t ** 0.85, half: (t) => 0.0075 + 0.0015 * (1 - t), thick: 0.024 })))
  if (kind === 'turbine') return round(14, (a) => ({ from: a, turn: (t) => hand * 0.62 * t ** 1.25, half: (t) => 0.009 + 0.017 * t, thick: 0.03 }))
  return round(10, (a) => ({ from: a, turn: () => 0, half: (t, r) => r * Math.tan(Math.PI / 10) * (0.96 - 0.3 * Math.max(0, Math.sin((t - 0.12) * 3.4)) ** 3), thick: 0.016, dish: 0.35 }))
}

/** `axles`: z and y of the front one, then of the rear one. */
export function madeRims(rim: THREE.BufferGeometry, axles: number[], kind: Rim): THREE.BufferGeometry {
  const p = rim.getAttribute('position'), n = rim.getAttribute('normal'), uv = rim.getAttribute('uv'), sh = rim.getAttribute('_shade'), ix = rim.index!
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [], shade: number[] = [], index: number[] = []
  const [fz, fy, rz, ry] = axles, far = (i: number) => { const b = p.getZ(i) > 0; return Math.hypot(p.getY(i) - (b ? fy : ry), p.getZ(i) - (b ? fz : rz)) }
  const R = [0, 0], spot = uv ? [uv.getX(0), uv.getY(0)] : [0, 0]
  for (let i = 0; i < p.count; i++) { const b = p.getZ(i) > 0 ? 0 : 1; R[b] = Math.max(R[b], far(i)) }
  // the barrel stays; the lip and the hub tell where the new face has to lie
  const lip = [[0, 0], [0, 0]], hub = [[0, 0], [0, 0]], map = new Map<number, number>()
  for (let i = 0; i < p.count; i++) { const b = p.getZ(i) > 0 ? 0 : 1, s = p.getX(i) > 0 ? 1 : 0, d = far(i) / R[b], x = Math.abs(p.getX(i)); if (d > 0.93) lip[b][s] = Math.max(lip[b][s], x); if (d < 0.2) hub[b][s] = Math.max(hub[b][s], x) }
  const keep = (i: number) => { let k = map.get(i); if (k === undefined) { k = pos.length / 3; map.set(i, k); pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); shade.push(sh ? sh.getX(i) : 1) } return k }
  for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((k) => ix.getX(i + k)); if (t.every((k) => far(k) > R[p.getZ(k) > 0 ? 0 : 1] * 0.86)) index.push(...t.map(keep)) }
  const add = (g: THREE.BufferGeometry, dark = 1) => { const q = g.getAttribute('position'), m = g.getAttribute('normal'), at = pos.length / 3; for (let i = 0; i < q.count; i++) { pos.push(q.getX(i), q.getY(i), q.getZ(i)); nor.push(m.getX(i), m.getY(i), m.getZ(i)); uvs.push(...spot); shade.push(dark) } for (let i = 0; i < g.index!.count; i++) index.push(at + g.index!.getX(i)) }
  for (const b of [0, 1]) for (const s of [0, 1]) {
    const side = s ? 1 : -1, cy = b ? ry : fy, cz = b ? rz : fz, reach = R[b] * 0.925, edge = lip[b][s] - 0.012, mid = Math.min(hub[b][s] || edge - 0.05, edge - 0.028), N = 16
    // how far out the face lies: hollow, and rising to the lip
    const face = (r: number, dish = 1) => mid + (edge - mid) * (dish < 1 ? 0.55 + 0.45 * (r / reach) ** 2 : (r / reach) ** 1.9)
    for (const w of blades(kind, side)) {
      const start = w.start ?? 0.028, P: number[] = [], I: number[] = []
      // the outline across a blade: a flat face with slanting edges, and sides that go in deep
      const across: [number, number][] = [[-1, -1], [-0.94, -0.16], [-0.94, -0.16], [-0.62, 0], [-0.62, 0], [0.62, 0], [0.62, 0], [0.94, -0.16], [0.94, -0.16], [1, -1]]
      for (let i = 0; i <= N; i++) {
        const t = i / N, r = start + (reach - start) * t, a = w.from + w.turn(t), h = w.half(t, r), e = 0.0025, a2 = w.from + w.turn(Math.min(1, t + e)), r2 = start + (reach - start) * Math.min(1, t + e)
        // along the blade, so that it keeps its width where it bends
        let dy = Math.cos(a2) * r2 - Math.cos(a) * r, dz = Math.sin(a2) * r2 - Math.sin(a) * r; const l = Math.hypot(dy, dz) || 1; dy /= l; dz /= l
        if (l < 1e-6 || i === N) { dy = Math.cos(a); dz = Math.sin(a) }
        for (const [u, d] of across) P.push(side * (face(r, w.dish) + d * w.thick), cy + Math.cos(a) * r - dz * u * h, cz + Math.sin(a) * r + dy * u * h)
      }
      const K = across.length
      for (let i = 0; i < N; i++) for (let k = 0; k < K; k += 2) { const o = i * K + k, q = o + K; if (side > 0) I.push(o, o + 1, q, q, o + 1, q + 1); else I.push(o, q, o + 1, q, q + 1, o + 1) }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals()
      // whichever way the blade was wound, its face has to look outwards
      const m = g.getAttribute('normal'), out = m.getX(Math.floor(N / 2) * K + 4) * side
      if (out < 0) { for (let i = 0; i < m.count; i++) m.setXYZ(i, -m.getX(i), -m.getY(i), -m.getZ(i)); for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I) }
      add(g)
    }
    // the cap in the middle, five bolts around it, and a ring that ties the spokes to the barrel
    const turned = (profile: [number, number][], round: number) => { const g = new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), round); g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2); g.translate(0, cy, cz); return g }
    const big = kind === 'aero' ? 0.05 : 0.058
    add(turned([[big, mid - 0.05], [big, mid + 0.002], [big, mid + 0.002], [big - 0.006, mid + 0.008], [0.036, mid + 0.008], [0.034, mid + 0.02], [0.034, mid + 0.02], [0.028, mid + 0.026], [0.0005, mid + 0.027]], 28))
    add(turned([[reach * 0.955, edge - 0.035], [reach * 0.955, edge - 0.004], [reach * 0.955, edge - 0.004], [reach * 0.97, edge], [R[b] * 0.955, edge + 0.002]], 72), 0.9)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); if (sh) g.setAttribute('_shade', new THREE.Float32BufferAttribute(shade, 1)); g.setIndex(index)
  return g
}
