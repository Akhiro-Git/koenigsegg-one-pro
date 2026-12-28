/**
 * What the wheels leave behind: rubber on the road, ruts in soft ground, flattened grass and prints of mud.
 * Every mark is kept as a short strip in a list. Two maps around the car, a fine one and a wide one, hold a drawing of the
 * strips that are near. They wrap around at their edges, so only the parts that come into reach are drawn again.
 */
import * as THREE from 'three/webgpu'
import { noise, T, type N } from './kit'
import { P } from './phone'
const { attribute, vec2, vec4, float, varying, smoothstep, textureLoad, ivec2, uniform, mix, abs, fract, positionGeometry } = T

const MAX = 60000, SIZE = 16, CELL = 12.8, TILES = 8, QUEUE = 5000
const all = new Float32Array(MAX * SIZE), cells = new Map<number, number[]>()
const cellOf = (x: number, z: number) => Math.floor(x / CELL + 500) * 2000 + Math.floor(z / CELL + 500)
let next = 0

class Sheet {
  target: THREE.RenderTarget
  tile: number
  span: number
  here = [1e9, 1e9]
  queue: number[] = []
  wipe: number[] = []
  marks = this.make(false)
  blank = this.make(true)
  constructor(readonly n: number, readonly texel: number) {
    this.span = n * texel; this.tile = this.span / TILES
    this.target = new THREE.RenderTarget(n, n, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
    for (const k of [this.marks, this.blank]) k.span.value = this.span
  }
  private make(blank: boolean) {
    const count = blank ? 128 : QUEUE, g = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(count * (SIZE + 2)), SIZE + 2).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer, span = uniform(1)
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0
    for (const [k, at, w] of [['iA', 0, 4], ['iB', 4, 4], ['iC', 8, 4], ['iD', 12, 4], ['iE', 16, 2]] as const) g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, w, at))
    const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), E = attribute('iE', 'vec2'), way = A.zw.sub(A.xy), long = way.length().max(1e-4), d = way.div(long), side = vec2(d.y, d.x.negate()), t = positionGeometry.x, s = positionGeometry.y.mul(B.x.add(B.y))
    // a little longer than the way that was driven, so that there is no gap in a bend
    const p = A.xy.add(d.mul(t.mul(long.add(0.06)).sub(0.03))).add(side.mul(s)), q = p.div(span).sub(E)
    const m = new THREE.NodeMaterial()
    m.vertexNode = vec4(q.x.mul(2).sub(1), q.y.mul(-2).add(1), 0.5, 1)
    m.depthTest = m.depthWrite = false; m.side = THREE.DoubleSide
    if (blank) { m.blending = THREE.NoBlending; m.fragmentNode = vec4(0) } else {
      Object.assign(m, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
      const x = varying(s), y = varying(B.z.add(t.mul(long))), half = varying(B.x), skirt = varying(B.y), seed = varying(B.w), v = mix(varying(attribute('iC', 'vec4')), varying(attribute('iD', 'vec4')), varying(t)), out = abs(x).sub(half)
      const inside = smoothstep(0.012, -0.02, out), n = noise(vec2(x.mul(1.9).add(seed), y.div(23))).level(0), n2 = noise(vec2(x.mul(0.35).add(seed), y.div(3.1))).level(0), edge = smoothstep(-0.07, -0.02, out)
      const rubber = v.x.mul(inside).mul(n.w.mul(0.75).add(n2.y.mul(0.35)).add(0.25).add(edge.mul(0.22)))
      const press = v.y.mul(out.div(skirt.max(0.01)).clamp(0, 1).oneMinus())
      // above 1 it is not a tread but the way the car went, for the grass that lies along it
      const tread = v.z.greaterThan(1).select(v.z.sub(1).mul(smoothstep(skirt, 0, out).greaterThan(0.15).select(1, 0)), v.z.mul(inside).mul(smoothstep(0.62, 0.5, fract(y.div(0.115).add(abs(x).mul(4.2))))).mul(smoothstep(0.012, 0.03, abs(x))))
      m.fragmentNode = vec4(rubber, press, tread, v.w.mul(smoothstep(skirt, 0, out))).clamp(0, 1)
    }
    const mesh = new THREE.Mesh(g, m), scene = new THREE.Scene()
    mesh.frustumCulled = false; scene.add(mesh)
    return { g, data, scene, span, n: 0, count }
  }
  private put(to: ReturnType<Sheet['make']>, from: Float32Array, at: number) {
    const a = to.data.array as Float32Array, S = this.span, x0 = Math.min(from[at], from[at + 2]), x1 = Math.max(from[at], from[at + 2]), z0 = Math.min(from[at + 1], from[at + 3]), z1 = Math.max(from[at + 1], from[at + 3]), r = to === this.blank ? -0.001 : from[at + 4] + from[at + 5] + 0.05
    // where a strip crosses the edge of the map, it is drawn on both sides
    for (let i = Math.floor((x0 - r) / S); i <= Math.floor((x1 + r) / S); i++) for (let j = Math.floor((z0 - r) / S); j <= Math.floor((z1 + r) / S); j++) {
      if (to.n >= to.count) return
      const k = to.n++ * (SIZE + 2)
      for (let q = 0; q < SIZE; q++) a[k + q] = from[at + q]
      a[k + 16] = i; a[k + 17] = j
    }
  }
  move(x: number, z: number) {
    const t = this.tile, i = Math.round(x / t) - TILES / 2, j = Math.round(z / t) - TILES / 2, [a, b] = this.here
    if (i === a && j === b) return
    this.here = [i, j]
    for (let u = i; u < i + TILES; u++) for (let v = j; v < j + TILES; v++) {
      if (u >= a && u < a + TILES && v >= b && v < b + TILES) continue
      this.wipe.push(u, v)
      for (let p = Math.floor((u * t - 2) / CELL); p <= Math.floor(((u + 1) * t + 2) / CELL); p++) for (let q = Math.floor((v * t - 2) / CELL); q <= Math.floor(((v + 1) * t + 2) / CELL); q++) this.queue.push(...(cells.get((p + 500) * 2000 + q + 500) ?? []))
    }
  }
  draw(renderer: THREE.WebGPURenderer) {
    if (!this.queue.length && !this.wipe.length) return
    const { blank, marks, tile } = this, one = new Float32Array(SIZE), [i, j] = this.here
    blank.n = marks.n = 0
    for (let k = 0; k < this.wipe.length; k += 2) { const u = this.wipe[k] * tile, v = (this.wipe[k + 1] + 0.5) * tile; one.set([u + 0.03, v, u + tile - 0.03, v, tile / 2, 0]); this.put(blank, one, 0) }
    this.wipe.length = 0
    const take = this.queue.splice(0, QUEUE - 600)
    for (const id of take) { const x = all[id * SIZE], z = all[id * SIZE + 1]; if (x > i * tile - 1 && x < (i + TILES) * tile + 1 && z > j * tile - 1 && z < (j + TILES) * tile + 1) this.put(marks, all, id * SIZE) }
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.setRenderTarget(this.target); renderer.autoClear = false
    for (const k of [blank, marks]) if (k.n) { k.g.instanceCount = k.n; k.data.clearUpdateRanges(); k.data.addUpdateRange(0, k.n * (SIZE + 2)); k.data.needsUpdate = true; renderer.render(k.scene, flat) }
    renderer.autoClear = auto; renderer.setRenderTarget(was)
  }
}
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const fine = new Sheet(P.tracks.fine[0], P.tracks.fine[1]), wide = new Sheet(P.tracks.wide[0], P.tracks.wide[1]), centre = uniform(new THREE.Vector2(1e6, 1e6))

/** Adds a strip from one place to the next. The values are rubber, rut, tread and flattened grass, at its start and at its end. */
export function mark(x0: number, z0: number, x1: number, z1: number, half: number, skirt: number, along: number, seed: number, from: number[], to: number[]) {
  const id = next++ % MAX, a = id * SIZE
  if (from[2] > 1 !== to[2] > 1) from = [from[0], from[1], to[2], from[3]]
  all.set([x0, z0, x1, z1, half, skirt, along % 230, seed, ...from, ...to], a)
  const k = cellOf(x0, z0), l = cells.get(k)
  if (l) l.push(id); else cells.set(k, [id])
  fine.queue.push(id); wide.queue.push(id)
}
/** Draws what is new. Call it once for every picture. */
export function drawTracks(renderer: THREE.WebGPURenderer, x: number, z: number) {
  centre.value.set(x, z)
  for (const s of [fine, wide]) { s.move(x, z); s.draw(renderer) }
}

const load = (s: Sheet, at: N) => textureLoad(s.target.texture, ivec2(fract(at.div(s.n)).mul(s.n)))
const near = (p: N) => { const d = p.distance(centre); return { a: smoothstep(P.tracks.out[0], P.tracks.out[1], d), b: smoothstep(143, 115, d) } }
/** The marks at a place, for grass and other things that need no detail. */
export const trodden = (p: N) => { const { a, b } = near(p); return mix(load(wide, p.div(wide.texel).floor()).mul(b), load(fine, p.div(fine.texel).floor()), a) }
/** How high the ground stands for the four values of a mark: down in the rut, and up in the rim that was pushed aside. */
const rise = (v: N) => smoothstep(0.38, 0.8, v.y).mul(-0.05).add(smoothstep(0, 0.22, v.y).mul(smoothstep(0.42, 0.22, v.y)).mul(0.02)).sub(v.z.mul(smoothstep(0.5, 0.8, v.y)).mul(0.009))
/** The marks at a place, softened, and the slope of the ruts there. */
export function tracks(p: N) {
  const { a, b } = near(p)
  const read = (s: Sheet) => {
    const q = p.div(s.texel).sub(0.5), i = q.floor(), f = q.sub(i), v = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => load(s, i.add(vec2(x + 0.5, y + 0.5)))), h = v.map(rise)
    return { v: mix(mix(v[0], v[1], f.x), mix(v[2], v[3], f.x), f.y), g: vec2(mix(h[1].sub(h[0]), h[3].sub(h[2]), f.y), mix(h[2].sub(h[0]), h[3].sub(h[1]), f.x)).div(s.texel) }
  }
  const c = read(fine), d = read(wide)
  return { v: mix(d.v.mul(b), c.v, a), slope: mix(d.g.mul(b), c.g, a) }
}
export const forgetTracks = () => { next = 0; cells.clear(); for (const s of [fine, wide]) { s.queue.length = 0; s.here = [1e9, 1e9] } }
export const sheets = { fine, wide }
void float
