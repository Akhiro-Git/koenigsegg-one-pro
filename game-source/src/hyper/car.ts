/** The green car: its paint, glass, lamps and wheels. The shape is the same model as on the site. */
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { CarState } from '../sim/chassis'
import { lightBar } from '../car/lightBar'
import { makeWing, tiltWing } from '../sim/wing'
import { cabin, HANDS, mirror, panes, screen, seat, shown, turning } from './inside'
import { light, T, type N } from './kit'
import { P as KIND } from './phone'
import { around, polished } from './probe'
import { chains } from './chains'
import { beside, daylight, DOORED, doors, hinged, lift, mark } from './doors'
import { makeBay } from './bay'
import { makeTrim, type Spot } from './trim'
import { join } from './merge'
import { BODY, FINISH, METAL, STRIPES, TRIM, type Look } from './look'
import { madeRims, type Rim } from './rims'
import { fitTyre, rubber } from './tyres'
import { whirl } from './whirl'
const { attribute, uniform, varying, vec2, vec3, vec4, float, texture, uv, positionGeometry, normalGeometry, mix, smoothstep, step, select, sin, cos, transformNormalToView, dot, exp, normalView, positionViewDirection, positionPrevious, interleavedGradientNoise, screenCoordinate, Fn } = T

const LENGTH = 4.5
const u = {
  paint: uniform(new THREE.Color()), accent: uniform(new THREE.Color()), wheel: uniform(new THREE.Color()), head: uniform(0.3), tail: uniform(0.45),
  spin: uniform(new THREE.Vector4(0, 0, 0, 0)), travel: uniform(new THREE.Vector4(0, 0, 0, 0)), turn: uniform(new THREE.Vector2()), axles: uniform(new THREE.Vector4()), hot: uniform(new THREE.Vector4(0, 0, 0, 0)),
  // the same in the last picture, how much each rim is a blur, and a number that changes with every picture
  spin0: uniform(new THREE.Vector4(0, 0, 0, 0)), travel0: uniform(new THREE.Vector4(0, 0, 0, 0)), turn0: uniform(new THREE.Vector2()), whirl: uniform(new THREE.Vector4(0, 0, 0, 0)), grain: uniform(0), chain: uniform(0),
  // the finish of the paint, and the coloured line on the tyres
  metal: uniform(0.35), rough: uniform(0.36), coat: uniform(1), stripe: uniform(new THREE.Color()), lined: uniform(0),
}
/** Fine noise that is new in every picture, so that things can fade without glass. */
const grain = interleavedGradientNoise(screenCoordinate.xy.add(u.grain))
const INSIDE = ['Seats', 'InCarbonFiber', 'Cockpit', 'Emissive', 'Steel']

export async function buildCar() {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.loadAsync(KIND.car)
  scene.updateMatrixWorld(true)
  const src: THREE.Mesh[] = []
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) src.push(o as THREE.Mesh) })
  // the tyres first: they tell where the axles are
  src.sort((a, b) => Number((b.material as THREE.Material).name === 'Tyre') - Number((a.material as THREE.Material).name === 'Tyre'))
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3())
  const floorY = new THREE.Box3().setFromObject(src.find((o) => (o.material as THREE.Material).name === 'Tyre')!).min.y, k = LENGTH / size.z
  const place = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -floorY, -mid.z))
  const car = new THREE.Group()
  const radius = [0.33, 0.35]
  let refit = (_: Rim) => {}, fitted: Rim = 'original'
  /** Where a point of each part is and which way it faces. Every such pair is one of the few things a point can hand on. */
  const spots: Record<string, Spot> = {}
  let spun: THREE.Mesh | undefined, net: THREE.Mesh | undefined, shots = 0, pace = 1 / 60
  // which of the four wheels a point belongs to: front left, front right, rear left, rear right
  const P = positionGeometry, which = select(P.z.greaterThan(0), select(P.x.greaterThan(0), vec4(1, 0, 0, 0), vec4(0, 1, 0, 0)), select(P.x.greaterThan(0), vec4(0, 0, 1, 0), vec4(0, 0, 0, 1)))
  const front = P.z.greaterThan(0), ax = select(front, u.axles.xy, u.axles.zw)
  // forwards is a positive turn: the top of the wheel moves the way the car goes
  const roll = (v: N, a: N) => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.z.mul(c).add(v.y.mul(s))) }
  const swing = (v: N, a: N) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) }
  for (const o of src) {
    const g = o.geometry.clone(), old = o.material as THREE.MeshStandardMaterial, part = old.name, mat = place.clone().multiply(o.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(mat), v = new THREE.Vector3()
    for (const key of ['position', 'normal']) { const a = g.getAttribute(key), out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (key === 'position') v.applyMatrix4(mat); else v.applyMatrix3(nm).normalize(); v.toArray(out, i * 3) } g.setAttribute(key, new THREE.BufferAttribute(out, 3)) }
    // the file packs its numbers tightly; the graphics card wants plain ones
    for (const key of Object.keys(g.attributes)) { const a = g.getAttribute(key); if (key === 'position' || key === 'normal') continue; if (!['uv', '_shade'].includes(key)) { g.deleteAttribute(key); continue } const n = a.itemSize, out = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = a.getComponent(i, j); g.setAttribute(key, new THREE.BufferAttribute(out, n)) }
    if (part === 'Tyre') { const p = g.getAttribute('position'), f = new THREE.Box3(), r = new THREE.Box3(); for (let i = 0; i < p.count; i++) (v.fromBufferAttribute(p, i).z > 0 ? f : r).expandByPoint(v); const a = f.getCenter(new THREE.Vector3()), b = r.getCenter(new THREE.Vector3()); u.axles.value.set(a.z, a.y, b.z, b.y); radius[0] = (f.max.y - f.min.y) / 2; radius[1] = (r.max.y - r.min.y) / 2 }
    const coated = part === 'Body' || part === 'OutCarbonFiber', wheel = ['Rims', 'Tyre', 'DiskBrake'].includes(part), rolls = part !== 'DiskBrake'
    const m = new THREE.MeshPhysicalNodeMaterial({ metalness: old.metalness, roughness: old.roughness, side: old.side })
    m.name = part
    const map = old.map ? texture(old.map, uv()) : vec4(old.color.r, old.color.g, old.color.b, 1), mask = old.aoMap ? texture(old.aoMap, uv()).rg : vec2(0)
    if (old.map) old.map.anisotropy = KIND.slant
    const doored = DOORED.includes(part); if (doored) mark(g, part)
    const at = varying(P), face = varying(normalGeometry), open = varying(g.getAttribute('_shade') ? attribute('_shade', 'float') : float(1)).mul(1.7).clamp(0, 1)
    /** Whether a point moves with a door. */
    const mine: N | false = doored && varying(attribute('aDoor', 'float').greaterThan(0.5).select(1, 0))
    let c: N = map.rgb.mul(vec3(old.color.r, old.color.g, old.color.b)), rough: N = old.roughnessMap ? texture(old.roughnessMap, uv()).g.mul(old.roughness) : float(old.roughness), metal: N = old.metalnessMap ? texture(old.metalnessMap, uv()).b.mul(old.metalness) : float(old.metalness)
    if (part === 'Body') { c = mix(c, u.paint, mask.r); metal = mix(metal, u.metal, mask.r); rough = mix(rough, u.rough, mask.r) }
    if (part === 'Rims') { c = u.wheel.mul(map.r.mul(4).add(0.7)); metal = float(1); rough = float(0.32) }
    c = mix(c, u.accent, mask.g)
    // the back of a door's skin is bare and dark; it only shows through the gaps of an open one
    if (part === 'Body' && mine) { const back = select(T.frontFacing, 0, mine); c = mix(c, vec3(0.012), back); metal = mix(metal, 0, back); rough = mix(rough, 0.8, back) }
    let relief: N
    if (part === 'Tyre') {
      // a thin line on the side of the rubber
      const hub = select(at.z.greaterThan(0), u.axles.yx, u.axles.wz), r = at.yz.sub(hub).length(), top = select(at.z.greaterThan(0), radius[0], radius[1])
      const w = rubber(at.yz.sub(hub), at.x, face, select(at.z.greaterThan(0), vec2(0.765, 1.035), vec2(0.735, 1.04)), top, varying(dot(which, u.whirl))); c = w.color; rough = w.rough; metal = float(0); relief = w.normal
      const on = smoothstep(0.004, 0.002, r.sub(top.mul(0.885)).abs().sub(0.0045)).mul(smoothstep(0.55, 0.8, face.normalize().x.abs())).mul(u.lined); c = mix(c, u.stripe, on)
    }
    if (coated) {
      m.clearcoat = 1; m.clearcoatRoughness = 0.03; if (part === 'Body') m.clearcoatNode = mix(1, u.coat, mask.r)
    }
    let shade: N = open
    if (INSIDE.includes(part)) shade = mix(0.35, 1, open)
    if (part !== 'Body') shade = shade.mul(mix(0.35, 1, smoothstep(0.12, 0.42, at.y)))
    if (part === 'Tyre') shade = shade.max(0.5)
    const room = cabin(at), sun = daylight(at, face, mine); shade = mix(shade, shade.max(room.light), room.in); shade = mix(shade, shade.max(at.y.mul(0.45).add(0.55).min(0.95)), sun.in)
    m.aoNode = shade
    // eyes get used to the dark inside an open car, so the leather and the carbon there are shown a little lighter
    const ajar = INSIDE.includes(part) ? sun.in.mul(room.in.oneMinus()) : float(0)
    m.colorNode = c.mul(mix(0.45, 1, shade)).mul(room.in.mul(1.6).add(1).add(ajar.mul(part === 'InCarbonFiber' ? lift(at, mine || float(0)) : 1.1))).add(room.in.mul(0.022)).add(ajar.mul(0.014)); m.roughnessNode = rough; m.metalnessNode = metal
    m.envNode = around(mix(0.06, 1, shade.mul(shade))); m.mrtNode = polished
    let glassy: { up: N; a: N } | null = null
    spots[part] = { at, face, color: c, rough, mine }
    if (old.normalMap) m.normalNode = T.normalMap(texture(old.normalMap, uv()), vec2(old.normalScale.x, old.normalScale.y))
    if (part === 'Emissive') m.emissiveNode = (old.emissiveMap ? texture(old.emissiveMap, uv()).rgb : vec3(1)).mul(vec3(old.emissive.r, old.emissive.g, old.emissive.b)).mul(3).mul(u.head)
    // the rear lamps are the same deep red as the bar, their single lights run together behind the lens
    if (part === 'Emissive' && old.emissiveMap) { const seen = (b: number) => (texture(old.emissiveMap, uv()) as N).bias(b).rgb.dot(vec3(0.6, 0.3, 0.1)), on = seen(0).mul(0.16).add(seen(2).mul(0.5)).add(seen(4).mul(1.1)); m.emissiveNode = select(at.z.greaterThan(0), m.emissiveNode, vec3(1, 0.01, 0.006).mul(on).mul(u.tail.mul(u.tail).mul(1.5).add(0.35))) }
    // behind the lens of each rear lamp a ring of light runs round, with a thin line through the middle, and the reflector takes some of it
    if (['Emissive', 'Steel', 'Cockpit'].includes(part)) {
      const x = at.x.abs(), ring = vec2(x.sub(x.clamp(0.563, 0.794)), at.y.sub(0.6715)).length().sub(0.0348).abs(), line = vec2(x.sub(x.clamp(0.575, 0.80)), at.y.sub(0.673)).length(), here = step(at.z, -1.83).mul(step(0.62, at.y)).mul(step(at.y, 0.722)).mul(step(0.505, x)).mul(step(x, 0.85))
      const lit = exp(ring.div(0.0042).pow(2).negate()).add(exp(line.div(0.0034).pow(2).negate()).mul(0.55)).add(exp(ring.div(-0.013)).mul(0.10)).add(0.02), on = lit.mul(here).mul(smoothstep(0.5, 1.5, u.tail).mul(2.6).add(0.55)).mul(mix(2.4, 1, light.night))
      m.emissiveNode = ((m.emissiveNode as N) ?? vec3(0)).add(vec3(1, on.mul(0.02).add(0.006), 0.006).mul(on))
    }
    // the light bar shines on the bodywork around it
    if (['Body', 'OutCarbonFiber', 'Grills'].includes(part)) { const to = vec3(at.x.clamp(-0.57, 0.57), 0.7325, -2.05).sub(at), r = to.length(); m.emissiveNode = vec3(1, 0.008, 0.004).mul(c.r.mul(0.7).add(0.05)).mul(u.tail.mul(u.tail).mul(0.27).add(0.1)).mul(face.normalize().dot(to.div(r)).add(0.28).max(0).div(r.mul(8).add(r.mul(r).mul(130)).add(1))).mul(step(at.z, -1.2)) }
    if (part === 'Cockpit') {
      m.transparent = true; m.depthWrite = false
      const pane = smoothstep(0.85, 0.95, map.a).oneMinus(), edge = dot(normalView, positionViewDirection).abs().oneMinus().pow(4)
      m.opacityNode = mix(map.a, mix(map.a.mul(0.5).add(edge.mul(0.6)).add(0.12), edge.mul(0.25).add(0.05), seat), pane)
      m.side = THREE.DoubleSide
      // the side window of an open door is clear glass: one looks through it, and at a slant it mirrors the land
      if (mine) { const up = mine.mul(pane).mul(beside(at)), a = dot(normalView, positionViewDirection).abs().oneMinus().pow(5).mul(0.9).add(0.05); glassy = { up, a }; m.opacityNode = mix(m.opacityNode as N, a, up) }
    }
    if (wheel) {
      const pivot = vec3(select(P.x.greaterThan(0), 0.9, -0.9), 0, u.axles.x), axis = vec3(0, ax.y, ax.x)
      const pose = (spin: N, turn: N, travel: N) => { const steer = select(front, dot(which.xy, turn), 0.0), a = rolls ? roll(P.sub(axis), dot(which, spin)).add(axis) : P; return select(front, swing(a.sub(pivot), steer).add(pivot), a).add(vec3(0, dot(which, travel), 0)) }
      // where each point was in the last picture, or the wheels would smear
      m.positionNode = Fn(() => { positionPrevious.assign(pose(part === 'Rims' ? u.spin0 : u.spin, u.turn0, u.travel0)); return pose(u.spin, u.turn, u.travel) })()
      const steer = select(front, dot(which.xy, u.turn), 0.0), n1 = rolls ? roll(normalGeometry, dot(which, u.spin)) : normalGeometry
      m.normalNode = transformNormalToView(varying(select(front, swing(n1, steer), n1))).normalize()
      if (relief) { const spin = varying(dot(which, u.spin)), n2 = roll(relief, spin); m.normalNode = transformNormalToView(select(at.z.greaterThan(0), swing(n2, varying(steer)), n2)).normalize() }
      if (part === 'Rims') {
        const [fz, fy, rz, ry] = u.axles.value.toArray(), q = g.getAttribute('position'), far = [0, 0]
        for (let i = 0; i < q.count; i++) { const f = q.getZ(i) > 0 ? 0 : 1; far[f] = Math.max(far[f], Math.hypot(q.getY(i) - [fy, ry][f], q.getZ(i) - [fz, rz][f])) }
        const reach = select(front, far[0] * 0.9, far[1] * 0.9), blur = varying(dot(which, u.whirl)), inner = varying(P.sub(axis).yz.length().sub(reach))
        m.maskNode = inner.greaterThan(0).or(grain.greaterThanEqual(blur))
        const blurred = (from: THREE.BufferGeometry) => join([[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([side, b]) => whirl(from, (x, z) => x * side > 0 && z > 0 === !b, [fy, ry][b], [fz, rz][b], far[b] * 0.905, side)), ['position', 'normal', 'aFull']), disc = blurred(g), full = varying(attribute('aFull', 'vec3')), w = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, roughness: 0.4 })
        w.name = 'Whirl'
        w.positionNode = Fn(() => { positionPrevious.assign(pose(u.spin, u.turn0, u.travel0)); return pose(u.spin, u.turn, u.travel) })()
        w.normalNode = transformNormalToView(varying(select(front, swing(normalGeometry, steer), normalGeometry))).normalize()
        // between the spokes one sees the dark inside and the brake disc
        const rotor = smoothstep(0.075, 0.085, full.z).mul(smoothstep(0.2, 0.19, full.z)), lit = full.y.mul(1.7).clamp(0, 1).mul(0.55).add(0.45)
        w.colorNode = mix(mix(vec3(0.012), vec3(0.09), rotor), u.wheel.mul(0.74).mul(lit), full.x); w.metalnessNode = mix(float(0.5), float(1), full.x)
        w.emissiveNode = vec3(1, 0.16, 0.02).mul(varying(dot(which, u.hot))).mul(rotor).mul(full.x.oneMinus())
        w.maskNode = grain.lessThan(blur); w.envNode = around(lit); w.mrtNode = polished
        spun = new THREE.Mesh(disc, w); spun.frustumCulled = false; spun.receiveShadow = true; spun.name = 'Whirl'; spun.visible = false; car.add(spun)
        const sets = new Map<Rim, [THREE.BufferGeometry, THREE.BufferGeometry]>([['original', [g, disc]]])
        refit = (kind) => {
          if (!sets.has(kind)) { const made = madeRims(g, [fz, fy, rz, ry], kind); sets.set(kind, [made, blurred(made)]) }
          const [a, b] = sets.get(kind)!; (car.getObjectByName('Rims') as THREE.Mesh).geometry = a; spun!.geometry = b
        }
      }
      if (part === 'Tyre') {
        const s = new THREE.MeshPhysicalNodeMaterial({ color: '#b9bcc0', metalness: 1, roughness: 0.34 })
        s.name = 'Chains'; s.positionNode = m.positionNode; s.normalNode = transformNormalToView(varying(select(front, swing(n1, steer), n1))).normalize()
        const hide = attribute('aOut', 'vec3').mul(u.chain.oneMinus().mul(-0.022)), low = (spin: N, turn: N, travel: N) => { const steer = select(front, dot(which.xy, turn), 0.0), a = roll(P.add(hide).sub(axis), dot(which, spin)).add(axis); return select(front, swing(a.sub(pivot), steer).add(pivot), a).add(vec3(0, dot(which, travel), 0)) }
        s.positionNode = Fn(() => { positionPrevious.assign(low(u.spin, u.turn0, u.travel0)); return low(u.spin, u.turn, u.travel) })()
        // turning fast, the net is only a shimmer over the rubber
        s.maskNode = grain.greaterThanEqual(varying(dot(which, u.whirl)).mul(0.6)); s.envNode = around(0.7); s.mrtNode = polished
        net = new THREE.Mesh(chains(g, u.axles.value.toArray()), s); net.frustumCulled = false; net.receiveShadow = true; net.name = 'Chains'; net.visible = false; car.add(net)
      }
      if (part === 'DiskBrake') m.emissiveNode = vec3(1, 0.16, 0.02).mul(varying(dot(which, u.hot))).mul(mask.g.oneMinus())
    }
    if (doored) m.positionNode = hinged().p
    if (HANDS.includes(part)) {
      const t0 = turning(g, P, normalGeometry), t = doored ? hinged(t0.p, t0.n) : t0
      m.positionNode = t.p
      if (!old.normalMap) m.normalNode = transformNormalToView(varying(t.n)).normalize()
    }
    if (INSIDE.includes(part)) { spots[part].glow = (m.emissiveNode as N) ?? vec3(0); m.emissiveNode = spots[part].glow!.add(c.min(0.2).add(0.009).mul(sun.lamp).add(sun.gleam(rough)).mul(vec3(1, 0.86, 0.68)).mul(mix(0.35, 1, open)).mul(15)) }
    if (part === 'Emissive') { const px = screen(at), on = px.x.greaterThanEqual(0); m.colorNode = select(on, vec3(0.006), m.colorNode); m.metalnessNode = select(on, 0, metal); m.roughnessNode = select(on, 0.25, rough); m.emissiveNode = select(on, shown(px), m.emissiveNode) }
    if (part === 'Steel') { const b = mirror(at, metal); spots[part].screen = b; m.colorNode = select(b.on, vec3(0), m.colorNode); m.metalnessNode = select(b.on, 0, metal); m.emissiveNode = select(b.on, b.rgb, (m.emissiveNode as N) ?? vec3(0)) }
    if (part === 'Cockpit' && old.map) {
      const hard = m.clone(); hard.transparent = false; hard.depthWrite = true; hard.opacityNode = null
      // what the glass mirrors does not fade with how clear it is
      if (glassy) { const { up, a } = glassy as { up: N; a: N }; m.colorNode = mix(m.colorNode as N, vec3(0), up); m.emissiveNode = mix((m.emissiveNode as N) ?? vec3(0), vec3(0), up); m.roughnessNode = mix(m.roughnessNode as N, 0.03, up); m.metalnessNode = mix(m.metalnessNode as N, 0, up); m.envNode = around(mix(mix(0.06, 1, (m.aoNode as N).mul(m.aoNode as N)), float(0.7).div(a), up)) }
      // the panes let the road through; everything else in the cockpit is solid
      const pane = new THREE.Mesh(panes(g, old.map), m)
      pane.renderOrder = 4; pane.frustumCulled = false; pane.name = 'Panes'; car.add(pane)
      const o2 = new THREE.Mesh(g, hard); o2.frustumCulled = false; o2.receiveShadow = true; o2.name = part; car.add(o2)
      continue
    }
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false; mesh.castShadow = KIND.shadow.car.includes(part); mesh.receiveShadow = true
    mesh.name = part
    car.add(mesh)
  }
  // the light bar and the wing
  const [frame, lens] = lightBar(), bar = uv(), slow = smoothstep(0.5, 1.5, u.tail), core = exp(bar.y.mul(bar.y).mul(mix(-7, -1.7, slow))), ends = smoothstep(0.6, 0.44, bar.x.abs()).mul(0.75).add(0.25)
  const black = new THREE.MeshPhysicalNodeMaterial({ color: '#050506', roughness: 0.3 }), red = new THREE.MeshPhysicalNodeMaterial({ color: '#2a0103', roughness: 0.12 })
  // one even line of deep red: thin while driving, filling the whole lens and hotter in the middle when braking
  red.emissiveNode = vec3(1, core.mul(core).mul(slow).mul(0.035).add(0.007), core.mul(slow).mul(0.012).add(0.005)).mul(mix(0.12, 1, core)).mul(mix(0.75, 3.6, slow)).mul(ends)
  const strip = ([[frame, black], [lens, red]] as const).map(([o, m]) => { m.envNode = around(float(0.4)); m.mrtNode = polished; const q = new THREE.Mesh(o.geometry, m); q.frustumCulled = false; car.add(q); return q })
  const wing = makeWing(), gloss = new THREE.MeshPhysicalNodeMaterial({ color: '#15171a', metalness: 0.3, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide })
  gloss.envNode = around(); gloss.mrtNode = polished
  wing.traverse((o) => { const q = o as unknown as THREE.Mesh; if (q.isMesh) { q.material = gloss; q.castShadow = q.receiveShadow = true; q.frustumCulled = false } })
  car.add(wing as unknown as THREE.Object3D)
  /** The cover over the engine, with the wing and the light bar on it. */
  const bay = makeBay(car, [...strip, wing as unknown as THREE.Object3D], { color: u.paint, metal: u.metal })
  return {
    bay, doors, trim: makeTrim(car, spots),
    group: car, light: u, wing: (k: number) => tiltWing(wing, k),
    tyre: fitTyre,
    /** Puts on what was chosen in the workshop. */
    dress(s: Look) {
      const f = FINISH[s.finish]; u.metal.value = f.metal; u.rough.value = f.rough; u.coat.value = f.coat
      u.paint.value.set(BODY[s.paint].color); u.accent.value.set(TRIM[s.accent].color); u.wheel.value.set(METAL[s.wheel].color); u.stripe.value.set(STRIPES[s.stripe].color); u.lined.value = s.stripe === 'none' ? 0 : 1
      if (s.rim !== fitted) { fitted = s.rim; refit(s.rim) }
    },
    /** `chain`: how far the snow chains are out, from 0 to 1. */
    move({ wheels: w }: CarState, chain = 0, dt = 1 / 60) {
      // the rim has to be a blur before its five spokes turn so far in one picture that they seem to run backwards
      pace += (Math.min(0.05, Math.max(0.004, dt)) - pace) * 0.05; const full = Math.min(46, 0.5 / pace)
      u.chain.value = chain; if (net) net.visible = chain > 0
      u.spin0.value.copy(u.spin.value); u.travel0.value.copy(u.travel.value); u.turn0.value.copy(u.turn.value)
      const four = (to: { value: THREE.Vector4 }, f: (i: number) => number) => to.value.set(f(0), f(1), f(2), f(3))
      four(u.spin, (i) => w[i].angle); four(u.travel, (i) => w[i].travel); u.turn.value.set(w[0].steer, w[1].steer)
      four(u.hot, (i) => Math.max(0, (w[i].disc - 420) / 300) ** 1.6 * 2.5)
      four(u.whirl, (i) => THREE.MathUtils.smoothstep(Math.abs(w[i].spin), full * 0.43, full))
      u.grain.value = (shots = (shots + 1) % 16) * 5.588238
      if (spun) spun.visible = Math.max(...u.whirl.value.toArray()) > 0
    },
  }
}
