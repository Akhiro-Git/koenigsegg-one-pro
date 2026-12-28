/** The green car: its paint, glass, lamps and wheels. The shape is the same model as on the site. */
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ACCENTS, PAINTS, WHEELS, type Spec } from '../car/options'
import type { CarState } from '../sim/chassis'
import { lightBar } from '../car/lightBar'
import { makeWing, tiltWing } from '../sim/wing'
import { cabin, HANDS, mirror, panes, screen, seat, shown, turning } from './inside'
import { T, type N } from './kit'
import { P as KIND } from './phone'
import { around, polished } from './probe'
const { attribute, uniform, varying, vec2, vec3, vec4, float, texture, uv, positionGeometry, normalGeometry, mix, smoothstep, step, select, sin, cos, transformNormalToView, dot, exp, normalView, positionViewDirection } = T

const LENGTH = 4.5
const u = {
  paint: uniform(new THREE.Color()), accent: uniform(new THREE.Color()), wheel: uniform(new THREE.Color()), head: uniform(0.3), tail: uniform(0.45),
  spin: uniform(new THREE.Vector4(0, 0, 0, 0)), travel: uniform(new THREE.Vector4(0, 0, 0, 0)), turn: uniform(new THREE.Vector2()), axles: uniform(new THREE.Vector4()), hot: uniform(new THREE.Vector4(0, 0, 0, 0)),
}
const INSIDE = ['Seats', 'InCarbonFiber', 'Cockpit', 'Emissive', 'Steel']

export async function buildCar() {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.loadAsync(KIND.car)
  scene.updateMatrixWorld(true)
  const src: THREE.Mesh[] = []
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) src.push(o as THREE.Mesh) })
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3())
  const floorY = new THREE.Box3().setFromObject(src.find((o) => (o.material as THREE.Material).name === 'Tyre')!).min.y, k = LENGTH / size.z
  const place = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -floorY, -mid.z))
  const car = new THREE.Group()
  // which of the four wheels a point belongs to: front left, front right, rear left, rear right
  const P = positionGeometry, which = select(P.z.greaterThan(0), select(P.x.greaterThan(0), vec4(1, 0, 0, 0), vec4(0, 1, 0, 0)), select(P.x.greaterThan(0), vec4(0, 0, 1, 0), vec4(0, 0, 0, 1)))
  const front = P.z.greaterThan(0), ax = select(front, u.axles.xy, u.axles.zw)
  const roll = (v: N, a: N) => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.z.mul(c).add(v.y.mul(s))) }
  const swing = (v: N, a: N) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) }
  for (const o of src) {
    const g = o.geometry.clone(), old = o.material as THREE.MeshStandardMaterial, part = old.name, mat = place.clone().multiply(o.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(mat), v = new THREE.Vector3()
    for (const key of ['position', 'normal']) { const a = g.getAttribute(key), out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (key === 'position') v.applyMatrix4(mat); else v.applyMatrix3(nm).normalize(); v.toArray(out, i * 3) } g.setAttribute(key, new THREE.BufferAttribute(out, 3)) }
    // the file packs its numbers tightly; the graphics card wants plain ones
    for (const key of Object.keys(g.attributes)) { const a = g.getAttribute(key); if (key === 'position' || key === 'normal') continue; if (!['uv', '_shade'].includes(key)) { g.deleteAttribute(key); continue } const n = a.itemSize, out = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = a.getComponent(i, j); g.setAttribute(key, new THREE.BufferAttribute(out, n)) }
    if (part === 'Tyre') { const p = g.getAttribute('position'), f = new THREE.Box3(), r = new THREE.Box3(); for (let i = 0; i < p.count; i++) (v.fromBufferAttribute(p, i).z > 0 ? f : r).expandByPoint(v); const a = f.getCenter(new THREE.Vector3()), b = r.getCenter(new THREE.Vector3()); u.axles.value.set(a.z, a.y, b.z, b.y) }
    const coated = part === 'Body' || part === 'OutCarbonFiber', wheel = ['Rims', 'Tyre', 'DiskBrake'].includes(part), rolls = part !== 'DiskBrake'
    const m = new THREE.MeshPhysicalNodeMaterial({ metalness: old.metalness, roughness: old.roughness, side: old.side })
    m.name = part
    const map = old.map ? texture(old.map, uv()) : vec4(old.color.r, old.color.g, old.color.b, 1), mask = old.aoMap ? texture(old.aoMap, uv()).rg : vec2(0)
    if (old.map) old.map.anisotropy = KIND.slant
    const at = varying(P), face = varying(normalGeometry), open = varying(g.getAttribute('_shade') ? attribute('_shade', 'float') : float(1)).mul(1.7).clamp(0, 1)
    let c: N = map.rgb.mul(vec3(old.color.r, old.color.g, old.color.b)), rough: N = old.roughnessMap ? texture(old.roughnessMap, uv()).g.mul(old.roughness) : float(old.roughness), metal: N = old.metalnessMap ? texture(old.metalnessMap, uv()).b.mul(old.metalness) : float(old.metalness)
    if (part === 'Body') { c = mix(c, u.paint, mask.r); metal = mix(metal, 0.35, mask.r); rough = mix(rough, 0.36, mask.r) }
    if (part === 'Rims') { c = u.wheel.mul(map.r.mul(4).add(0.7)); metal = float(1); rough = float(0.32) }
    c = mix(c, u.accent, mask.g)
    if (coated) {
      m.clearcoat = 1; m.clearcoatRoughness = 0.03
    }
    let shade: N = open
    if (INSIDE.includes(part)) shade = mix(0.35, 1, open)
    if (part !== 'Body') shade = shade.mul(mix(0.35, 1, smoothstep(0.12, 0.42, at.y)))
    const room = cabin(at); shade = mix(shade, shade.max(room.light), room.in)
    m.aoNode = shade
    m.colorNode = c.mul(mix(0.45, 1, shade)).mul(room.in.mul(1.6).add(1)).add(room.in.mul(0.022)); m.roughnessNode = rough; m.metalnessNode = metal
    m.envNode = around(mix(0.06, 1, shade.mul(shade))); m.mrtNode = polished
    if (old.normalMap) m.normalNode = T.normalMap(texture(old.normalMap, uv()), vec2(old.normalScale.x, old.normalScale.y))
    if (part === 'Emissive') m.emissiveNode = (old.emissiveMap ? texture(old.emissiveMap, uv()).rgb : vec3(1)).mul(vec3(old.emissive.r, old.emissive.g, old.emissive.b)).mul(3).mul(u.head)
    // the rear lamps are the same deep red as the bar, their single lights run together behind the lens
    if (part === 'Emissive' && old.emissiveMap) { const seen = (b: number) => (texture(old.emissiveMap, uv()) as N).bias(b).rgb.dot(vec3(0.6, 0.3, 0.1)), on = seen(0).mul(0.16).add(seen(2).mul(0.5)).add(seen(4).mul(1.1)); m.emissiveNode = select(at.z.greaterThan(0), m.emissiveNode, vec3(1, 0.01, 0.006).mul(on).mul(u.tail.mul(u.tail).mul(1.5).add(0.35))) }
    // the light bar shines on the bodywork around it
    if (['Body', 'OutCarbonFiber', 'Grills'].includes(part)) { const to = vec3(at.x.clamp(-0.57, 0.57), 0.7325, -2.05).sub(at), r = to.length(); m.emissiveNode = vec3(1, 0.008, 0.004).mul(c.r.mul(0.7).add(0.05)).mul(u.tail.mul(u.tail).mul(0.27).add(0.1)).mul(face.normalize().dot(to.div(r)).add(0.28).max(0).div(r.mul(8).add(r.mul(r).mul(130)).add(1))).mul(step(at.z, -1.2)) }
    if (part === 'Cockpit') {
      m.transparent = true; m.depthWrite = false
      const pane = smoothstep(0.85, 0.95, map.a).oneMinus(), edge = dot(normalView, positionViewDirection).abs().oneMinus().pow(4)
      m.opacityNode = mix(map.a, mix(map.a.mul(0.5).add(edge.mul(0.6)).add(0.12), edge.mul(0.25).add(0.05), seat), pane)
      m.side = THREE.DoubleSide
    }
    if (wheel) {
      const spin = dot(which, u.spin), steer = select(front, dot(which.xy, u.turn), 0.0), drop = dot(which, u.travel), pivot = vec3(select(P.x.greaterThan(0), 0.9, -0.9), 0, u.axles.x)
      const axis = vec3(0, ax.y, ax.x), a = rolls ? roll(P.sub(axis), spin.negate()).add(axis) : P, b = select(front, swing(a.sub(pivot), steer).add(pivot), a)
      m.positionNode = b.add(vec3(0, drop, 0))
      const n1 = rolls ? roll(normalGeometry, spin.negate()) : normalGeometry
      m.normalNode = transformNormalToView(varying(select(front, swing(n1, steer), n1))).normalize()
      if (part === 'DiskBrake') m.emissiveNode = vec3(1, 0.16, 0.02).mul(varying(dot(which, u.hot))).mul(mask.g.oneMinus())
    }
    if (HANDS.includes(part)) {
      const t = turning(g, P, normalGeometry)
      m.positionNode = t.p
      if (!old.normalMap) m.normalNode = transformNormalToView(varying(t.n)).normalize()
    }
    if (part === 'Emissive') { const px = screen(at), on = px.x.greaterThanEqual(0); m.colorNode = select(on, vec3(0.006), m.colorNode); m.metalnessNode = select(on, 0, metal); m.roughnessNode = select(on, 0.25, rough); m.emissiveNode = select(on, shown(px), m.emissiveNode) }
    if (part === 'Steel') { const b = mirror(at, metal); m.colorNode = select(b.on, vec3(0), m.colorNode); m.metalnessNode = select(b.on, 0, metal); m.emissiveNode = select(b.on, b.rgb, vec3(0)) }
    if (part === 'Cockpit' && old.map) {
      // the panes let the road through; everything else in the cockpit is solid
      const pane = new THREE.Mesh(panes(g, old.map), m)
      pane.renderOrder = 4; pane.frustumCulled = false; pane.name = 'Panes'; car.add(pane)
      const hard = m.clone(); hard.transparent = false; hard.depthWrite = true; hard.opacityNode = null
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
  for (const [o, m] of [[frame, black], [lens, red]] as const) { m.envNode = around(float(0.4)); m.mrtNode = polished; const q = new THREE.Mesh(o.geometry, m); q.frustumCulled = false; car.add(q) }
  const wing = makeWing(), gloss = new THREE.MeshPhysicalNodeMaterial({ color: '#15171a', metalness: 0.3, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide })
  gloss.envNode = around(); gloss.mrtNode = polished
  wing.traverse((o) => { const q = o as unknown as THREE.Mesh; if (q.isMesh) { q.material = gloss; q.castShadow = q.receiveShadow = true; q.frustumCulled = false } })
  car.add(wing as unknown as THREE.Object3D)
  return {
    group: car, light: u, wing: (k: number) => tiltWing(wing, k),
    dress(s: Spec) { u.paint.value.set(PAINTS[s.paint].color); u.accent.value.set(ACCENTS[s.accent].color); u.wheel.value.set(WHEELS[s.wheel].color) },
    move({ wheels: w }: CarState) { u.spin.value.set(w[0].angle, w[1].angle, w[2].angle, w[3].angle); u.travel.value.set(w[0].travel, w[1].travel, w[2].travel, w[3].travel); u.turn.value.set(w[0].steer, w[1].steer); const h = (i: number) => Math.max(0, (w[i].disc - 420) / 300) ** 1.6 * 2.5; u.hot.value.set(h(0), h(1), h(2), h(3)) },
  }
}
