// Finds the pieces of the car model that belong to the doors, and writes for every corner of every part: 0 body, 1 left door, 2 right door, 3 left arm, 4 right arm.
// node tools/doors/find.mjs <info.json with the boxes of the pieces> <car.glb> <out.json>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import { dequantize } from '@gltf-transform/functions'; import fs from 'node:fs'
const [, , boxes, from, to] = process.argv
const info = JSON.parse(fs.readFileSync(boxes, 'utf8'))
// x to the left, y up, z forwards. The numbers are the pieces on the +x side
const DOOR = { Body: [4, 8], InCarbonFiber: [2, 5, 16, 25], Cockpit: [13, 26, 61], Steel: [2, 31, 34, 32, 42, 74, 142, 52, 56] }, ARM = { Steel: [1, 25, 46] }
const box = (i) => { const [, , , x0, y0, z0, x1, y1, z1] = i; return [x0, z0, -y1, x1, z1, -y0] }
const want = {}
for (const [set, id] of [[DOOR, 0], [ARM, 2]]) for (const [n, list] of Object.entries(set)) for (const q of list) { const b = box(info.find((i) => i[0] === n && i[1] === q)); (want[n] ??= []).push({ b, id: id + 1, q }, { b: [-b[3], b[1], b[2], -b[0], b[4], b[5]], id: id + 2, q }) }
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), d = await io.read(from); await d.transform(dequantize())
const parts = []
for (const node of d.getRoot().listNodes()) { const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix(); for (const p of mesh.listPrimitives()) { const a = p.getAttribute('POSITION').getArray(), n = a.length / 3, v = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) v[i * 3 + r] = M[r] * a[i * 3] + M[4 + r] * a[i * 3 + 1] + M[8 + r] * a[i * 3 + 2] + M[12 + r]; parts.push({ name: p.getMaterial().getName(), v, n, idx: p.getIndices().getArray() }) } }
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let floor = 1e9
for (const p of parts) for (let i = 0; i < p.n; i++) for (let r = 0; r < 3; r++) { const x = p.v[i * 3 + r]; if (x < lo[r]) lo[r] = x; if (x > hi[r]) hi[r] = x; if (r === 1 && p.name === 'Tyre' && x < floor) floor = x }
const k = 4.5 / (hi[2] - lo[2]), out = {}
for (const p of parts) {
  if (!want[p.name]) continue
  for (let i = 0; i < p.n; i++) { p.v[i * 3] = (p.v[i * 3] - (lo[0] + hi[0]) / 2) * k; p.v[i * 3 + 1] = (p.v[i * 3 + 1] - floor) * k; p.v[i * 3 + 2] = (p.v[i * 3 + 2] - (lo[2] + hi[2]) / 2) * k }
  const up = new Int32Array(p.n).map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, seen = new Map()
  for (let i = 0; i < p.n; i++) { const key = [0, 1, 2].map((r) => Math.round(p.v[i * 3 + r] * 2e4)).join(); const o = seen.get(key); if (o === undefined) seen.set(key, i); else up[root(i)] = root(o) }
  for (let t = 0; t < p.idx.length; t += 3) { up[root(p.idx[t])] = root(p.idx[t + 1]); up[root(p.idx[t + 1])] = root(p.idx[t + 2]) }
  const has = new Map(); for (let i = 0; i < p.n; i++) { const q = root(i); let b = has.get(q); if (!b) has.set(q, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let r = 0; r < 3; r++) { const x = p.v[i * 3 + r]; if (x < b[r]) b[r] = x; if (x > b[r + 3]) b[r + 3] = x } }
  const which = new Map()
  for (const w of want[p.name]) { let best, far = 9; for (const [q, b] of has) { const e = Math.max(...b.map((x, i) => Math.abs(x - w.b[i]))); if (e < far) { far = e; best = q } } if (far > 0.03) console.log(from, p.name, w.q, w.id, 'nothing closer than', far.toFixed(3)); if (far < 0.06) which.set(best, w.id) }
  const runs = []; let last = -1; for (let i = 0; i < p.n; i++) { const c = which.get(root(i)) ?? 0; if (c !== last) { runs.push(c, 1); last = c } else runs[runs.length - 1]++ }
  out[p.name] = { n: p.n, runs }; console.log(p.name, p.n, 'pieces', which.size, 'runs', runs.length / 2)
}
fs.writeFileSync(to, JSON.stringify(out)); console.log(to, fs.statSync(to).size)
