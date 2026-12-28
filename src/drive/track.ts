import * as THREE from 'three'
import { hills, noise, ramp } from './noise'

/** The roads and the shape of the land. Everything that drives, and everything that is drawn, asks here how high the ground is. */

export const WIDTH = 13
export const HALF = WIDTH / 2
/** How far from the middle of the coast road the car can go before it touches the sea wall. */
export const EDGE = HALF + 0.55
export const SUN = new THREE.Vector3(-0.66, 0.5, 0.38).normalize()
const SPACE = 3 // metres between the points of a road

export type Point = { x: number; y: number; z: number; yaw: number; slope: number }
export type Place = Point & { index: number; at: number; off: number; far: number }

/** For quick answers, the island is divided into squares that remember the nearest point of each road. */
const SQUARE = 12, SQUARES = 190, CORNER = -(SQUARE * SQUARES) / 2
const wrapTo = (i: number, n: number) => ((i % n) + n) % n

export class Track {
  readonly count: number
  readonly step: number
  /** Roads this one runs into. Near them it takes their height, so that the two surfaces meet. */
  joins: Track[] = []
  private seeds = new Int16Array(SQUARES * SQUARES)
  constructor(readonly pts: Point[], readonly closed: boolean, length: number, readonly dirt = false) {
    this.count = pts.length
    this.step = length / (closed ? pts.length : pts.length - 1)
    for (let r = 0; r < SQUARES; r++) for (let c = 0; c < SQUARES; c++) {
      const x = CORNER + (c + 0.5) * SQUARE, z = CORNER + (r + 0.5) * SQUARE
      let best = 0, d = Infinity
      for (let i = 0; i < pts.length; i += 3) {
        const q = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2
        if (q < d) { d = q; best = i }
      }
      this.seeds[r * SQUARES + c] = best
    }
  }
  index(i: number) { return this.closed ? wrapTo(i, this.count) : Math.max(0, Math.min(this.count - 1, i)) }
  /** Metres from one place to another along the road, the short way round. */
  apart(from: number, to: number) {
    return (this.closed ? wrapTo(to - from + this.count / 2, this.count) - this.count / 2 : to - from) * this.step
  }
  /** Any place along the road, also between two points. */
  spot(at: number): Point {
    const a = this.pts[this.index(Math.floor(at))], b = this.pts[this.index(Math.floor(at) + 1)], t = at - Math.floor(at)
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t, slope: a.slope + (b.slope - a.slope) * t }
  }
  /** The height of the road surface at a place on it. */
  surface(p: Place, x: number, z: number) {
    let y = p.y
    for (const t of this.joins) { const q = t.nearest(x, z); if (q.far < 18) y = q.y + (y - q.y) * ramp(6.5, 17, q.far) }
    return y
  }
  /** The nearest place on the road. off is the distance from its middle, positive to the left, and far is the plain distance. */
  nearest(x: number, z: number): Place {
    const c = Math.max(0, Math.min(SQUARES - 1, Math.floor((x - CORNER) / SQUARE))), r = Math.max(0, Math.min(SQUARES - 1, Math.floor((z - CORNER) / SQUARE)))
    let best = this.seeds[r * SQUARES + c], d = Infinity
    for (let reach = 9, from = best; reach; reach = reach > 4 ? 3 : 0, from = best) for (let k = -reach; k <= reach; k++) {
      const i = this.index(from + k), p = this.pts[i], q = (p.x - x) ** 2 + (p.z - z) ** 2
      if (q < d) { d = q; best = i }
    }
    const p = this.pts[best], ahead = Math.max(-1, Math.min(1, ((x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw)) / this.step))
    const at = this.closed ? best + ahead : Math.max(0, Math.min(this.count - 1, best + ahead)), s = this.spot(at)
    const far = Math.hypot(x - s.x, z - s.z), side = (x - s.x) * Math.cos(s.yaw) - (z - s.z) * Math.sin(s.yaw)
    return { ...s, index: best, at, far, off: far < 40 && Math.abs(side) > far * 0.9 ? side : Math.sign(side) * far }
  }
}

export function sample(path: number[][], closed: boolean) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x, z, y]) => new THREE.Vector3(x, y ?? 0, z)), closed, 'centripetal')
  curve.arcLengthDivisions = path.length * 110
  const length = curve.getLength(), n = Math.round(length / SPACE)
  const pts = Array.from({ length: closed ? n : n + 1 }, (_, i): Point => {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n)
    return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(t.x, t.z), slope: t.y / Math.hypot(t.x, t.z) }
  })
  return { pts, length }
}

/** The coast road: round the island with the sea on the right. Each point is x, z and height. */
const SHORE = sample([
  [-760, -430, 14], [-772, -150, 11], [-774, 150, 11], [-764, 440, 13], [-690, 640, 20], [-520, 745, 28], [-330, 715, 33], [-150, 775, 32], [40, 850, 27], [230, 800, 25],
  [370, 690, 25], [510, 580, 25], [650, 460, 26], [748, 300, 30], [745, 110, 36], [815, -60, 40], [835, -240, 39], [745, -390, 35],
  [600, -470, 31], [430, -455, 27], [270, -540, 23], [110, -690, 19], [-90, -715, 16], [-250, -615, 14], [-420, -600, 13], [-600, -655, 13], [-720, -590, 14],
], true)
export const coast = new Track(SHORE.pts, true, SHORE.length)
export const COUNT = coast.count, STEP = coast.step

const near = (x: number, z: number) => coast.nearest(x, z).index
/** Where the bridge and the tunnel begin and end, counted in points along the coast road. */
export const BRIDGE = [near(335, 718), near(560, 540)], TUNNEL = [near(818, -75), near(806, -315)]
/** Where the coast road runs beside the beach, with no wall between them. */
export const BEACH = [near(-773, -95), near(-768, 390)]
/** Where the inland roads leave the coast. */
export const GATES = { west: near(-774, 150), east: near(745, 110), north: near(30, -712), south: near(40, 850) }
const inside = (i: number, [a, b]: number[], soft: number) => ramp(a - soft, a, i) * (1 - ramp(b, b + soft, i))
export const road = coast.pts.map((p, i) => {
  const gate = Math.min(...Object.values(GATES).map((g) => Math.abs(coast.apart(g, i))))
  const tunnel = inside(i, TUNNEL, 9)
  return {
    ...p, tunnel, beach: inside(i, BEACH, 14), bridge: inside(i, BRIDGE, 5), gap: inside(i, BRIDGE, 24), covered: i >= TUNNEL[0] && i <= TUNNEL[1],
    // cliffs stand beside some of the coast road. Elsewhere the land is open and the car can leave the road
    cliff: Math.max(tunnel, ramp(0.42, 0.6, noise(i / 75 + 3.4, 8.2)) * ramp(35, 110, gate)),
  }
})

export const LAKE = { x: -335, z: 235, r: 104, y: 23 }
const PEAK = { x: -345, z: -330 }
const mound = (x: number, z: number, cx: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * r * r))
/** The middle of the island: rolling fields, two mountains and a lake. */
function middle(x: number, z: number) {
  let h = 20 + 20 * hills(x / 400 + 9, z / 400 + 4, 2) + 128 * mound(x, z, PEAK.x, PEAK.z, 150) + 74 * mound(x, z, 455, -170, 115) + 42 * mound(x, z, -40, 480, 120) + 30 * mound(x, z, 480, 270, 100)
  h += (hills(x / 45, z / 45, 3) - 0.5) * (5 + h * 0.07)
  const d = Math.hypot(x - LAKE.x, z - LAKE.z)
  if (d < 190) h += (LAKE.y - 6 + 7.6 * ramp(62, LAKE.r + 4, d) - h) * (1 - ramp(LAKE.r + 10, 190, d))
  return h
}

/** The land before any inland road was cut into it. i and off say where it lies from the coast road. */
function wild(i: number, off: number, x: number, z: number, level: number) {
  const p = road[i]
  if (Math.abs(off) < 8.6) return level - 0.25 - p.bridge * 14
  if (off > 0) {
    const cliff = Math.max(9 + 26 * ramp(0.3, 0.72, hills(x / 130, z / 130, 2)), 17 * p.tunnel)
    const steep = ramp(8.6, 14.5, off) * 0.86 + ramp(12, 32, off) * 0.14, rough = (hills(x / 26, z / 26, 3) - 0.5) * 7 * ramp(14, 30, off)
    const tall = level + cliff * steep + rough, gentle = level - 0.25 + ramp(12, 90, off) * 5 + rough * 0.25
    let h = gentle + (tall - gentle) * p.cliff
    h += (middle(x, z) - h) * ramp(34, 190, off)
    return h + (-9 - h) * p.gap * (1 - ramp(55, 230, off))
  }
  const d = -off, reach = 9 + level * 0.75
  const drop = level - (level + 7) * ramp(8, 8.6 + reach, d) + (hills(x / 14, z / 14, 3) - 0.5) * 7 * ramp(9, 15, d)
  const head = level + 16 * ramp(8.6, 11.5, d) - (level + 23) * ramp(17, 46, d) + (hills(x / 20, z / 20, 3) - 0.5) * 6 * ramp(12, 20, d)
  let h = drop + (head - drop) * p.tunnel
  if (p.beach) { // a bank of dunes, then flat sand that runs out under the water
    const dunes = (hills(x / 17, z / 17, 2) - 0.5) * (3.4 * ramp(12, 24, d) * (1 - ramp(34, 48, d)) + 0.35)
    const sand = level - 0.25 - (level - 3.2) * ramp(9, 40, d) - 3.2 * Math.min(1, Math.max(0, (d - 40) / 42)) - 4 * Math.min(1, Math.max(0, (d - 82) / 50)) - 5 * ramp(132, 220, d) + dunes
    h += (sand - h) * p.beach
  }
  return h + (-9 - h) * p.gap
}

/** An inland road follows the land, but smooths out its bumps. Its ends meet other roads, a little in from their middle. */
function inland(path: number[][], from: Track, start: Point, to: Track | null, end: Point | null, dirt = false) {
  const meet = (p: Point, toward: number[]) => {
    const side = Math.sign((toward[0] - p.x) * Math.cos(p.yaw) - (toward[1] - p.z) * Math.sin(p.yaw))
    return [4, 30].map((d) => [p.x + Math.cos(p.yaw) * side * d, p.z - Math.sin(p.yaw) * side * d])
  }
  const full = [...meet(start, path[0]), ...path, ...(end ? meet(end, path.at(-1)!).reverse() : [])]
  const { pts, length } = sample(full.map(([x, z]) => [x, z, 0]), false), n = pts.length
  let y = pts.map((p) => { const c = coast.nearest(p.x, p.z); return wild(c.index, c.off, p.x, p.z, c.y) })
  // the ends lie flat on the roads they meet
  const held = pts.map((p, i) => (i < 5 ? from.nearest(p.x, p.z).y : to && i > n - 6 ? to.nearest(p.x, p.z).y : null))
  const ease = (rounds: number) => {
    for (let r = 0; r < rounds; r++) y = y.map((v, i) => held[i] ?? (i === n - 1 ? v : (y[i - 1] + v * 2 + y[i + 1]) / 4))
  }
  ease(200)
  const most = (dirt ? 0.17 : 0.085) * (length / (n - 1)) // no steeper than this
  for (let r = 0; r < 3; r++) {
    for (let i = 5; i < n; i++) y[i] = Math.max(y[i - 1] - most, Math.min(y[i - 1] + most, y[i]))
    y = y.map((v, i) => held[i] ?? v)
    if (end) for (let i = n - 6; i > 4; i--) y[i] = Math.max(y[i + 1] - most, Math.min(y[i + 1] + most, y[i]))
    ease(40)
  }
  pts.forEach((p, i) => { p.y = y[i]; p.slope = (y[Math.min(n - 1, i + 1)] - y[Math.max(0, i - 1)]) / ((Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * (length / (n - 1))) })
  const t = new Track(pts, false, length, dirt)
  t.joins = to ? [from, to] : [from]
  return t
}
export const valley = inland([[-640, 140], [-500, 50], [-300, 5], [-110, 60], [70, 70], [240, 10], [420, 60], [600, 95]], coast, road[GATES.west], coast, road[GATES.east])
export const pass = inland([[-170, -60], [-70, -180], [-120, -320], [-10, -430], [-20, -570]], valley, valley.nearest(-130, 55), coast, road[GATES.north])
export const south = inland([[300, 130], [205, 260], [270, 390], [150, 520], [90, 660]], valley, valley.nearest(250, 10), coast, road[GATES.south])
/** A dirt track winds up to the highest place on the island. */
const climb = inland([[-185, -262], [-255, -205], [-355, -205], [-445, -270], [-440, -395], [-330, -435], [-265, -365], [-300, -310], [PEAK.x, PEAK.z]], pass, pass.nearest(-95, -250), null, null, true)
export const inlandRoads = [valley, pass, south, climb]
export const tracks = [coast, ...inlandRoads]

/** Cuts the inland roads into the land. */
function cut(h: number, x: number, z: number) {
  for (const t of inlandRoads) {
    const p = t.nearest(x, z), flat = t.dirt ? 8 : 13
    if (p.far > 60) continue
    const y = (p.far < 22 ? t.surface(p, x, z) : p.y) - 0.3
    h += (y - h) * (1 - ramp(flat, flat + 10 + Math.min(34, Math.abs(y - h) * 1.5), p.far))
  }
  return h
}
/** The height of the open land, wherever you ask. */
export function landAt(i: number, off: number, x: number, z: number, level = road[i].y) {
  const h = wild(i, off, x, z, level)
  return off > 8.6 ? cut(h, x, z) : h
}
export function land(x: number, z: number) {
  const c = coast.nearest(x, z)
  return landAt(c.index, c.off, x, z, c.y)
}
/** The hill on top of the tunnel. */
export function hoodAt(i: number, off: number, x: number, z: number) {
  const p = road[i], edge = Math.min(1, (21 - Math.abs(off - 1)) / 9), side = landAt(i, off < 0 ? Math.min(off, -13) : Math.max(off, 14), x, z)
  return Math.max(side, p.y + 10) * edge + (landAt(i, off, x, z) - 1.5) * (1 - edge) + hills(x / 9, z / 9, 3) * 4 * edge
}

/** Further inland than this, the ground is drawn from a grid of heights. The car drives on that same grid, so it never sinks in or floats. */
export const FINE = 38
export const field = { cell: 0, side: 0, x: -820, z: -780, span: 1700, h: new Float32Array(0) }
export function measure(cell: number) {
  field.cell = cell
  field.side = Math.round(field.span / cell) + 1
  field.h = new Float32Array(field.side ** 2)
  for (let r = 0, k = 0; r < field.side; r++) for (let c = 0; c < field.side; c++, k++) {
    const x = field.x + c * cell, z = field.z + r * cell, p = coast.nearest(x, z)
    field.h[k] = p.off < 6 ? -12 : landAt(p.index, p.off, x, z, p.y)
  }
}
function meshAt(x: number, z: number) {
  const { cell, side, h } = field, c = (x - field.x) / cell, r = (z - field.z) / cell, i = Math.floor(c), j = Math.floor(r)
  if (!cell || i < 0 || j < 0 || i >= side - 1 || j >= side - 1) return land(x, z)
  // the same two triangles as the ground that is drawn
  const a = c - i, b = r - j, k = j * side + i, p = h[k], q = h[k + 1], s = h[k + side], t = h[k + side + 1]
  return a + b < 1 ? p + (q - p) * a + (s - p) * b : t + (s - t) * (1 - a) + (q - t) * (1 - b)
}

export type Surface = 'sand' | 'road' | 'dirt' | 'grass' | 'water' | 'ice'
export type Ground = { y: number; surface: Surface; coast: Place; place: Place; track: Track; under: boolean; depth: number }
/** What is beneath a car at a place. from is the height it is at now, which tells the tunnel from the hill above it. */
export function groundAt(x: number, z: number, from: number, frozen: boolean): Ground {
  const c = coast.nearest(x, z), under = road[c.index].covered && Math.abs(c.off) < 9.5 && from < c.y + 7
  let place = c, track: Track = coast
  if (!under && Math.abs(c.off) > HALF) for (const t of inlandRoads) {
    const p = t.nearest(x, z)
    if (p.far < place.far) { place = p; track = t }
    if (p.far < (t.dirt ? 3.4 : HALF)) break // where roads meet, the first one is on top
  }
  const half = track.dirt ? 3.4 : HALF
  let y: number, surface: Surface = 'grass', depth = 0
  const onLane = place !== c && place.far < half + 0.3 && c.off > 0
  if (under || (Math.abs(c.off) < 8.7 && !onLane)) { y = c.y - (Math.abs(c.off) > HALF ? 0.05 : 0); surface = Math.abs(c.off) < HALF + 0.3 ? 'road' : 'dirt' }
  else {
    y = road[c.index].covered && c.off < 21 && c.off > -19 ? hoodAt(c.index, c.off, x, z)   : c.off > FINE ? meshAt(x, z) : landAt(c.index, c.off, x, z, c.y)
    if (place !== c && place.far < half + 4) {
      y += (track.surface(place, x, z) - y) * (1 - ramp(half + 0.3, half + 3.5, place.far))
      if (place.far < half + 0.3) surface = track.dirt ? 'dirt' : 'road'
    }
    const wet = Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 12 ? LAKE.y - y : c.off < -9 ? -y : 0
    if (c.off < -8.7 && road[c.index].beach > 0.4) surface = 'sand'
    if (wet > 0.1) { surface = frozen && c.off > 0 ? 'ice' : 'water'; if (surface === 'ice') y = LAKE.y; else depth = wet }
  }
  return { y, surface, coast: c, place, track, under, depth }
}

/** The height of the island on a coarse grid, for the shade that hills cast. */
const CELL = 12, SIDE = 190, ORIGIN = -(CELL * (SIDE - 1)) / 2
const coarseGrid = (() => {
  const h = new Float32Array(SIDE * SIDE)
  for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) {
    const x = ORIGIN + c * CELL, z = ORIGIN + r * CELL, p = coast.nearest(x, z)
    h[r * SIDE + c] = p.off < -60 ? -12 : landAt(p.index, p.off, x, z, p.y)
  }
  return h
})()
function coarse(x: number, z: number) {
  const c = (x - ORIGIN) / CELL, r = (z - ORIGIN) / CELL, i = Math.floor(c), j = Math.floor(r)
  if (i < 0 || j < 0 || i >= SIDE - 1 || j >= SIDE - 1) return -12
  const a = c - i, b = r - j, h = coarseGrid, k = j * SIDE + i
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + SIDE] * (1 - a) + h[k + SIDE + 1] * a) * b
}
/** How much sun reaches a place, from 0 to 1, with softer edges further from whatever is in the way. */
export function sunAt(x: number, y: number, z: number) {
  const flat = Math.hypot(SUN.x, SUN.z), dx = SUN.x / flat, dz = SUN.z / flat, climb = SUN.y / flat
  let lit = 1
  for (let d = 9; d < 420 && lit > 0; d += 4 + d * 0.05) lit = Math.min(lit, (y + d * climb - coarse(x + dx * d, z + dz * d)) / (1 + d * 0.07) + 0.5)
  return Math.max(0, lit)
}
