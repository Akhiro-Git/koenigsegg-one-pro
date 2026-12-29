/** What is under the cover behind the seats. The cover swings back from the tail, and the engine is only fetched, and only drawn,
 *  for somebody who opens it. A closed car is drawn exactly as if none of this were here. */
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { noise, T, type N } from './kit'
import { P as KIND } from './phone'
import { around, polished } from './probe'
const { attribute, uniform, varying, vec2, vec3, float, positionGeometry, normalGeometry, mix, smoothstep, select, step, sin, fract, floor, cameraPosition, modelWorldMatrixInverse, vec4, bumpMap, fwidth } = T

/** Where the cover turns, and how far. */
const HINGE = new THREE.Vector3(0, 0.703, -2.06), WIDE = 1.08
/** Which loose pieces of the bodywork belong to the cover, by the box around each one. `gone`: what the engine takes the place of. */
const COVER: Record<string, (a: THREE.Vector3, b: THREE.Vector3) => boolean> = {
  Body: (a, b) => a.x < -0.9 && b.x > 0.9 && b.z < 0 && b.y > 0.95,
  OutCarbonFiber: (a, b) => a.y > 0.68 && b.z < -0.7,
  Cockpit: (a, b) => a.y > 0.6 && b.z < -0.7, Panes: (a, b) => a.y > 0.6 && b.z < -0.7,
  Steel: (a, b) => a.y > 0.62 && b.z < -1.7, Emissive: (a, b) => a.y > 0.6 && b.z < -1.7,
}
const GONE: typeof COVER = { InCarbonFiber: (a, b) => a.x > -0.2 && b.x < 0.2 && a.z < -0.9, Base: () => false }
/** Bits of the grilles that reach through the walls of the bay, where the cover hid them. */
const POKES = (x: number, y: number, z: number) => Math.abs(x) > 0.7 && y > 0.55 && z < -0.9 && z > -1.95

/** The tops of the wheel arches stand higher than in the model, where the tyres came through them under the cover. */
const arch = (x: number, y: number, z: number) => { const f = THREE.MathUtils.smoothstep; return 0.055 * f(Math.abs(x), 0.69, 0.75) * f(y, 0.5, 0.62) * f(-z, 0.98, 1.24) * (1 - f(-z, 1.72, 1.98)) }

/** The same number for all points at one place. */
export function places(p: THREE.BufferAttribute) {
  const at = new Map<string, number>(), to = new Uint32Array(p.count)
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`, n = at.get(k); if (n === undefined) { at.set(k, i); to[i] = i } else to[i] = n }
  return to
}
/** Splits a shape into the pieces for which `mine` is true and the rest. Both use the same points. */
function split(g: THREE.BufferGeometry, mine: (a: THREE.Vector3, b: THREE.Vector3) => boolean) {
  const p = g.getAttribute('position') as THREE.BufferAttribute, ix = g.index!.array, w = places(p), up = Uint32Array.from({ length: p.count }, (_, i) => i), v = new THREE.Vector3()
  const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < ix.length; i += 3) { const a = top(w[ix[i]]); up[top(w[ix[i + 1]])] = a; up[top(w[ix[i + 2]])] = a }
  const boxes = new Map<number, THREE.Box3>()
  for (let i = 0; i < ix.length; i++) { const t = top(w[ix[i]]); let b = boxes.get(t); if (!b) boxes.set(t, (b = new THREE.Box3())); b.expandByPoint(v.fromBufferAttribute(p, ix[i])) }
  const is = new Map([...boxes].map(([k, b]) => [k, mine(b.min, b.max)])), yes: number[] = [], no: number[] = []
  for (let i = 0; i < ix.length; i += 3) (is.get(top(w[ix[i]])) ? yes : no).push(ix[i], ix[i + 1], ix[i + 2])
  const of = (l: number[]) => { const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setIndex(l); return o }
  return [of(yes), of(no)]
}
/** The inside of the cover: the same shape a little further in, joined to the outside along every edge, so that it looks as thick as it is. */
function lining(g: THREE.BufferGeometry, thick = 0.009) {
  const p = g.getAttribute('position') as THREE.BufferAttribute, q = g.getAttribute('normal') as THREE.BufferAttribute, w = places(p), ix = g.index!.array, id = new Map<number, number>(), pos: number[] = [], nor: number[] = []
  for (const i of ix) { const k = w[i]; let n = id.get(k); if (n === undefined) { id.set(k, (n = id.size)); pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(0, 0, 0) } nor[n * 3] += q.getX(i); nor[n * 3 + 1] += q.getY(i); nor[n * 3 + 2] += q.getZ(i) }
  const n = id.size, index: number[] = [], edges = new Map<string, [number, number, number]>()
  for (let i = 0; i < n; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++) pos[i * 3 + a] -= (nor[i * 3 + a] / l) * thick }
  for (let i = 0; i < ix.length; i += 3) {
    const t = [0, 1, 2].map((k) => id.get(w[ix[i + k]])!); index.push(t[0], t[2], t[1])
    for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`, e = edges.get(key); if (e) e[2]++; else edges.set(key, [a, b, 1]) }
  }
  // the edges that only one triangle has
  for (const [a, b, c] of edges.values()) if (c === 1) {
    const k = pos.length / 3
    for (const i of [a, b]) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; for (const f of [0, 0.93]) pos.push(...[0, 1, 2].map((s) => pos[i * 3 + s] + (nor[i * 3 + s] / l) * thick * f)) }
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(index); o.computeVertexNormals()
  return o
}

const lamp = uniform(0)
/** Flat coordinates for a fine pattern: seen along the way the surface faces most. */
export const flat = (p: N = varying(positionGeometry), face: N = varying(normalGeometry)) => { const n = face.abs(); return select(n.y.greaterThan(n.x.max(n.z)), p.xz, select(n.x.greaterThan(n.z), p.zy, p.xy)) }
/** Woven carbon: every thread goes over two and under two, and shines in its own direction. */
export function weave(uv: N) {
  const q = uv.div(0.0042), c = floor(q), over = step(2, c.x.add(c.y).mod(4)), f = fract(q).sub(0.5), near = smoothstep(0.9, 0.35, fwidth(q.x).max(fwidth(q.y))), round = mix(f.x, f.y, over)
  return { shade: mix(float(1), mix(0.55, 1.5, over).mul(round.mul(round).mul(-1.6).add(1.15)), near), tilt: vec2(mix(f.x, float(0), over), mix(float(0), f.y, over)).mul(near) }
}
/** The strip of light under the open cover, for the evening and the night. */
const glow = (base: N, metal: N, rough: N, n: N) => {
  const p = varying(positionGeometry), eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, look = eye.sub(p).normalize(), to = vec3(p.x.clamp(-0.45, 0.45), 1.45, -1.62).sub(p), l = to.normalize(), h = l.add(look).normalize(), a = rough.mul(rough).max(0.02), d = n.dot(h).max(0).pow2().mul(a.mul(a).sub(1)).add(1)
  return base.mul(metal.oneMinus().mul(0.9).add(0.1)).mul(n.dot(l).max(0).mul(0.75).add(0.12)).add(mix(vec3(0.04), base, metal).mul(a.mul(a).div(d.mul(d).mul(4)).min(9)).mul(n.dot(l).max(0))).mul(lamp).div(to.dot(to).add(0.4))
}

function paintOf(paint: N, sheen: N) {
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, roughness: 0.4 }); m.name = 'Engine'
  const c = varying(attribute('color', 'vec4')), s = varying(attribute('_surf', 'vec4')), kind = s.z.mul(16), is = (k: number) => step(k - 0.5, kind).mul(step(kind, k + 0.5)), uv = flat()
  // the colours of the file are for the eye
  let base: N = c.rgb.mul(c.rgb).mul(c.rgb.mul(0.3).add(0.7)), rough: N = s.y, metal: N = s.x
  const cast = is(1), carbon = is(2), painted = is(3), braid = is(4), brushed = is(5), foil = is(6), hot = is(8)
  const fine = noise(uv.mul(7.3)), grime = noise(uv.mul(1.7)), w = weave(uv.add(uv.yx.mul(vec2(1, -1))).mul(0.7071)), net = sin(uv.x.add(uv.y).mul(1900)).mul(sin(uv.x.sub(uv.y).mul(1900))), close = smoothstep(0.0016, 0.0004, fwidth(uv.x).max(fwidth(uv.y)))
  base = mix(base, paint, painted); metal = mix(metal, sheen.mul(0.6), painted)
  base = base.mul(mix(float(1), w.shade, carbon)).mul(mix(float(1), net.mul(0.45).mul(close).add(0.72), braid))
  // steel that has been hot: straw, bronze, purple, then blue close to the engine
  const heat = s.w.add(fine.x.sub(0.5).mul(0.25)).clamp(0, 1), tint = mix(mix(mix(vec3(0.60, 0.55, 0.48), vec3(0.62, 0.42, 0.20), smoothstep(0.05, 0.35, heat)), vec3(0.36, 0.17, 0.24), smoothstep(0.38, 0.62, heat)), vec3(0.13, 0.17, 0.36), smoothstep(0.62, 0.92, heat))
  base = mix(base, tint.mul(0.85), hot)
  rough = rough.add(fine.y.sub(0.5).mul(mix(float(0.10), noise(uv.mul(vec2(2, 90))).x.sub(0.5).mul(0.5).add(0.2), brushed))).add(grime.x.sub(0.5).mul(0.14))
  const ao = c.a, open = ao.pow(0.5)
  // a little dust where nothing rubs it off
  const dust = smoothstep(0.62, 0.9, grime.z).mul(0.10).mul(varying(normalGeometry).y.max(0)); base = mix(base, vec3(0.16, 0.14, 0.12), dust); rough = mix(rough, float(0.8), dust)
  rough = rough.clamp(0.06, 1)
  if (KIND.bounce) {
    const rise = fine.x.mul(cast).mul(0.0011).add(noise(uv.mul(17)).y.mul(painted).mul(0.0007)).add(noise(uv.mul(3.1)).x.mul(foil).mul(0.0045)).add(net.mul(braid).mul(0.0004).mul(close)).add(w.tilt.x.add(w.tilt.y).mul(carbon).mul(0.0002))
    m.normalNode = bumpMap(rise, float(1))
  }
  m.colorNode = base.mul(mix(0.5, 1, open)); m.roughnessNode = rough; m.metalnessNode = metal
  m.clearcoatNode = carbon.max(painted.mul(0.35)); m.clearcoatRoughnessNode = mix(float(0.3), float(0.04), carbon); m.clearcoat = 1
  m.aoNode = open; m.envNode = around(open.mul(0.96).add(0.04)); m.mrtNode = polished
  m.emissiveNode = glow(base, metal, rough, varying(normalGeometry).normalize()).mul(open)
  return m
}
function carbonInside() {
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: 0.42, side: THREE.DoubleSide, clearcoat: 0.6, clearcoatRoughness: 0.18 }); m.name = 'Lining'
  const w = weave(flat()); m.colorNode = vec3(0.011, 0.0115, 0.0125).mul(w.shade); m.envNode = around(float(0.5)); m.mrtNode = polished; m.aoNode = float(0.6)
  return m
}

/** The walls of the bay were as dark as it is under a closed cover. With the cover open they are plain carbon in the daylight. */
function lit(old: THREE.MeshPhysicalNodeMaterial) {
  const m = old.clone(), p = varying(positionGeometry), on = smoothstep(-0.33, -0.36, p.z).mul(smoothstep(0.02, 0.10, p.y)), deep = smoothstep(0.05, 0.62, p.y).mul(0.75).add(0.25), w = weave(flat())
  m.colorNode = mix(old.colorNode as N, vec3(0.020, 0.021, 0.0225).mul(w.shade), on); m.roughnessNode = mix(old.roughnessNode as N, float(0.38), on); m.metalnessNode = mix(old.metalnessNode as N, float(0), on)
  m.aoNode = mix(old.aoNode as N, deep, on); m.envNode = around(deep.mul(0.7)); m.mrtNode = polished
  return m
}

/** `car`: the group with all parts of the car, `along`: what else sits on the cover. */
export function makeBay(car: THREE.Group, along: THREE.Object3D[], paint: { color: N; metal: N }) {
  const lid = new THREE.Group(), turn = new THREE.Group(), whole: THREE.Mesh[] = [], open: THREE.Object3D[] = [], posts: { base: THREE.Vector3; at: THREE.Vector3; tube: THREE.Mesh; rod: THREE.Mesh }[] = []
  let made: Promise<void> | null = null, wide = 0, ready = false, shown = false, warm: (() => Promise<unknown>) | null = null
  async function make() {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.loadAsync(`${KIND.base}engine.glb`); scene.updateMatrixWorld(true)
    let src!: THREE.Mesh; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh })
    const engine = new THREE.Mesh(src.geometry, paintOf(paint.color, paint.metal)); engine.applyMatrix4(src.matrixWorld)
    // the pattern on the metal is laid out in metres, so the shape has to be as well
    const g = src.geometry.clone(), v = new THREE.Vector3(), p = g.getAttribute('position'), out = new Float32Array(p.count * 3), q = g.getAttribute('normal'), nm = new Float32Array(q.count * 3)
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(src.matrixWorld).toArray(out, i * 3); v.fromBufferAttribute(q, i).normalize().toArray(nm, i * 3) }
    g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nm, 3)); engine.geometry = g; engine.matrix.identity(); engine.position.set(0, 0, 0); engine.quaternion.identity(); engine.scale.set(1, 1, 1)
    engine.name = 'Engine'; engine.castShadow = KIND.bounce; engine.receiveShadow = true; engine.frustumCulled = false; open.push(engine)
    turn.position.copy(HINGE); lid.position.copy(HINGE).negate(); turn.add(lid); turn.name = 'Cover'; open.push(turn)
    for (const o of [...car.children] as THREE.Mesh[]) {
      if (o.name === 'Grills' && o.isMesh) {
        const p = o.geometry.getAttribute('position'), l: number[] = [], ix = o.geometry.index!.array, mid = (i: number, k: number) => (p.getComponent(ix[i], k) + p.getComponent(ix[i + 1], k) + p.getComponent(ix[i + 2], k)) / 3
        for (let i = 0; i < ix.length; i += 3) if (!POKES(mid(i, 0), mid(i, 1), mid(i, 2))) l.push(ix[i], ix[i + 1], ix[i + 2])
        const c = o.clone(); c.geometry = new THREE.BufferGeometry(); for (const k of Object.keys(o.geometry.attributes)) c.geometry.setAttribute(k, o.geometry.attributes[k]); c.geometry.setIndex(l); c.name = 'Grills open'; whole.push(o); open.push(c)
      }
      const rule = COVER[o.name] ?? GONE[o.name]
      if (!rule || !o.isMesh) continue
      const [mine, rest] = split(o.geometry, rule), plain = (o.userData.plain ?? o.material) as THREE.Material, like = (g: THREE.BufferGeometry, m = plain) => { const c = new THREE.Mesh(g, m); c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.renderOrder = o.renderOrder; c.frustumCulled = false; c.name = `${o.name} open`; return c }
      whole.push(o); open.push(like(rest, o.name === 'Base' ? lit(o.material as THREE.MeshPhysicalNodeMaterial) : plain))
      if (o.name === 'Base') { const p = rest.getAttribute('position').clone() as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + arch(p.getX(i), p.getY(i), p.getZ(i))); rest.setAttribute('position', p) }
      if (COVER[o.name]) lid.add(like(mine))
      if (o.name === 'Body') { const inside = new THREE.Mesh(lining(mine), carbonInside()); inside.frustumCulled = false; inside.receiveShadow = true; inside.castShadow = false; inside.name = 'Lining'; lid.add(inside) }
    }
    // two gas struts hold the cover up
    const dark = new THREE.MeshPhysicalNodeMaterial({ color: '#0c0d0e', roughness: 0.35, metalness: 0.4 }), bright = new THREE.MeshPhysicalNodeMaterial({ color: '#d5d7da', roughness: 0.12, metalness: 1 })
    for (const m of [dark, bright]) { m.envNode = around(float(0.9)); m.mrtNode = polished }
    for (const s of [1, -1]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.44, 24).translate(0, 0.22, 0), dark), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 1, 16).translate(0, 0.5, 0), bright)
      tube.castShadow = rod.castShadow = KIND.bounce; tube.frustumCulled = rod.frustumCulled = false; const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.017, 0.05, 20).translate(0, -0.018, 0), bright); foot.position.set(s * 0.752, 0.752, -1.30); foot.castShadow = foot.receiveShadow = true; foot.frustumCulled = false; open.push(foot); posts.push({ base: new THREE.Vector3(s * 0.752, 0.758, -1.30), at: new THREE.Vector3(s * 0.62, 0.79, -1.70), tube, rod }); open.push(tube, rod)
    }
    for (const o of open) o.traverse((q) => { q.renderOrder ||= whole[0].renderOrder })
    // the graphics card gets to know it all beforehand, or the picture would stand still when the cover opens
    if (warm) { car.add(...open); const done = warm(); car.remove(...open); await Promise.race([done, new Promise((go) => setTimeout(go, 4000))]).catch(console.warn) }
    ready = true
  }
  const show = (on: boolean) => {
    if (on === shown || !ready) return
    shown = on
    for (const o of whole) o.visible = !on
    if (on) { car.add(...open); lid.add(...along) } else { car.remove(...open); car.add(...along) }
  }
  return {
    /** Fetches the engine, the first time. */
    prepare: () => (made ??= make().catch((e) => { made = null; throw e })),
    get ready() { return ready },
    /** How to show new things to the graphics card before they are drawn. */
    set warm(f: () => Promise<unknown>) { warm = f },
    /** How far it is open, from 0 to 1. */
    get open() { return shown ? wide : 0 },
    /** `k`: how far the cover is open, from 0 to 1. `night`: how strong the light under it is. */
    set(k: number, night: number) {
      show(k > 0); wide = k
      if (!shown) return
      const e = k * k * (3 - 2 * k)
      turn.rotation.x = -WIDE * e; turn.position.set(0, HINGE.y + 0.05 * Math.min(1, e * 4), HINGE.z - 0.03 * Math.min(1, e * 4)); lamp.value = night * 0.5 * Math.min(1, k * 1.5)
      turn.updateMatrix(); lid.updateMatrix(); const m = turn.matrix.clone().multiply(lid.matrix), up = new THREE.Vector3(0, 1, 0)
      for (const { base, at, tube, rod } of posts) {
        const to = at.clone().applyMatrix4(m), d = to.clone().sub(base), l = d.length(); d.divideScalar(l)
        tube.position.copy(base); rod.position.copy(base); tube.quaternion.setFromUnitVectors(up, d); rod.quaternion.copy(tube.quaternion); tube.scale.y = Math.min(1, l / 0.48); rod.scale.y = l
      }
    },
  }
}
