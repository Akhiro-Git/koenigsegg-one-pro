/** Broad-leaved trees and golden larches: detailed close by, simpler further off, and flat pictures of themselves in the distance. */
import * as THREE from 'three/webgpu'
import { grey, light, noise, picture, snowed, still, T, toView, type N } from './kit'
import { P, shapes } from './phone'
import { ramp } from './world'
import type { Tree } from './plant'
const { attribute, vec2, vec3, vec4, float, texture, positionGeometry, normalGeometry, uv, mix, smoothstep, varying, cameraPosition, sin, cos, select, mat3, screenCoordinate, interleavedGradientNoise, frameId } = T

const NAMES = ['broad', 'larch_a', 'larch_b', 'larch_c'] as const
type Ref = [number, number]
type Piece = { p: Ref; n: Ref; u: Ref; i: Ref; c?: Ref; tris: number; tex?: string }
type Shape = { high: number; lods: { leaf: Piece; bark: Piece[] }[] }

const DIRS = 8, CELL = P.trees.picture
export async function buildForest(renderer: THREE.WebGPURenderer, trees: Tree[]) {
  const raw = await shapes('trees'), n = new Uint32Array(raw, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))) as Record<string, Shape>, from = 4 + n
  const leafMap = [picture('leaf_broad', 'colour', false), picture('leaf_larch', 'colour', false)]
  const bark = Object.fromEntries((['trunk', 'branch', 'larch'] as const).map((k) => [k, [picture(`bark_${k}_d`, 'colour'), picture(`bark_${k}_n`)]]))
  const short = (t = '') => (t.includes('trunk') ? 'trunk' : t.includes('small') ? 'branch' : 'larch')
  const geo = (q: Piece) => {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw, from + q.p[0], q.p[1]), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw, from + q.n[0], q.n[1]), 4, true))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(raw, from + q.u[0], q.u[1]), 2))
    if (q.c) g.setAttribute('aLeaf', new THREE.BufferAttribute(new Uint8Array(raw, from + q.c[0], q.c[1]), 4, true))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(raw, from + q.i[0], q.i[1]), 1))
    return g
  }
  /** One leaf card in three, larger: enough for a shadow that falls far away. Every card is four points in a row. */
  const fewer = (g: THREE.InstancedBufferGeometry) => {
    const p = g.attributes.position, take: number[] = [], out = new THREE.InstancedBufferGeometry(), index: number[] = []
    for (let i = 0; i < p.count; i += 12) take.push(i, i + 1, i + 2, i + 3)
    const pos = new Float32Array(take.length * 3)
    for (let i = 0; i < take.length; i += 4) for (let c = 0; c < 3; c++) {
      let mid = 0
      for (let k = 0; k < 4; k++) mid += p.array[take[i + k] * 3 + c] / 4
      for (let k = 0; k < 4; k++) pos[(i + k) * 3 + c] = mid + (p.array[take[i + k] * 3 + c] - mid) * 1.62
    }
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) if (name !== 'position') { const w = a.itemSize, to = new (a.array.constructor as Float32ArrayConstructor)(take.length * w); take.forEach((v, i) => { for (let c = 0; c < w; c++) to[i * w + c] = a.array[v * w + c] }); out.setAttribute(name, new THREE.BufferAttribute(to, w, a.normalized)) }
    const ix = g.index!.array, fresh = new Map(take.map((v, i) => [v, i]))
    for (let i = 0; i < ix.length; i += 3) if (fresh.has(ix[i])) index.push(fresh.get(ix[i])!, fresh.get(ix[i + 1])!, fresh.get(ix[i + 2])!)
    out.setIndex(index)
    return out
  }
  // ---- where a tree stands and how it moves
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), cs = cos(A.w), sn = sin(A.w)
  const turn = (v: N) => vec3(v.x.mul(cs).add(v.z.mul(sn)), v.y, v.z.mul(cs).sub(v.x.mul(sn)))
  const stand = (leaf: boolean) => {
    const p = positionGeometry, w = turn(p).mul(B.x), h = p.y.div(16).max(0), t = light.time, ph = B.z.mul(40)
    const sway = sin(t.mul(0.9).add(ph)).mul(0.5).add(sin(t.mul(2.1).add(ph.mul(1.7))).mul(0.25)).mul(h.mul(h)).mul(0.16).mul(light.wind)
    let q = w.add(vec3(sway, 0, sway.mul(0.6)))
    if (leaf) { const l = attribute('aLeaf', 'vec4'), f = sin(t.mul(5.2).add(l.y.mul(60)).add(ph)).mul(0.035).mul(light.wind); q = q.add(vec3(f, f.mul(0.7), f.negate())) }
    return A.xyz.add(q)
  }
  // How much of a tree is there while two versions of it change places. Each dot of the picture belongs to one of the two:
  // from 0 to 1 it is the one that is leaving, from 0 to -1 the one that takes over, and 2 is a whole tree.
  // The new one is there in full before the old one starts to go, so that a tree never gets thin.
  const share = (v: N) => { const f = varying(v), n = interleavedGradientNoise(screenCoordinate.yx.add(vec2(37, 11)).add(float(frameId).mod(16).mul(5.588))); return f.greaterThanEqual(0).select(n.greaterThan(f.mul(-2).add(1)), n.lessThan(f.mul(2).add(2))) }
  /** The colours of autumn, from green over yellow to orange. */
  const autumn = (h: N) => mix(mix(mix(vec3(0.13, 0.18, 0.028), vec3(0.56, 0.41, 0.045), smoothstep(0.1, 0.5, h)), vec3(0.60, 0.215, 0.028), smoothstep(0.62, 1.0, h)), vec3(0.20, 0.115, 0.05), smoothstep(1.15, 1.5, h))
  const golden = (h: N) => mix(vec3(0.66, 0.36, 0.04), vec3(0.56, 0.41, 0.07), h)
  // spruces stay dark green: they are the ones with a number above two
  const needles = (h: N, own: N) => mix(golden(h), mix(vec3(0.05, 0.088, 0.03), vec3(0.082, 0.125, 0.032), own.sub(2).clamp(0, 1)), smoothstep(1.8, 1.9, own))
  const leafMat = (larch: boolean) => {
    const m = new THREE.MeshSSSNodeMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 }), t = texture(leafMap[larch ? 1 : 0], uv()), l = varying(attribute('aLeaf', 'vec4')), b = varying(B)
    const hue = b.y.add(l.y.sub(0.5).mul(larch ? 0.5 : 0.46)).add(larch ? 0 : l.z.sub(0.6).mul(0.25)).clamp(0, 1.6)
    const c = (larch ? needles(hue, b.y) : autumn(hue)).mul(grey(t.rgb).mul(larch ? 3.6 : 7.5).add(0.25)).mul(l.y.mul(0.5).add(0.72)), open = mix(0.34, 1, l.x)
    m.positionNode = stand(true); m.maskNode = share(B.w)
    m.colorNode = snowed(c.mul(open), l.x.mul(0.7).add(l.y.mul(0.3)), l.y, 0.62)
    m.opacityNode = t.a
    const nw = varying(turn(normalGeometry)), up = nw.normalize().mul(0.75).add(vec3(0, 0.42, 0)).normalize()
    m.normalNode = toView(up)
    m.thicknessColorNode = c.mul(vec3(1.15, 1.0, 0.55)).mul(open)
    m.thicknessDistortionNode = float(0.25); m.thicknessAmbientNode = float(0.3); m.thicknessAttenuationNode = float(0.36); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(1.6)
    m.mrtNode = still
    return m
  }
  const barkMat = (k: string) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 }), t = texture(bark[k][0], uv()), h = varying(positionGeometry.y), q = noise(varying(A.xz).div(3).add(h.div(4)))
    m.positionNode = stand(false); m.maskNode = share(B.w)
    m.colorNode = vec3(grey(t.rgb)).mul(k === 'larch' ? vec3(3.4, 2.9, 2.5) : vec3(0.92, 0.84, 0.72)).mul(q.y.mul(0.5).add(0.7)).mul(smoothstep(-0.1, 0.7, h).mul(0.5).add(0.5))
    m.normalNode = toView(varying(turn(normalGeometry)).normalize())
    m.mrtNode = still
    return m
  }
  const leaves = [leafMat(false), leafMat(true)], barks: Record<string, THREE.Material> = { trunk: barkMat('trunk'), branch: barkMat('branch'), larch: barkMat('larch') }

  // ---- a list of places that can be filled again for every picture
  const bin = (max: number) => ({ a: new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, b: new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, n: 0, max, users: [] as THREE.Mesh[] })
  type Bin = ReturnType<typeof bin>
  const group = new THREE.Group()
  const use = (b: Bin, g: THREE.InstancedBufferGeometry, m: THREE.Material, shadow: number) => {
    g.setAttribute('iA', b.a); g.setAttribute('iB', b.b); g.instanceCount = 0
    const o = new THREE.Mesh(g, m)
    o.frustumCulled = false; o.receiveShadow = !shadow; o.castShadow = shadow > 0; o.matrixAutoUpdate = false
    if (shadow) o.layers.set(shadow)
    b.users.push(o); group.add(o)
  }
  const MAX = P.trees.most, near: Bin[][] = [], dark: Bin[][] = []
  NAMES.forEach((name, k) => {
    const s = head[name]
    near.push(s.lods.map((l, i) => { const b = bin(MAX[i]); use(b, geo(l.leaf), leaves[k ? 1 : 0], 0); for (const q of l.bark) use(b, geo(q), barks[short(q.tex)], 0); for (const o of b.users) o.renderOrder = i - 4; return b }))
    // the last list is for trees whose shadow can't fall close to the camera
    dark.push(P.trees.shadow.map((i, j) => { const b = bin(i === 1 ? 60 : 700), l = s.lods[Math.min(i, 2)], on = j === 2 ? 3 : 2; use(b, i > 2 ? fewer(geo(l.leaf)) : geo(l.leaf), leaves[k ? 1 : 0], on); for (const q of l.bark) use(b, geo(q), barks[short(q.tex)], on); return b }))
  })

  // ---- pictures of every kind of tree from eight sides
  const half = NAMES.map((k) => Math.max(head[k].high / 2 + 0.8, 8.4))
  const target = () => new THREE.RenderTarget(DIRS * CELL, NAMES.length * CELL, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 })
  const look = target(), bent = target()
  await Promise.all(leafMap.concat(Object.values(bark).flat()).map((t) => new Promise<void>((ok) => { const w = () => (t.image ? ok() : setTimeout(w, 20)); w() })))
  {
    const scene = new THREE.Scene(), was = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), col = renderer.getClearColor(new THREE.Color())
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
    const shoot = (to: THREE.RenderTarget, what: 'look' | 'bent') => {
      renderer.setRenderTarget(to); renderer.setClearColor(what === 'look' ? 0x000000 : 0x8080ff, 0); renderer.clear()
      const auto = renderer.autoClear
      renderer.autoClear = false
      NAMES.forEach((name, k) => {
        const s = head[name].lods[0], made: THREE.Mesh[] = []
        const put = (q: Piece, leaf: boolean) => {
          const g = geo(q), h = new THREE.BufferGeometry()
          for (const [key, v] of Object.entries(g.attributes)) h.setAttribute(key, v)
          h.setIndex(g.index)
          const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: leaf ? 0.4 : 0 }), t = texture(leaf ? leafMap[k ? 1 : 0] : bark[short(q.tex)][0], uv())
          // red: how bright the leaf is, green: leaf or bark, blue: a random number for the colour
          if (what === 'look') { const l = leaf ? attribute('aLeaf', 'vec4') : null; m.colorNode = leaf ? vec3(grey(t.rgb).mul(k ? 3.6 : 7.5).add(0.25).mul(l.y.mul(0.5).add(0.72)).mul(mix(0.34, 1, l.x)).mul(0.4), 1, l.y) : vec3(grey(t.rgb).mul(k ? 3 : 0.9), 0, 0.5) } else m.colorNode = normalGeometry.xyz.normalize().mul(0.5).add(0.5)
          m.opacityNode = leaf ? t.a : float(1)
          const o = new THREE.Mesh(h, m)
          o.frustumCulled = false; scene.add(o); made.push(o)
        }
        put(s.leaf, true); s.bark.forEach((q) => put(q, false))
        const R = half[k]
        Object.assign(cam, { left: -R, right: R, top: R, bottom: -R }); cam.updateProjectionMatrix()
        for (let d = 0; d < DIRS; d++) {
          const w = (d / DIRS) * Math.PI * 2
          cam.position.set(Math.sin(w) * 40, R - 0.4, Math.cos(w) * 40); cam.lookAt(0, R - 0.4, 0)
          to.viewport.set(d * CELL, k * CELL, CELL, CELL); to.scissor.set(d * CELL, k * CELL, CELL, CELL); to.scissorTest = true
          renderer.render(scene, cam)
        }
        for (const o of made) { scene.remove(o); (o.material as THREE.Material).dispose() }
      })
      renderer.autoClear = auto
    }
    shoot(look, 'look'); shoot(bent, 'bent')
    renderer.setRenderTarget(was); renderer.setClearColor(col, alpha)
  }
  const cards = bin(19000), near360 = bin(900)
  const card = (plain: boolean) => {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const m = plain ? new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.3 }) : new THREE.MeshSSSNodeMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.3 })
    const kind = B.w.div(8).floor(), R = select(kind.lessThan(0.5), half[0], select(kind.lessThan(1.5), half[1], select(kind.lessThan(2.5), half[2], half[3]))), size = R.mul(B.x)
    const to = cameraPosition.sub(A.xyz), l = to.xz.length().max(0.1), side = vec3(to.z.div(l), 0, to.x.div(l).negate())
    m.positionNode = A.xyz.add(vec3(0, size.sub(B.x.mul(0.4)), 0)).add(side.mul(positionGeometry.x).mul(size)).add(vec3(0, 1, 0).mul(positionGeometry.y).mul(size))
    const angle = varying(to.x.atan(to.z).sub(A.w).div(Math.PI * 2).add(2).mul(DIRS)), vk = varying(kind), b = varying(B), q = varying(positionGeometry.xy).mul(0.5).add(0.5)
    // between two pictures only the nearer one shows, except halfway, where one melts into the other
    const pick = plain ? angle.add(0.5).floor().mod(DIRS) : angle.floor().add(interleavedGradientNoise(screenCoordinate.xy.add(float(frameId).mod(16).mul(5.588))).lessThan(smoothstep(0.38, 0.62, angle.fract())).select(1, 0)).mod(DIRS)
    // pictures taken by the card have their first row at the top
    const at = vec2(pick.add(q.x.mul(0.985).add(0.0075)).div(DIRS), vk.add(0.5).floor().add(q.y.oneMinus().mul(0.985).add(0.0075)).div(NAMES.length))
    const c = texture(look.texture, at), nn = texture(bent.texture, at).xyz.mul(2).sub(1), a = c.a.max(0.02), lum = c.r.div(a).mul(2.5), leaf = c.g.div(a).clamp(0, 1), rnd = c.b.div(a)
    const larch = smoothstep(0.4, 0.6, vk), hue = b.y.add(rnd.sub(0.5).mul(0.46)).clamp(0, 1.6), tone = mix(autumn(hue), needles(hue, b.y), larch)
    const own = snowed(mix(vec3(lum.mul(0.4)), tone.mul(lum), leaf), lum.mul(0.7), rnd, 0.62)
    m.opacityNode = c.a; m.maskNode = share(B.w.sub(kind.mul(8)).sub(4))
    const yaw = varying(vec2(cs, sn)), nw = vec3(nn.x.mul(yaw.x).add(nn.z.mul(yaw.y)), nn.y, nn.z.mul(yaw.x).sub(nn.x.mul(yaw.y)))
    const face = nw.mul(0.8).add(vec3(0, 0.35, 0)).normalize()
    if (plain) { m.colorNode = own.mul(light.sunColor.mul(face.dot(light.sun).max(0).add(leaf.mul(0.3))).add(light.sky.mul(0.8))).div(Math.PI); return { g, m } }
    m.colorNode = own
    m.normalNode = toView(face)
    if (!(m instanceof THREE.MeshSSSNodeMaterial)) return { g, m }
    m.thicknessColorNode = tone.mul(lum).mul(leaf).mul(vec3(1.15, 1, 0.55))
    m.thicknessDistortionNode = float(0.25); m.thicknessAmbientNode = float(0.3); m.thicknessAttenuationNode = float(0.36); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(1.6)
    m.mrtNode = still
    return { g, m }
  }
  { const { g, m } = card(false); use(cards, g, m, 0) }
  // the trees around the car, for its reflections
  const mirrored = new THREE.Group()
  { const { g, m } = card(true); use(near360, g, m, 0); mirrored.add(near360.users[0]) }
  // and those in the distance, for the lake
  { const { g, m } = card(true); use(cards, g, m, 0); const o = cards.users[1]; o.name = 'distant'; mirrored.add(o) }
  void vec4; void mat3; void light

  const all = [...near.flat(), ...dark.flat(), cards, near360], fr = new THREE.Frustum(), M = new THREE.Matrix4(), ball = new THREE.Sphere()
  const row = (a: Float32Array, c: Float32Array, i: number, t: Tree, w: number) => { a[i] = t.x; a[i + 1] = t.y; a[i + 2] = t.z; a[i + 3] = t.yaw; c[i] = t.size; c[i + 1] = t.hue; c[i + 2] = (t.x * 0.37 + t.z * 0.73) % 1; c[i + 3] = w }
  const add = (b: Bin, t: Tree, part = 2) => { if (b.n >= b.max) return false; row(b.a.array as Float32Array, b.b.array as Float32Array, b.n++ * 4, t, b === cards || b === near360 ? t.kind * 8 + 4 + part : part); return true }
  const AT = P.trees.at, FAR = P.trees.whole, [THIN, GONE] = P.trees.bushes, SHADE = P.shadow.trees, ROUND = P.trees.around ** 2, SOFT = 0.8
  // the trees in squares of land: far squares are taken over whole, as pictures
  const W = 48, squares = [...trees.reduce((all, t) => { const k = Math.floor(t.x / W) * 1000 + Math.floor(t.z / W), l = all.get(k); if (l) l.push(t); else all.set(k, [t]); return all }, new Map<number, Tree[]>()).values()].map((list) => {
    const box = new THREE.Box3(); for (const t of list) { box.expandByPoint(ball.center.set(t.x - 9 * t.size, t.y - 2, t.z - 9 * t.size)); box.expandByPoint(ball.center.set(t.x + 9 * t.size, t.y + 22 * t.size, t.z + 9 * t.size)) }
    const big = list.filter((t) => t.size >= 0.3), a = new Float32Array(big.length * 4), b = new Float32Array(big.length * 4)
    big.forEach((t, i) => row(a, b, i * 4, t, t.kind * 8 + 6))
    return { list, a, b, n: big.length, ball: box.getBoundingSphere(new THREE.Sphere()), d: 0 }
  })
  const sorted = new THREE.Vector3(1e9, 0, 0), wide = new THREE.PerspectiveCamera(), broad = new THREE.Frustum()
  /** Can the shadow of a tree be in the picture? It lies between the tree and the place on the ground where its top falls. */
  const falls = (x: number, y: number, z: number, r: number, long: number) => {
    const s = light.sun.value
    for (let i = 0; i < 4; i++) { const { normal: n, constant: c } = broad.planes[i], here = n.x * x + n.y * y + n.z * z + c; if (here < -r && here - (n.x * s.x + n.y * s.y + n.z * s.z) * long < -r) return false }
    return true
  }
  return {
    group, mirrored, distant: cards.users[1], atlas: look, reach: AT,
    /** `reach`: how far away a tree can stand and still throw its shadow close to the camera. */
    update(cam: THREE.PerspectiveCamera, car = cam.position, reach = SHADE) {
      for (const b of all) b.n = 0
      fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), THREE.WebGPUCoordinateSystem, true)
      const { x, y, z } = cam.position
      // shadows further off are drawn for every second or fourth picture, so they need some room to the sides
      wide.fov = Math.min(150, cam.fov * 1.25 + 6); wide.aspect = cam.aspect; wide.near = 0.1; wide.far = 2000; wide.updateProjectionMatrix()
      broad.setFromProjectionMatrix(M.multiplyMatrices(wide.projectionMatrix, cam.matrixWorldInverse), THREE.WebGPUCoordinateSystem)
      const long = Math.min(260, 26 / Math.max(0.08, light.sun.value.y))
      // near ones first, so that they hide what stands behind them
      if (sorted.distanceToSquared(cam.position) > 64) { sorted.copy(cam.position); for (const q of squares) q.d = q.ball.center.distanceTo(sorted) - q.ball.radius; squares.sort((a, b) => a.d - b.d) }
      for (const q of squares) {
        const inside = fr.intersectsSphere(q.ball)
        if (q.d > FAR) {
          if (!inside || cards.n + q.n > cards.max) continue
          ;(cards.a.array as Float32Array).set(q.a, cards.n * 4); (cards.b.array as Float32Array).set(q.b, cards.n * 4); cards.n += q.n
          continue
        }
        if (!inside && q.d > SHADE + 10) continue
        for (const t of q.list) {
          const low = t.size < 0.3, dx = t.x - x, dy = t.y + (low ? 0 : 7) - y, dz = t.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), seen = low ? d * 3.2 : d
          if (seen < SHADE && (d < 12 || falls(t.x, t.y + 9 * t.size, t.z, 13 * t.size + 4, long))) {
            const f = low ? 0 : 1 - ramp(18, 27, d), last = seen > SHADE - 30 ? 1 - ramp(SHADE - 30, SHADE, seen) : 2
            if (f > 0) add(dark[t.kind][0], t, f < 1 ? f : 2)
            if (f < 1) add(dark[t.kind][d < reach ? 1 : 2], t, f > 0 ? -f : last)
          }
          if (!low && (t.x - car.x) ** 2 + (t.z - car.z) ** 2 < ROUND) add(near360, t)
          if (!inside || (low && d > GONE)) continue
          ball.center.set(t.x, t.y + 9 * t.size, t.z); ball.radius = 13 * t.size
          if (!fr.intersectsSphere(ball)) continue
          const at = AT[t.kind ? 1 : 0], put = (i: number, part: number) => { while (i < 3 && !add(near[t.kind][i], t, part)) i++; if (i === 3) add(cards, t, part) }
          let i = low ? 1 : 0
          while (i < 3 && seen >= at[i]) i++
          // close to the next version, both stand there and one melts into the other
          const f = i < 3 ? 1 - ramp(at[i] * SOFT, at[i], seen) : low && d > THIN ? 1 - ramp(THIN, GONE, d) : 1
          if (f >= 1) put(i, 2)
          else { put(i, f); if (i < 3) put(i + 1, -f) }
        }
      }
      for (const b of all) {
        b.a.clearUpdateRanges(); b.b.clearUpdateRanges(); b.a.addUpdateRange(0, b.n * 4); b.b.addUpdateRange(0, b.n * 4); b.a.needsUpdate = b.b.needsUpdate = true
        for (const o of b.users) { (o.geometry as THREE.InstancedBufferGeometry).instanceCount = b.n; o.visible = b.n > 0 }
      }
    },
  }
}
