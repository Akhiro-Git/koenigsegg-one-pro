import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { dice, hills, noise, ramp } from './noise'
import { BEACH, BRIDGE, coast as shore, COUNT, field, FINE, GATES, groundAt, HALF, hoodAt, inlandRoads, LAKE, landAt, measure, road, STEP, sunAt, tracks, TUNNEL, type Track } from './track'

/** Every shape on the island, built once when the game loads. */

type Edge = { off: number; y: number }
type Glow = [sun: number, sky: number, lamp: number, tunnel: number]
const wrap = (i: number) => ((i % COUNT) + COUNT) % COUNT

/** Street lamps stand along the long straight and the bridge. */
const WEST = GATES.west
const LAMP_EVERY = 14
export const lampSpots = road.map((_, i) => i).filter((i) => i % LAMP_EVERY === 4 && ((i > 20 && i < 300) || (i > BRIDGE[0] - 4 && i < BRIDGE[1] + 4)))
const lampGlow = road.map((_, i) => lampSpots.reduce((g, l) => g + Math.exp(-(((i - l) * STEP) ** 2) / 90), 0))
/** How much daylight reaches this far into the tunnel, and how close the nearest lamp is. */
export function tunnelLight(at: number) {
  const [a, b] = TUNNEL
  if (at < a || at > b) return { day: 1, lamp: 0 }
  const deep = Math.min(at - a, b - at) * STEP
  return { day: Math.exp(-deep / 9), lamp: (0.8 + 0.2 * Math.cos(((at - a) * STEP * Math.PI * 2) / 12)) * ramp(0, 10, deep) }
}
/** The light at any place on or beside the road, for the car as well as the ground. */
export function lightAt(at: number, x: number, y: number, z: number, off: number): Glow {
  const i = wrap(Math.round(at)), t = tunnelLight(at)
  return [road[i].covered ? 0 : sunAt(x, y, z), 0.12 + 0.88 * t.day, lampGlow[i] * Math.exp(-((off - 4) ** 2) / 90), t.lamp * 0.42]
}
/** The same for a car anywhere on the island. */
export function lightOn(x: number, y: number, z: number): Glow {
  const c = shore.nearest(x, z), under = road[c.index].covered
  return Math.abs(c.off) < 25 && (!under || (Math.abs(c.off) < 9.5 && y < c.y + 8)) ? lightAt(c.at, x, y, z, c.off) : [sunAt(x, y, z), 1, 0, 0]
}

/** A surface that follows the road. shape gives its outline at each point along the way. */
function along(from: number, to: number, shape: (i: number) => Edge[], glow?: (i: number, x: number, y: number, z: number, off: number) => Glow, scale = 1) {
  const pos: number[] = [], uv: number[] = [], light: number[] = [], idx: number[] = []
  const columns = shape(wrap(from)).length
  for (let i = from; i <= to; i++) {
    const p = road[wrap(i)], cx = Math.cos(p.yaw), cz = -Math.sin(p.yaw)
    let run = 0, last: Edge | undefined
    for (const s of shape(wrap(i))) {
      const x = p.x + cx * s.off, z = p.z + cz * s.off
      if (last) run += Math.hypot(s.off - last.off, s.y - last.y)
      last = s
      pos.push(x, s.y, z)
      uv.push((i * STEP) / scale, run / scale)
      light.push(...(glow ?? lightAt)(i, x, s.y + 0.6, z, s.off))
    }
    if (i > from) for (let c = 1; c < columns; c++) { const b = (i - from) * columns + c, a = b - columns; idx.push(a - 1, a, b - 1, b - 1, a, b) }
  }
  return finish(pos, uv, light, idx)
}
function finish(pos: number[], uv: number[], light: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 4))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** Flat ground gets soil and scrub, steep ground stays bare rock. */
function soil(g: THREE.BufferGeometry) {
  const n = g.getAttribute('normal')
  const top = new Float32Array(n.count)
  for (let i = 0; i < n.count; i++) top[i] = ramp(0.52, 0.8, Math.abs(n.getY(i)))
  g.setAttribute('aTop', new THREE.BufferAttribute(top, 1))
  return g
}

const INLAND = [8.6, 8.9, 9.3, 9.8, 10.4, 11.1, 12, 13, 14.2, 16, 18.5, 21.5, 25, 29, 33, 38, 43]
/** The same rows spread out over the sand, where there is a beach. */
/** Close together, because the car drives on the exact height and would show a gap above a coarser beach. */
const SANDS = [8.6, 9.6, 11, 12.5, 14, 16, 18, 20, 22, 24, 26, 28.5, 31, 34, 37, 40, 43, 46, 49, 52, 56, 60, 64, 68, 73, 80, 104, 140]
const SEAWARD = [8.6, 8.8, 9, 9.3, 9.6, 10.0, 10.4, 10.9, 11.4, 12.0, 12.6, 13.3, 14, 15.0, 16, 17.25, 18.5, 20.0, 21.5, 23.25, 25, 27.5, 30, 33.5, 37, 42.0, 44.5, 47]
/** One side of the coast. The rock is pushed in and out so that it breaks into ledges. */
function coast(side: 1 | -1) {
  const rows = side > 0 ? INLAND : SEAWARD
  const g = along(0, COUNT, (i) => rows.map((narrow, c) => {
    const p = road[i], r = side < 0 ? narrow + (SANDS[c] - narrow) * p.beach : narrow, x = p.x + Math.cos(p.yaw) * r * side, z = p.z - Math.sin(p.yaw) * r * side
    const y = landAt(i, r * side, x, z), wild = ramp(8.6, 9.6, r) * (1 - ramp(24, 40, r)) * (1 - p.bridge) * (side > 0 ? p.cliff : 1 - p.beach)
    const ledge = hills(i / 3.2 + 40, y / 2.4, 3) * 2.6 + noise(i / 9, y / 7) * 1.6
    return { off: (r + ledge * wild * (side > 0 ? 1 : 0.6)) * side, y: c === 0 ? p.y - 0.3 - p.bridge * 14 : y + (noise(i / 2.1, r * 1.7) - 0.5) * 0.9 * wild }
  }), undefined, 9)
  // the rock texture runs along the road and up the cliff
  const uv = g.getAttribute('uv'), p = g.getAttribute('position')
  for (let i = 0; i < uv.count; i++) uv.setY(i, p.getY(i) / 9)
  if (side < 0) flip(g)
  soil(g)
  if (side < 0) { // above 1 it is sand
    const top = g.getAttribute('aTop')
    for (let i = 0; i < top.count; i++) { const b = road[wrap(Math.floor(i / rows.length))].beach * ramp(0, 2, i % rows.length); top.setX(i, top.getX(i) * (1 - b) + 2 * b) }
  }
  return g
}
function flip(g: THREE.BufferGeometry) {
  const a = g.index!.array
  for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t }
  g.computeVertexNormals()
  return g
}

/** The middle of the island, in square pieces so that only those in view are drawn. */
const PIECES = 7
function hinterland() {
  const { cell, side, h } = field, n = Math.ceil((side - 1) / PIECES), pieces: THREE.BufferGeometry[] = []
  const high = (r: number, c: number) => h[Math.max(0, Math.min(side - 1, r)) * side + Math.max(0, Math.min(side - 1, c))]
  for (let pr = 0; pr < PIECES; pr++) for (let pc = 0; pc < PIECES; pc++) {
    const pos: number[] = [], uv: number[] = [], light: number[] = [], idx: number[] = [], offs: number[] = [], normal: number[] = []
    for (let v = 0, r = pr * n; r <= pr * n + n; r++) for (let c = pc * n; c <= pc * n + n; c++, v++) {
      const x = field.x + c * cell, z = field.z + r * cell, off = shore.nearest(x, z).off, y = high(r, c) - (off < FINE ? 5 : 0) // tucked under the finer ground beside the coast road
      offs.push(off)
      pos.push(x, y, z)
      uv.push((x + z) / 14, y / 14)
      // the light and shade come from the whole grid, so they run on smoothly from piece to piece
      const a = high(r, c - 1) - high(r, c + 1), b = high(r - 1, c) - high(r + 1, c), l = Math.hypot(a, 2 * cell, b)
      normal.push(a / l, (2 * cell) / l, b / l)
      light.push(off > 30 ? sunAt(x, y + 1.5, z) : 1, 1, 0, 0)
      const w = n + 1
      if (r > pr * n && c > pc * n && r < side && c < side && Math.max(offs[v], offs[v - 1], offs[v - w], offs[v - w - 1]) > FINE) idx.push(v - w - 1, v - 1, v - w, v - w, v - 1, v)
    }
    if (idx.length) {
      const g = finish(pos, uv, light, idx)
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      pieces.push(soil(g))
    }
  }
  return pieces
}

/** The road surface and the soft edge beside it, for a road through the middle of the island. */
function lane(t: Track, half: number, y: number, steps: number, scale: number) {
  const pos: number[] = [], uv: number[] = [], light: number[] = [], idx: number[] = []
  const first = t.dirt ? 0 : 1, loops = Math.round((t.count * t.step) / 13)
  t.pts.forEach((p, i) => {
    for (let c = 0; c <= steps; c++) {
      const off = half * ((c / steps) * 2 - 1), x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off
      pos.push(x, t.surface({ ...p, index: i, at: i, off, far: Math.abs(off) }, x, z) + y - (Math.abs(c / steps - 0.5) === 0.5 && scale ? 0.7 : 0), z)
      uv.push(...(scale ? [off / scale, (i * t.step) / scale] : [c / steps, (i / t.count) * loops]))
      light.push(sunAt(x, p.y + 0.8, z), 1, 0, 0)
    }
    if (i > first) for (let c = 1; c <= steps; c++) { const b = i * (steps + 1) + c, a = b - steps - 1; idx.push(a - 1, a, b - 1, b - 1, a, b) }
  })
  return finish(pos, uv, light, idx)
}

const [IN, OUT] = TUNNEL
const ARCH: [number, number][] = [[-8.5, -0.3], [-8.5, 3.1], [-8.1, 4.7], [-7, 6.2], [-5.2, 7.4], [-2.8, 8.1], [0, 8.35]]
const VAULT = [...ARCH, ...ARCH.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])]
function hood() {
  const g = along(IN, OUT, (i) => [-19, -15, -11, -7, -3, 1, 5, 9, 13, 17, 21].map((off) => {
    const p = road[i]
    return { off, y: hoodAt(i, off, p.x + Math.cos(p.yaw) * off, p.z - Math.sin(p.yaw) * off) }
  }), (i, x, y, z) => { void i; return [sunAt(x, y + 6, z), 1, 0, 0] }, 9)
  return soil(g)
}
/** The stone front around each end of the tunnel. */
function portal(i: number, out: 1 | -1) {
  const p = road[i], s = new THREE.Shape([[-17, -2], [17, -2], [17, 9], [12.5, 12.6], [5, 14.4], [-5, 14.4], [-12.5, 12.6], [-17, 9]].map(([x, y]) => new THREE.Vector2(x, y)))
  s.holes.push(new THREE.Path(VAULT.map(([x, y]) => new THREE.Vector2(x, y))))
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false })
  const uv = g.getAttribute('uv')
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 3, uv.getY(k) / 3)
  g.translate(0, 0, out > 0 ? -0.3 : -1.3).applyMatrix4(new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, p.y, p.z))
  const face = out > 0 ? 1 : -1, x = p.x + Math.sin(p.yaw) * 6 * face, z = p.z + Math.cos(p.yaw) * 6 * face, sun = sunAt(x, p.y + 6, z)
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => [sun, 1, 0, 0]).flat(), 4))
  return g
}

const parapet = (side: 1 | -1) => (i: number): Edge[] => {
  const y = road[i].y
  return [{ off: 8.02 * side, y: y - 0.3 }, { off: 8.02 * side, y: y + 0.72 }, { off: 8.5 * side, y: y + 0.72 }, { off: 8.56 * side, y: y - 1.2 }]
}
function plain(m: THREE.BufferGeometry) { return m.toNonIndexed() }

function foam() {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  let row = 0
  for (let i = 0; i <= COUNT; i++) {
    const p = road[wrap(i)], cx = Math.cos(p.yaw), cz = -Math.sin(p.yaw)
    let d = 9
    while (d < 110 && landAt(wrap(i), -d, p.x - cx * d, p.z - cz * d) > 0.2) d += 0.5
    for (const [e, u] of [[-3 - 4 * p.beach, 0], [3 + 4 * p.beach, 0.35], [15 + 12 * p.beach, 1]]) { pos.push(p.x - cx * (d + e), u ? 0.22 : 0.22 + 0.36 * p.beach, p.z - cz * (d + e)); uv.push(u, i) }
    if (i && p.bridge < 0.2) for (const c of [1, 2]) { const b = row * 3 + c, a = b - 3; idx.push(a - 1, a, b - 1, b - 1, a, b) }
    row++
  }
  return finish(pos, uv, new Array((pos.length / 3) * 4).fill(1), idx)
}

/** Two white towers with cables down to the edges of the deck. */
function towers() {
  const legs: THREE.BufferGeometry[] = [], wires: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0)
  const [a, b] = BRIDGE, TALL = 34
  const beside = (i: number, off: number, y: number) => new THREE.Vector3(road[i].x + Math.cos(road[i].yaw) * off, road[i].y + y, road[i].z - Math.sin(road[i].yaw) * off)
  for (const i of [Math.round(a + (b - a) * 0.27), Math.round(a + (b - a) * 0.73)]) {
    const p = road[i], stand = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, p.y, p.z)
    for (const side of [1, -1]) {
      const foot = p.y + 10, leg = new THREE.BoxGeometry(1.3, TALL + foot, 2.4)
      legs.push(leg.translate(9.5 * side, (TALL - foot) / 2, 0).applyMatrix4(stand))
      for (let k = -21; k <= 21; k += 3) {
        if (Math.abs(k) < 4) continue
        const top = beside(i, 9.5 * side, TALL - 1.5 - (21 - Math.abs(k)) * 0.45), end = beside(i + k, 8.7 * side, 0.3), run = end.clone().sub(top)
        const wire = new THREE.CylinderGeometry(0.06, 0.06, run.length(), 5)
        wires.push(wire.applyMatrix4(new THREE.Matrix4().compose(top.clone().add(end).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, run.normalize()), new THREE.Vector3(1, 1, 1))))
      }
    }
    legs.push(new THREE.BoxGeometry(20, 1.8, 1.6).translate(0, TALL - 5, 0).applyMatrix4(stand), new THREE.BoxGeometry(20, 1.4, 1.6).translate(0, 13, 0).applyMatrix4(stand))
  }
  return { legs: mergeGeometries(legs), wires: mergeGeometries(wires) }
}

/** A lumpy ball, the building block of every bush and tree. */
function clump(seed: number, w: number, h: number, x = 0, y = 0, z = 0) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal'))
  const p = g.getAttribute('position'), shade: number[] = []
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 0.72 + 0.5 * noise(a * 2.3 + seed, b * 2.3 + c * 3.1 + seed)
    p.setXYZ(i, a * k * w + x, b * k * h + y, c * k * w + z)
    const v = 0.45 + 0.4 * (b + 1) / 2 + 0.3 * (k - 0.9)
    shade.push(v, v, v)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  g.computeVertexNormals()
  return g
}
const trunk = (height: number, thick: number) => {
  const g = mergeVertices(new THREE.CylinderGeometry(thick * 0.5, thick, height, 6).deleteAttribute('uv').translate(0, height / 2, 0))
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill([0.75, 0.42, 0.34]).flat(), 3))
  return g
}
/** Marks what the seasons may colour: 0 for wood, 1 for leaves that turn, 0.5 for those that stay green. */
function leaves(g: THREE.BufferGeometry, kind: number) {
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(kind), 1))
  return g
}
const pine = () => mergeGeometries([leaves(trunk(5, 0.2), 0), leaves(clump(1, 2.5, 0.95, 0, 5.4, 0), 0.5), leaves(clump(5, 1.7, 0.8, 1.5, 4.8, 0.7), 0.5), leaves(clump(9, 1.6, 0.8, -1.2, 5, -1.1), 0.5)])
/** A palm, leaning a little, with a crown of drooping leaves. */
function palm() {
  const bend = (y: number) => 0.022 * y * y, stem = trunk(7, 0.17), s = stem.getAttribute('position')
  for (let i = 0; i < s.count; i++) s.setX(i, s.getX(i) + bend(s.getY(i)))
  const parts = [leaves(stem, 0)]
  for (let k = 0; k < 11; k++) {
    const pos: number[] = [], idx: number[] = [], N = 7, tilt = k % 2 ? 0.5 : 0.15
    for (let i = 0; i <= N; i++) { // each leaf is folded along its middle
      const t = i / N, out = t * 3.1, y = tilt * out * 1.6 - out * out * (0.36 + tilt * 0.18), w = 0.5 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.9) + 0.02
      pos.push(out, y - w * 0.45, w, out, y, 0, out, y - w * 0.45, -w)
      if (i) for (const c of [0, 1]) { const b = i * 3 + c, a = b - 3; idx.push(a, a + 1, b, b, a + 1, b + 1, b, a + 1, a, b + 1, a + 1, b) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap((_, i) => { const v = 0.55 + 0.45 * (Math.floor(i / 3) / N); return [v, v, v] }), 3))
    g.rotateY((k / 11) * Math.PI * 2 + (k % 3) * 0.12).translate(bend(7), 6.95, 0).computeVertexNormals()
    const n = g.getAttribute('normal')
    for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 0.9, n.getZ(i) * 0.3)
    parts.push(leaves(g, 0.4))
  }
  return mergeGeometries(parts)
}
/** Palms stand in loose groups along the top of the beach. */
function palms() {
  const roll = dice(808), spots: THREE.Matrix4[] = [], at = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), trunks: { x: number; z: number; r: number }[] = []
  for (let i = BEACH[0] + 4; i < BEACH[1] - 4; i += 3 + Math.floor(roll() * 5)) {
    const p = road[i], off = -13 - roll() * 22, x = p.x + Math.cos(p.yaw) * off, z = p.z - Math.sin(p.yaw) * off, s = 0.85 + roll() * 0.55
    if (Math.abs(shore.apart(i, WEST)) < 16) continue // the way down from the valley road stays open
    spots.push(new THREE.Matrix4().compose(at.set(x, landAt(i, off, x, z) - 0.2, z), turn.setFromAxisAngle(up, roll() * 6.28), new THREE.Vector3(s, s, s)))
    trunks.push({ x, z, r: 0.2 * s })
  }
  return { spots, trunks }
}
const broad = () => mergeGeometries([leaves(trunk(3, 0.24), 0), leaves(clump(21, 1.9, 1.75, 0, 4.3, 0), 1), leaves(clump(25, 1.4, 1.3, 1.1, 3.7, 0.6), 1), leaves(clump(29, 1.3, 1.25, -0.9, 3.6, -0.8), 1)])

/** Plants, sorted into square plots so that only those in view are drawn. Trees grow in groves and keep clear of the roads. */
const PLOT = 330
function scatter(count: number, seed: number, scale: [number, number], steepest: number, clear: number, grove: [number, number] | null, onShore = false) {
  const roll = dice(seed), plots = new Map<string, THREE.Matrix4[]>(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  const trunks: { x: number; z: number; r: number }[] = []
  for (let tries = 0, made = 0; tries < count * 14 && made < count; tries++) {
    let x = -780 + roll() * 1590, z = -720 + roll() * 1540
    if (onShore) { const i = Math.floor(roll() * COUNT), off = -9.8 - roll() * 7, p = road[i]; if (p.gap > 0 || p.tunnel > 0 || p.beach > 0) continue; x = p.x + Math.cos(p.yaw) * off; z = p.z - Math.sin(p.yaw) * off }
    else if (grove && noise(x / 95 + grove[0], z / 95) + noise(x / 31, z / 31 + grove[0]) * 0.35 < grove[1]) continue
    const g = groundAt(x, z, 999, false)
    if (g.surface !== 'grass' || g.y < 3 || (onShore ? g.coast.off > -9 : g.coast.off < clear + 2) || (road[g.coast.index].covered && g.coast.off < 26)) continue
    if (tracks.some((t) => t !== shore && t.nearest(x, z).far < clear)) continue
    if (Math.max(Math.abs(groundAt(x + 1.5, z, 999, false).y - g.y), Math.abs(groundAt(x, z + 1.5, 999, false).y - g.y)) / 1.5 > steepest) continue
    const s = scale[0] + (scale[1] - scale[0]) * roll(), key = `${Math.floor(x / PLOT)} ${Math.floor(z / PLOT)}`
    if (!plots.has(key)) plots.set(key, [])
    plots.get(key)!.push(new THREE.Matrix4().compose(at.set(x, g.y - 0.15 * s, z), turn.setFromAxisAngle(up, roll() * 6.28), new THREE.Vector3(s, s * (0.8 + roll() * 0.5), s)))
    trunks.push({ x, z, r: 0.24 * s })
    made++
  }
  return { plots: [...plots.values()], trunks }
}

/** light leaves out detail for phones. */
export function buildIsland(light: boolean) {
  measure(light ? 7 : 4.8)
  const flat = (from: number, to: number, y: number, steps: number) => (i: number) => Array.from({ length: steps + 1 }, (_, k) => ({ off: from + ((to - from) * k) / steps, y: road[i].y + y }))
  const asphalt = along(0, COUNT, flat(-HALF, HALF, 0, 4))
  // the painted lines come from the texture, so its width is the road's
  const uv = asphalt.getAttribute('uv'), loops = Math.round((COUNT * STEP) / 13)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % 5) / 4, (Math.floor(i / 5) / COUNT) * loops)
  const [a, b] = [BRIDGE[0] - 24, BRIDGE[1] + 24]
  const deck = along(a, b, (i) => { const y = road[i].y; return [{ off: -8.7, y: y - 0.1 }, { off: -8.7, y: y - 1.3 }, { off: -6, y: y - 2.3 }, { off: 6, y: y - 2.3 }, { off: 8.7, y: y - 1.3 }, { off: 8.7, y: y - 0.1 }] }, undefined, 4)
  const piers: THREE.BufferGeometry[] = []
  for (let i = BRIDGE[0] + 6; i < BRIDGE[1]; i += 14) {
    const p = road[i]
    piers.push(new THREE.BoxGeometry(11, p.y + 8, 2.2).translate(0, (p.y - 2.3 - 10) / 2, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, 0, p.z)))
  }
  const pier = mergeGeometries(piers)
  pier.setAttribute('aLight', new THREE.Float32BufferAttribute(new Array(pier.getAttribute('position').count).fill([0.9, 0.9, 0, 0]).flat(), 4))
  const posts = lampSpots.map((i) => new THREE.Matrix4().makeRotationY(road[i].yaw).setPosition(road[i].x + Math.cos(road[i].yaw) * 8.25, road[i].y, road[i].z - Math.sin(road[i].yaw) * 8.25))
  const strips: THREE.Matrix4[] = []
  for (let at = 0; at < (OUT - IN) * STEP; at += 12) {
    const i = Math.min(OUT, Math.round(IN + at / STEP)), p = road[i]
    strips.push(new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x, p.y + 8.1, p.z))
  }
  const pines = scatter(light ? 260 : 620, 11, [0.8, 1.7], 0.6, 13, [3, 0.72]), broads = scatter(light ? 330 : 900, 60000, [0.8, 1.6], 0.45, 13, [40, 0.76])
  const beach = palms()
  const studs = road.flatMap((p, i) => (i % 8 || p.tunnel > 0.9 || p.beach > 0.5 ? [] : [new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.x - Math.cos(p.yaw) * 8, p.y + 0.55, p.z + Math.sin(p.yaw) * 8)]))
  return {
    asphalt, verge: along(0, COUNT, flat(-8.7, 8.7, -0.05, 4), undefined, 5),
    inland: coast(1), seaward: coast(-1), hills: hinterland(),
    lanes: inlandRoads.filter((t) => !t.dirt).map((t, i) => lane(t, HALF, i ? -0.03 : -0.015, 4, 0)), sides: inlandRoads.map((t) => lane(t, t.dirt ? 3.6 : 8.6, t.dirt ? -0.02 : -0.09, 6, 5)),
    lake: new THREE.CircleGeometry(LAKE.r + 9, 64).rotateX(-Math.PI / 2).translate(LAKE.x, LAKE.y, LAKE.z),
    wall: mergeGeometries([along(OUT, COUNT + BEACH[0] - 7, parapet(-1), undefined, 3), along(BEACH[1] + 7, IN, parapet(-1), undefined, 3), along(a, b, parapet(1), undefined, 3)].map(plain)),
    deck, pier, foam: foam(), ...towers(),
    vault: along(IN, OUT, (i) => VAULT.map(([off, y]) => ({ off, y: road[i].y + y })), undefined, 5),
    hood: hood(), portals: mergeGeometries([portal(IN, -1), portal(OUT, 1)]),
    posts, strips, studs, pine: pine(), broad: broad(), palm: palm(), palms: beach.spots, bush: leaves(clump(3, 1, 0.75, 0, 0.35, 0), 0.75),
    pines, broads, bushes: scatter(light ? 900 : 2600, 5000, [0.3, 1.05], 1.1, 9.5, null).plots, shore: scatter(light ? 150 : 420, 9000, [0.3, 0.8], 2.6, 0, null, true).plots,
    trunks: [...beach.trunks, ...pines.trunks, ...broads.trunks, ...posts.map((p) => ({ x: p.elements[12], z: p.elements[14], r: 0.1 }))],
  }
}
