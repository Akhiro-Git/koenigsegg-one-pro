/** The ground: hills, verges, the far mountains and the lake. */
import * as THREE from 'three/webgpu'
import { bump, damp, grey, light, noise, picture, snowed, still, T, toView, type N } from './kit'
import { FINE } from './chart'
import { P } from './phone'
import { surveyed } from './survey'
import { tracks } from './tracks'
import { bare, flat, flats, HALF, height, landAt, LAKE, landHeight, landNet, marks, NET, onRoad, ramp, shore, SHOP, STEP, stretches, VERGE } from './world'
const { attribute, vec2, vec3, vec4, float, texture, positionWorld, normalWorldGeometry, mix, smoothstep, textureLoad, ivec2, Fn, normalLocal, select, uniform } = T

// ---- heights for the graphics card, one every metre, with the distance to the road beside each
let fine: THREE.DataTexture | undefined
function heights() {
  if (fine) return fine
  fine = new THREE.DataTexture(surveyed().fine, FINE.w, FINE.h, THREE.RGFormat, THREE.FloatType)
  fine.needsUpdate = true
  return fine
}
/** Height and distance to the road at a place, for use while placing grass. */
export const landOn = (p: N) => {
  const t = heights(), q = p.sub(vec2(FINE.x0, FINE.z0)).clamp(0, 1700), i = q.floor(), f = q.sub(i), at = (x: number, y: number) => textureLoad(t, ivec2(i.add(vec2(x, y)))).xy
  return mix(mix(at(0, 0), at(1, 0), f.x), mix(at(0, 1), at(1, 1), f.x), f.y)
}

// ---- what grows where, one value every four metres: green, trees, rock, shade
let growth: THREE.DataTexture | undefined
export function cover(shade?: Float32Array) {
  if (growth) return growth
  const d = surveyed().cover
  if (shade) for (let k = 0; k < shade.length; k++) d[k * 4 + 3] = Math.min(1, shade[k]) * 255
  growth = new THREE.DataTexture(d, NET.nx, NET.nz)
  growth.minFilter = growth.magFilter = THREE.LinearFilter
  growth.needsUpdate = true
  return growth
}
export const coverOn = (p: N) => texture(cover(), p.sub(vec2(NET.x0, NET.z0)).div(NET.step).add(0.5).div(vec2(NET.nx, NET.nz)))

function ground() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
  const p = positionWorld.xz, map = coverOn(p), n1 = noise(p.div(61)), n2 = noise(p.div(9.3))
  const dryD = picture('dry_d', 'colour'), dryN = picture('dry_n'), leafD = picture('leaves_d', 'colour'), rockD = picture('rock_d', 'colour'), rockN = picture('rock_n'), gravelD = picture('gravel_d', 'colour')
  const up = normalWorldGeometry, eye = positionWorld.distance(light.eye), wide = smoothstep(25, 140, eye)
  // two sizes of the same picture hide the repeats
  const two = (t: THREE.Texture, a: number, b: number) => mix(texture(t, p.div(a)), texture(t, p.div(b).add(n1.xy.mul(0.05))), wide.mul(0.7).add(0.15))
  const dry = two(dryD, 2.6, 11), leaf = two(leafD, 3.1, 14)
  const side = up.abs(), wall = select(side.x.greaterThan(side.z), positionWorld.zy, positionWorld.xy), rp = mix(p, wall, smoothstep(0.55, 0.75, side.y.oneMinus().add(0.25)))
  const rock = mix(texture(rockD, rp.div(6)), texture(rockD, rp.div(23)), 0.45)
  const wood = smoothstep(0.25, 0.75, map.y.add(n2.y.sub(0.5).mul(0.5))), wet = smoothstep(0.3, 0.75, map.x.add(n2.x.sub(0.5).mul(0.55))), stone = smoothstep(0.35, 0.62, map.z.add(n1.w.sub(0.5).mul(0.3)).add(n2.z.sub(0.5).mul(0.5)))
  const beach = smoothstep(1.3, 0.35, positionWorld.y.add(n2.y.sub(0.5).mul(0.7)))
  const n3 = noise(p.div(1.9)), clump = n3.y.mul(0.5).add(n2.w.mul(0.35)).add(n3.w.mul(0.3)).mul(0.95).add(0.3)
  const gold = mix(vec3(0.33, 0.20, 0.07), vec3(0.43, 0.30, 0.125), n1.y).mul(grey(dry).mul(2.0)).mul(clump).mul(n2.y.mul(0.5).add(0.72))
  const grass = mix(gold, vec3(0.082, 0.096, 0.027).mul(grey(dry).mul(3.4)).mul(clump), wet)
  let c = mix(grass, leaf.rgb.mul(vec3(0.85, 0.72, 0.5)), wood)
  // bare rock: layers that dip to one side, dark gullies, and tufts of dry grass on the ledges
  const layer = noise(vec2(p.x.add(p.y).div(310), positionWorld.y.add(p.x.mul(0.22)).div(29))), gully = noise(vec2(p.x.div(26), p.y.div(26)).add(n1.xy.mul(0.4)))
  c = mix(c, mix(vec3(0.125, 0.115, 0.10), gold, smoothstep(0.60, 0.72, up.y.mul(0.62).add(n2.y.mul(0.35))).mul(0.8)).mul(layer.y.mul(0.9).add(0.5)).mul(smoothstep(0.25, 0.6, gully.y).mul(0.6).add(0.45)).mul(grey(rock).mul(2.6).add(0.1)).mul(n1.w.mul(0.5).add(0.45)).mul(n2.w.mul(0.7).add(0.6)).mul(smoothstep(0.62, 0.8, noise(rp.div(37)).w).mul(-0.6).add(1)), stone)
  c = mix(c, texture(gravelD, p.div(1.9)).rgb.mul(0.8), beach)
  const road = attribute('aRoad', 'float')
  const soil = smoothstep(1.35, 0.15, road.add(n2.w.sub(0.5).mul(1.1)))
  c = mix(c, texture(gravelD, p.div(1.7)).rgb.mul(vec3(0.62, 0.57, 0.5)), soil.mul(0.85))
  // on the gravel tracks the wheels have pressed two lines, with dry grass between them
  const gravel = smoothstep(0.1, -0.45, road), lane = smoothstep(0.62, 0.2, road.add(1.35).abs().add(n3.w.sub(0.5).mul(0.35)))
  c = mix(c, texture(gravelD, p.div(1.25)).rgb.mul(vec3(1.02, 0.95, 0.84)).mul(lane.mul(0.22).add(0.72)).mul(n2.y.mul(0.35).add(0.82)), gravel.mul(0.88))
  // the shore is soft mud, and the wheels sink into it. On firm ground they only press the grass down and tear it where they spin
  const trail = tracks(p), rut = smoothstep(0.38, 0.8, trail.v.y), mud = smoothstep(1.5, 0.75, positionWorld.y.add(n2.y.sub(0.5).mul(0.5))).mul(smoothstep(-0.6, 0.1, positionWorld.y)).mul(smoothstep(0.86, 0.7, n1.z)).mul(smoothstep(0.08, 0.5, positionWorld.y.add(n3.y.sub(0.5).mul(0.35))).mul(0.75).add(0.25)), soft = mud.max(light.wet.mul(0.55)).max(light.snow.mul(0.8)).max(0.55)
  const earthy = vec3(0.105, 0.074, 0.045).mul(n3.w.mul(0.7).add(0.6)).mul(grey(texture(gravelD, p.div(0.9)).rgb).mul(1.6).add(0.55))
  c = mix(c, earthy.mul(0.72), mud.mul(0.92))
  c = mix(c, earthy, rut.mul(soft.mul(0.75).add(0.22)).max(trail.v.x.mul(0.85)).mul(mud.oneMinus()))
  c = c.mul(rut.mul(soft.mul(0.2).add(0.28)).oneMinus()).mul(trail.v.w.mul(mud.oneMinus()).mul(-0.22).add(1)).mul(smoothstep(0.05, 0.2, trail.v.y).mul(smoothstep(0.42, 0.25, trail.v.y)).mul(soft).mul(0.18).add(1))
  const soak = mud.mul(smoothstep(0.45, 0.75, n3.x.mul(0.6).add(n2.w.mul(0.4))).mul(0.4).add(0.22)).add(rut.mul(mud.mul(0.55).add(light.wet.mul(0.35)))).clamp(0, 0.92)
  m.roughnessNode = soak.mul(-0.6).add(1)
  const lying = smoothstep(0.25, 0.85, trail.v.y).mul(-0.8).add(1)
  m.colorNode = snowed(damp(c.mul(map.w.mul(0.55).oneMinus())), up.y, n2.y.mul(0.5).add(n3.y.mul(0.5)), lying)
  const nb = mix(texture(dryN, p.div(2.6)), mix(texture(rockN, rp.div(6)), texture(rockN, rp.div(41)), wide.mul(0.7)), stone)
  m.normalNode = toView(bump(up, nb, mix(wide.mul(-0.5).add(0.9), 1.5, stone).mul(mud.mul(-0.55).add(1))).add(vec3(trail.slope.x, 0, trail.slope.y).mul(soft.mul(-1.5))).normalize())
  m.mrtNode = T.mrt({ velocity: (still as N).get('velocity'), albedo: vec4(T.diffuseColor.rgb, soak.mul(0.5).oneMinus()) })
  return m
}

/** The land around the road as a net with a point every four metres. It dips under the strips beside the road.
 *  `rest` is called again and again with how much is done, from 0 to 1, and gives the page time to breathe. */
export async function buildEarth(rest: (done: number) => Promise<void>) {
  const g = new THREE.Group(), mat = ground(), { nx, nz, x0, z0, step } = NET, net = landNet(), CUT = 100
  const nrm = (x: number, z: number, out: number[]) => { const e = 2, a = landHeight(x - e, z) - landHeight(x + e, z), b = landHeight(x, z - e) - landHeight(x, z + e), l = Math.hypot(a, 2 * e, b); out.push(a / l, (2 * e) / l, b / l) }
  for (let b = 0; b < nz - 1; b += CUT) for (let a = 0; a < nx - 1; a += CUT) {
    if (a % 200 === 0) await rest((b / nz) * 0.35)
    const w = Math.min(CUT, nx - 1 - a), h = Math.min(CUT, nz - 1 - b), pos: number[] = [], nor: number[] = [], far: number[] = [], index: number[] = []
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const x = x0 + (a + i) * step, z = z0 + (b + j) * step, c = onRoad(x, z), t = flat(x, z), under = Math.max((c ? 1 - ramp(VERGE - 7, VERGE - 1, c.far) : 0), t ? (1 - ramp(4, 8.6, t.d)) * (t.y > 20 ? 4.5 : 0.45) : 0)
      pos.push(x, net[(b + j) * nx + a + i] - under * 1.6, z); nrm(x, z, nor); far.push(Math.min(c ? c.far - HALF : 30, t ? t.d + 0.5 : 30))
      if (i < w && j < h) { const k = j * (w + 1) + i, d = k + w + 1; index.push(k, d, k + 1, k + 1, d, d + 1) }
    }
    const q = new THREE.BufferGeometry()
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute('aRoad', new THREE.Float32BufferAttribute(far, 1)); q.setIndex(index)
    const o = new THREE.Mesh(q, mat)
    o.receiveShadow = true; o.castShadow = true
    g.add(o)
  }
  // the strips beside the road
  const SIDE = [-0.4, 0.3, 0.7, 1.2, 1.8, 2.5, 3.3, 4.4, 6, 8, 10.5, VERGE - HALF]
  for (const [n, list] of stretches.entries()) {
    if (n % 5 === 0) await rest(0.35 + (n / stretches.length) * 0.15)
    const pos: number[] = [], far: number[] = [], index: number[] = [], M = SIDE.length
    for (const s of [1, -1]) { const from = pos.length / 3; list.forEach((j, i) => {
      const m = marks[Math.max(0, j)]
      SIDE.forEach((d, k) => {
        const o = (HALF + d) * s, x = m.x + m.dz * o, z = m.z - m.dx * o, c = onRoad(x, z), real = c && c.far > HALF + d - 1.5 && !(k && c.far < HALF + 0.2)
        pos.push(x, k === 0 ? m.y + o * m.bank - 0.02 : height(x, z) + (k > M - 3 ? 0.03 : 0) - (real ? 0 : 0.4) - (Math.abs(x - SHOP.x) < 6.5 && Math.abs(z - SHOP.z) < 8.6 ? 0.2 : 0), z); far.push(Math.min(d, k ? (flat(x, z)?.d ?? 30) + 0.4 : 30))
        if (i < list.length - 1 && k < M - 1) { const a = from + i * M + k, b = a + M; if (s > 0) index.push(a, b, a + 1, a + 1, b, b + 1); else index.push(a, a + 1, b, a + 1, b + 1, b) }
      })
    }) }
    const q = new THREE.BufferGeometry()
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('aRoad', new THREE.Float32BufferAttribute(far, 1)); q.setIndex(index); q.computeVertexNormals()
    const o = new THREE.Mesh(q, mat)
    o.receiveShadow = true
    g.add(o)
  }
  await rest(0.5)
  g.add(...await buildFlats(mat, (k) => rest(0.5 + 0.25 * k)), await buildFar((k) => rest(0.75 + 0.25 * k)), buildLake())
  return g
}

/** The ground around the tracks and level places, with a point every metre. */
async function buildFlats(mat: THREE.Material, rest: (done: number) => Promise<void>) {
  const todo = new Set<number>(), W = 4000, out: THREE.Mesh[] = [], groups = new Map<number, number[]>()
  for (const f of flats) { const n = Math.ceil(f.half + 9.5); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (Math.hypot(a, b) < n) todo.add((Math.round(f.x) + a + 1000) * W + Math.round(f.z) + b + 1000) }
  for (const k of todo) { const x = Math.floor(k / W) - 1000, z = (k % W) - 1000, c = onRoad(x + 0.5, z + 0.5), q = flat(x + 0.5, z + 0.5); if (!q || q.d > 9.4 || (c && c.far < VERGE - 1.5)) continue; const g = Math.floor(x / 60 + 50) * 100 + Math.floor(z / 60 + 50), l = groups.get(g); if (l) l.push(x, z); else groups.set(g, [x, z]) }
  let done = 0
  for (const l of groups.values()) {
    if (done++ % 4 === 0) await rest(done / groups.size)
    const at = new Map<number, number>(), pos: number[] = [], nor: number[] = [], far: number[] = [], index: number[] = [], v = (x: number, z: number) => {
      const k = (x + 1000) * W + z + 1000, had = at.get(k)
      if (had !== undefined) return had
      const i = pos.length / 3, d = flat(x, z)?.d ?? 9.5, e = 0.7, a = height(x - e, z) - height(x + e, z), b = height(x, z - e) - height(x, z + e), n = Math.hypot(a, 2 * e, b)
      pos.push(x, height(x, z) + (d > 7 ? 0.05 : 0), z); nor.push(a / n, (2 * e) / n, b / n); far.push((bare(x, z) ?? 9.5) + 0.5); at.set(k, i)
      return i
    }
    for (let i = 0; i < l.length; i += 2) { const x = l[i], z = l[i + 1], a = v(x, z), b = v(x, z + 1), c = v(x + 1, z), d = v(x + 1, z + 1); index.push(a, b, c, c, b, d) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(far, 1)); g.setIndex(index)
    const o = new THREE.Mesh(g, mat); o.receiveShadow = o.castShadow = true; out.push(o)
  }
  return out
}

/** The mountains that close the valley. */
async function buildFar(rest: (done: number) => Promise<void>) {
  const cx = 140, cz = -50, [R, A] = P.far, pos: number[] = [], index: number[] = [], { x0, z0, nx, nz, step } = NET
  for (let r = 0; r <= R; r++) for (let a = 0; a <= A; a++) {
    if (!a && r % 24 === 0) await rest(r / R)
    const d = 640 * (11500 / 640) ** (r / R), w = (a / A) * Math.PI * 2, x = cx + Math.cos(w) * d, z = cz + Math.sin(w) * d
    const inside = Math.min(x - x0, x0 + (nx - 1) * step - x, z - z0, z0 + (nz - 1) * step - z)
    pos.push(x, (r ? landAt(x, z) : -40) - (inside > 0 ? Math.min(40, inside * 0.6) : 0), z)
    if (r < R && a < A) { const k = r * (A + 1) + a, b = k + A + 1; index.push(k, k + 1, b, b, k + 1, b + 1) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals()
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 }), p = positionWorld.xz
  const n = noise(p.div(900)), f = noise(p.div(170)), up = normalWorldGeometry.y, y = positionWorld.y
  const rockD = picture('rock_d', 'colour'), rockN = picture('rock_n')
  const forest = mix(vec3(0.055, 0.062, 0.022), vec3(0.24, 0.13, 0.025), smoothstep(0.42, 0.7, f.y.add(n.x.sub(0.5).mul(0.4)))).mul(f.w.mul(0.9).add(0.5))
  const meadow = vec3(0.24, 0.175, 0.08).mul(f.z.mul(0.5).add(0.75))
  const stone = vec3(0.17, 0.16, 0.15).mul(grey(texture(rockD, p.div(120))).mul(2.6).add(0.45))
  let c = mix(meadow, forest, smoothstep(0.3, 0.6, n.y.add(f.x.sub(0.5).mul(0.5)).add(smoothstep(40, 200, y).mul(0.12))))
  c = mix(c, stone, smoothstep(0.84, 0.70, up.add(f.w.sub(0.5).mul(0.12))).max(smoothstep(420, 620, y.add(f.y.mul(160)))))
  // snow lies in the hollows and on the ledges; the steep faces and the wind-blown ribs stay bare
  const fine = noise(p.div(61)), ledge = up.add(f.w.sub(0.5).mul(0.5)).add(fine.z.sub(0.5).mul(0.42)).add(fine.w.sub(0.5).mul(0.3))
  c = mix(c, vec3(0.62, 0.65, 0.70), smoothstep(480, 900, y.add(f.x.sub(0.5).mul(300))).mul(smoothstep(0.70, 0.86, ledge)).mul(0.92))
  m.colorNode = snowed(damp(c, 0.3), up, f.w)
  m.normalNode = toView(bump(normalWorldGeometry, mix(texture(rockN, p.div(290)), texture(rockN, p.div(83)), 0.5), 1.5))
  m.mrtNode = still
  const o = new THREE.Mesh(g, m)
  o.frustumCulled = false; o.name = 'far'
  return o
}

/** What the lake mirrors. The picture is drawn by the stage from a place just as far under the water. */
export const lake = { map: new THREE.RenderTarget(P.lake[0], P.lake[1], { type: THREE.HalfFloatType }), view: uniform(new THREE.Matrix4()), near: 0 }
class Mirrored extends (THREE.TempNode as unknown as new (type: string) => N) {
  slope: N
  constructor(slope: N) { super('vec3'); this.slope = slope }
  setup() { const q = lake.view.mul(vec4(positionWorld, 1)), at = q.xy.div(q.w).mul(vec2(0.5, -0.5)).add(0.5).add(this.slope); return texture(lake.map.texture, at.clamp(0.002, 0.998)).level(0).rgb }
}

function buildLake() {
  const g = new THREE.PlaneGeometry(LAKE.wide * 2.5, LAKE.long * 2.5, 1, 1).rotateX(-Math.PI / 2).translate(LAKE.x, 0, LAKE.z)
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.06, metalness: 0 }), p = positionWorld.xz, t = light.time
  const wave = Fn(([q]: N[]) => {
    const a = noise(q.div(23).add(vec2(t.mul(0.012), t.mul(0.007)))), b = noise(q.div(7.1).add(vec2(t.mul(-0.03), t.mul(0.021)))), c = noise(q.div(2.3).add(vec2(t.mul(0.05), t.mul(-0.06))))
    return vec2(a.z.sub(a.w), a.y.sub(a.z)).mul(0.3).add(b.xy.sub(b.zw).mul(0.34)).add(c.zw.sub(c.wz).mul(0.3))
  })
  const eye = positionWorld.distance(light.eye), n = wave(p).mul(0.11).mul(smoothstep(900, 60, eye).mul(0.75).add(0.25)).mul(noise(p.div(210)).x.mul(1.3).add(0.25))
  m.normalNode = toView(vec3(n.x, 1, n.y).normalize())
  const depth = landOn(p).x.negate().max(0)
  // the bed shines through clear water. The look is bent down where it goes in, and the water keeps the red light first
  const look = positionWorld.sub(light.eye).normalize(), bend = look.xz.div(look.y.negate().max(0.05).add(0.62)), bed = p.add(bend.mul(depth)).add(n.mul(depth).mul(2.5)), low = landOn(bed).x.negate().max(0), way = low.mul(look.y.abs().add(0.75).reciprocal().add(1))
  const pebble = texture(picture('gravel_d', 'colour'), bed.div(1.9)).rgb, light2 = noise(bed.div(3.1).add(vec2(t.mul(0.021), t.mul(-0.017)))), net = smoothstep(0.09, 0.0, light2.y.sub(light2.z).abs()).mul(smoothstep(0.1, 0.5, low)).mul(smoothstep(3.5, 1, low))
  const through = pebble.mul(vec3(1.25, 1.2, 1.05)).mul(net.mul(0.45).add(0.9)).mul(noise(bed.div(13)).x.mul(0.5).add(0.7)).mul(way.negate().mul(vec3(0.62, 0.17, 0.15)).exp())
  m.colorNode = through.add(mix(vec3(0.018, 0.105, 0.105), vec3(0.006, 0.05, 0.068), smoothstep(1.5, 7, low)).mul(way.negate().mul(0.42).exp().oneMinus()))
  m.roughnessNode = float(0.05).add(smoothstep(60, 900, eye).mul(0.16))
  m.envNode = new Mirrored(vec2(n.x.mul(0.35), n.y.abs().mul(0.9))) as unknown as THREE.Node<'vec3'>
  m.mrtNode = T.mrt({ velocity: (still as N).get('velocity'), albedo: vec4(T.diffuseColor.rgb, 0) })
  const o = new THREE.Mesh(g, m)
  o.name = 'lake'; o.receiveShadow = false
  return o
}
void STEP; void shore; void vec4; void normalLocal
