/** The fine detail of the cabin and of the inner sides of the doors: panels, seams, belts, seals, hinges, and what they are made of. It is
 *  only fetched, and only drawn, for somebody who opens a door or sits down inside. A closed car is drawn exactly as if none of this were here. */
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { flat, places, weave } from './bay'
import { daylight, hinged, lift } from './doors'
import { cabin } from './inside'
import { light, noise, T, type N } from './kit'
import { P as KIND } from './phone'
import { around, polished } from './probe'
const { attribute, varying, vec2, vec3, float, positionGeometry, normalGeometry, normalView, positionView, positionViewDirection, mix, smoothstep, step, sin, fwidth, max } = T

/** The surfaces, with the numbers that the files use for them. */
const SUEDE = 9, LEATHER = 10, CARPET = 11, WEBBING = 12, HOLES = 13, CARBON = 2, BRUSHED = 5, CAST = 1
type Box = (a: THREE.Vector3, b: THREE.Vector3) => boolean
const wide = (b: THREE.Vector3, a: THREE.Vector3) => b.x - a.x
/** What the pieces of the model are covered with, by the box around each one. */
const COVERS: Record<string, [number, Box][]> = {
  Seats: [
    [SUEDE, (a, b) => wide(b, a) > 0.2 && wide(b, a) < 0.32 && b.y < 0.65 && b.y > 0.55 && a.y < 0.3],
    [SUEDE, (a, b) => wide(b, a) > 0.3 && wide(b, a) < 0.42 && b.y < 0.4],
    [LEATHER, (a, b) => b.y > 0.85 && a.y < 0.35], [LEATHER, (a, b) => b.y < 0.4 && wide(b, a) < 0.2], [LEATHER, (a, b) => a.y > 0.4 && b.y < 0.5 && a.x < 0],
  ],
  Cockpit: [
    [SUEDE, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.09 && wide(b, a) > 0.48 && wide(b, a) < 0.6 && a.y > 0.44 && a.y < 0.53 && b.y > 0.65 && b.y < 0.75 && b.z > 1],
    [LEATHER, (a, b) => wide(b, a) > 0.28 && wide(b, a) < 0.36 && a.y > 0.45 && a.y < 0.53 && b.y > 0.8 && b.y < 0.87 && a.z > 0.4 && b.z < 0.7],
    [CARPET, (a, b) => wide(b, a) > 1.1 && b.y < 0.16],
    [SUEDE, (a, b) => wide(b, a) > 1.8 && a.y < 0.15 && b.y > 0.95], [SUEDE, (a, b) => wide(b, a) > 1.3 && a.y > 0.45 && b.y > 0.98 && b.z > 1.4],
    [SUEDE, (a, b) => wide(b, a) > 1 && a.y > 0.88], [SUEDE, (a, b) => wide(b, a) < 0.08 && a.y > 0.93 && b.z - a.z > 0.5],
    [LEATHER, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.53 && wide(b, a) < 0.26 && a.y > 0.55 && b.y < 1 && b.z - a.z > 0.8 && b.y - a.y > 0.3],
    [LEATHER, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.6 && a.y > 0.48 && a.y < 0.56 && b.y > 0.78 && b.y < 0.86 && a.z > 0.25],
  ],
}

/** Raises a surface by `h` metres, for the light only. */
const bumped = (n: N, h: N) => {
  const x = positionView.dFdx(), y = positionView.dFdy(), r1 = y.cross(n), r2 = n.cross(x), det = x.dot(r1), g = r1.mul(h.dFdx()).add(r2.mul(h.dFdy())).mul(det.sign())
  return n.mul(det.abs().max(1e-12)).sub(g).normalize()
}
/** The look of cloth, leather and metal from close by: how much lighter or darker each point is, how rough, and how high. */
function touch(is: (k: number) => N, uv: N) {
  const px = max(fwidth(uv.x), fwidth(uv.y)), near = (size: number) => smoothstep(size * 0.55, size * 0.2, px)
  const soft = noise(uv.mul(2.3)), mid = noise(uv.mul(9)), fine = noise(uv.mul(23)), brush = noise(uv.mul(vec2(1.3, 60))).w, hair = noise(uv.mul(57))
  const suede = is(SUEDE), leather = is(LEATHER), carpet = is(CARPET), web = is(WEBBING), holes = is(HOLES), carbon = is(CARBON), brushed = is(BRUSHED), cast = is(CAST), w = weave(uv.add(uv.yx.mul(vec2(1, -1))).mul(0.7071))
  // short fibres that lie this way and that, where a hand has stroked them
  const nap = hair.w.mul(0.5).add(fine.z.mul(0.25)).add(0.62).mul(smoothstep(0.35, 0.65, soft.y).mul(0.13).add(0.93))
  // small round pebbles with creases between them
  const pebble = mid.w.sub(0.5).abs().mul(2).min(1), grain = pebble.oneMinus().mul(0.6).add(mid.z.mul(0.4))
  const tuft = fine.z.mul(0.7).add(mid.w.mul(0.6)), rib = sin(uv.x.add(uv.y).mul(2600)).mul(near(0.0024)).mul(0.5).add(0.5), cross = sin(uv.x.sub(uv.y).mul(900)).mul(near(0.007)).mul(0.5).add(0.5)
  const q = uv.div(vec2(0.0036, 0.00312)), row = q.y.floor(), cell = vec2(q.x.add(row.mod(2).mul(0.5)).fract().sub(0.5), q.y.fract().sub(0.5).mul(0.87)), hole = mix(float(0.42), smoothstep(0.30, 0.25, cell.length()), near(0.0036))
  const shade = mix(float(1), nap, suede).mul(mix(float(1), grain.mul(0.35).add(0.78), leather)).mul(mix(float(1), tuft.mul(1.35).add(0.12), carpet)).mul(mix(float(1), rib.mul(0.45).add(cross.mul(0.15)).add(0.6), web)).mul(mix(float(1), hole.mul(0.94).oneMinus(), holes)).mul(mix(float(1), w.shade, carbon))
  const rough = suede.mul(fine.y.sub(0.5).mul(0.1)).add(leather.mul(pebble.mul(0.16).add(soft.x.sub(0.5).mul(0.22)))).add(brushed.mul(brush.sub(0.5).mul(0.3))).add(cast.mul(mid.x.sub(0.5).mul(0.2)))
  const rise = hair.w.mul(suede).mul(0.00005).add(grain.mul(leather).mul(0.00030)).add(tuft.mul(carpet).mul(0.0019)).add(rib.mul(web).mul(0.00022)).add(hole.mul(holes).mul(-0.0006)).add(w.tilt.x.add(w.tilt.y).mul(carbon).mul(0.0002)).add(brush.mul(brushed).mul(0.000008)).add(fine.x.mul(cast).mul(0.0003))
  // cloth catches the light along its edges
  const fuzz = normalView.dot(positionViewDirection).abs().oneMinus().pow(3).mul(suede.mul(2.4).add(carpet.mul(1.4)).add(web.mul(0.6)))
  return { shade: shade.mul(fuzz.add(1)), rough, rise, hole: hole.mul(holes) }
}
/** Daylight that has been thrown to and fro inside the cabin until it reaches the corners. */
const fill = (at: N, open: N, door: N): N => mix(light.sky, vec3(light.sky.dot(vec3(0.3, 0.55, 0.15))), 0.6).mul(lift(at, door).sub(0.9)).mul(open).mul(0.16)
const lampColor = vec3(1, 0.86, 0.68)

function fabric() {
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, roughness: 0.4 }); m.name = 'Trim'
  const c = varying(attribute('color', 'vec4')), s = varying(attribute('_surf', 'vec4')), kind = s.z.mul(16), is = (k: number) => step(k - 0.5, kind).mul(step(kind, k + 0.5)), at = varying(positionGeometry), face = varying(normalGeometry), t = touch(is, flat(at, face))
  const mine = varying(attribute('aDoor', 'float').greaterThan(0.5).select(1, 0)), sun = daylight(at, face, mine, true), room = cabin(at), open = c.a.pow(0.6).max(0.35)
  const base = c.rgb.mul(c.rgb).mul(c.rgb.mul(0.3).add(0.7)).mul(t.shade), metal = s.x.mul(t.hole.oneMinus()), rough = s.y.add(t.rough).clamp(0.08, 1), cloth = metal.oneMinus()
  m.positionNode = hinged().p
  m.colorNode = base.mul(mix(0.45, 1, open)).mul(cloth.mul(room.in.mul(1.5).add(sun.in.mul(lift(at, mine)))).add(1)); m.roughnessNode = rough; m.metalnessNode = metal
  m.clearcoat = 1; m.clearcoatNode = is(CARBON); m.clearcoatRoughness = 0.05
  if (KIND.bounce) m.normalNode = bumped(normalView, t.rise)
  m.aoNode = open; m.envNode = around(open.mul(0.9).add(0.06)); m.mrtNode = polished
  m.emissiveNode = base.min(0.45).mul(cloth.mul(0.75).add(0.25)).add(0.005).mul(sun.lamp).add(sun.gleam(rough).mul(metal.mul(5).add(1))).mul(lampColor).mul(open.mul(0.8).add(0.2)).mul(4.6).add(base.min(0.45).mul(cloth).mul(fill(at, sun.in, mine)).mul(open))
  return m
}
/** The large plain surfaces of the model, covered with what they are really made of. */
function rich(old: THREE.MeshPhysicalNodeMaterial, seats: boolean, { at, face }: { at: N; face: N }) {
  const m = old.clone(), k1 = varying(attribute('aTrim', 'float')), k0 = k1.abs()
  // the sill is carbon where people step over it
  const sill = seats ? float(0) : step(SUEDE - 0.5, k0).mul(step(k0, SUEDE + 0.5)).mul(smoothstep(0.62, 0.64, at.x.abs())).mul(smoothstep(0.75, 0.85, face.normalize().y)).mul(step(at.y, 0.3)).mul(step(-0.1, at.z))
  const is = (k: number) => k === CARBON ? sill : step(k - 0.5, k0).mul(step(k0, k + 0.5)).mul(sill.oneMinus()), on = step(0.5, k0), t = touch(is, flat(at, face))
  const door = seats ? false : step(k1, -0.5), sun = daylight(at, face, door, true), room = cabin(at), ao = (old.aoNode as N).max(sun.in.mul(at.y.mul(0.4).add(0.52)))
  const tone = vec3(0.034, 0.0345, 0.037).mul(is(SUEDE)).add(vec3(0.026, 0.0265, 0.028).mul(is(LEATHER))).add(vec3(0.030, 0.030, 0.032).mul(is(CARPET))).add(vec3(0.017, 0.0175, 0.019).mul(sill)).mul(t.shade)
  const rough = is(SUEDE).mul(0.92).add(is(LEATHER).mul(0.46)).add(is(CARPET).mul(0.97)).add(sill.mul(0.30)).add(t.rough).clamp(0.1, 1)
  m.colorNode = mix(old.colorNode as N, tone.mul(mix(0.5, 1, ao)).mul(room.in.mul(1.5).add(sun.in.mul(lift(at, seats ? float(0) : step(k1, -0.5)))).add(1)), on); m.roughnessNode = mix(old.roughnessNode as N, rough, on); m.metalnessNode = mix(old.metalnessNode as N, float(0), on)
  if (!seats) { m.clearcoat = 1; m.clearcoatRoughness = 0.06; m.clearcoatNode = sill }
  if (KIND.bounce) m.normalNode = bumped((old.normalNode as N) ?? normalView, t.rise.mul(on))
  m.emissiveNode = mix((old.emissiveNode as N) ?? vec3(0), tone.mul(sun.lamp).add(sun.gleam(rough).mul(0.6)).mul(lampColor).mul(mix(0.35, 1, old.aoNode as N)).mul(5.6).add(tone.mul(ao).mul(fill(at, sun.in, door || float(0)))), on)
  m.aoNode = mix(old.aoNode as N, ao, on); m.envNode = around(mix(0.06, 1, (m.aoNode as N).mul(m.aoNode))); m.mrtNode = polished
  return m
}
/** Notes on every point what its piece is covered with, below nought on a door. */
function cover(g: THREE.BufferGeometry, rules: [number, Box][]) {
  const p = g.getAttribute('position') as THREE.BufferAttribute, w = places(p), ix = g.index!.array, up = Uint32Array.from({ length: p.count }, (_, i) => i), v = new THREE.Vector3(), boxes = new Map<number, THREE.Box3>(), f = new Float32Array(p.count)
  const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < ix.length; i += 3) { const a = top(w[ix[i]]); up[top(w[ix[i + 1]])] = a; up[top(w[ix[i + 2]])] = a }
  for (const i of ix) { const t = top(w[i]); let b = boxes.get(t); if (!b) boxes.set(t, (b = new THREE.Box3())); b.expandByPoint(v.fromBufferAttribute(p, i)) }
  const kind = new Map([...boxes].map(([k, b]) => [k, rules.find(([, is]) => is(b.min, b.max))?.[0] ?? 0]))
  const d = g.getAttribute('aDoor'); for (const i of ix) f[i] = kind.get(top(w[i]))! * (d && d.getX(i) > 0.5 ? -1 : 1)
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setAttribute('aTrim', new THREE.BufferAttribute(f, 1)); o.setIndex(g.index)
  return o
}

/** The file has the left side. The right side is the same, mirrored. */
function both(src: THREE.Mesh) {
  const a = src.geometry, n = a.getAttribute('position').count, old = a.index!, pos = a.getAttribute('position'), nor = a.getAttribute('normal'), col = a.getAttribute('color'), surf = a.getAttribute('_surf'), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(src.matrixWorld)
  const P = new Float32Array(n * 6), Q = new Float32Array(n * 6), C = new Uint8Array(n * 8), S = new Uint8Array(n * 8), D = new Float32Array(n * 2), index: number[] = [], b8 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255), part = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const g = (part[i] = Math.round(surf.getW(i) * 16)); D[i] = g < 4 ? g : 0; D[n + i] = g && g < 4 ? g + 1 : 0
    v.fromBufferAttribute(pos, i).applyMatrix4(src.matrixWorld); for (const [k, s] of [[i, 1], [n + i, -1]]) { P[k * 3] = v.x * s; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z }
    v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); for (const [k, s] of [[i, 1], [n + i, -1]]) { Q[k * 3] = v.x * s; Q[k * 3 + 1] = v.y; Q[k * 3 + 2] = v.z }
    for (const k of [i, n + i]) for (let j = 0; j < 4; j++) { C[k * 4 + j] = b8(col.getComponent(i, j)); S[k * 4 + j] = j < 3 ? b8(surf.getComponent(i, j)) : 0 }
  }
  // what is written stands only on its own side, or it would be the wrong way round
  const seal: number[] = []
  for (let i = 0; i < old.count; i += 3) { const x = old.getX(i), y = old.getX(i + 1), z = old.getX(i + 2), g = part[x], to = g === 7 ? seal : index; to.push(x, y, z); if (g < 5 || g === 7) to.push(n + x, n + z, n + y) }
  // the seals round the openings come last: behind a shut door they are pressed flat, and not drawn
  const shut = index.length; for (const i of seal) index.push(i)
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); o.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); o.setAttribute('_surf', new THREE.BufferAttribute(S, 4, true)); o.setAttribute('aDoor', new THREE.BufferAttribute(D, 1)); o.setIndex(index)
  return { all: o, shut }
}

export function makeTrim(car: THREE.Group, spots: Record<string, { at: N; face: N }>) {
  let made: Promise<void> | null = null, shown = false, ready = false, warm: (() => Promise<unknown>) | null = null, shut = 0, all!: THREE.Mesh
  const swaps: { o: THREE.Mesh; g: [THREE.BufferGeometry, THREE.BufferGeometry]; m: [THREE.Material, THREE.Material] }[] = []
  async function make() {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.loadAsync(`${KIND.base}cabin.glb`); scene.updateMatrixWorld(true)
    let src!: THREE.Mesh; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh })
    const g = both(src); shut = g.shut; all = new THREE.Mesh(g.all, fabric()); all.name = 'Trim'; all.frustumCulled = false; all.receiveShadow = true
    for (const n of Object.keys(COVERS)) { const o = car.getObjectByName(n) as THREE.Mesh, m = o.material as THREE.MeshPhysicalNodeMaterial; swaps.push({ o, g: [o.geometry, cover(o.geometry, COVERS[n])], m: [m, rich(m, n === 'Seats', spots[n])] }); o.userData.plain = m }
    // the graphics card gets to know the new surfaces beforehand, or the picture would stand still when they first appear.
    if (warm) { const like = [all, ...swaps.map(({ o, g, m }) => { const c = new THREE.Mesh(g[1], m[1]); c.frustumCulled = false; c.receiveShadow = o.receiveShadow; return c })]; car.add(...like); const done = warm(); car.remove(...like); await done.catch(console.warn) }
    ready = true
  }
  return {
    /** Fetches the detail, the first time. Nobody waits longer than three seconds for it: it then appears once it is there. */
    prepare: () => Promise.race([(made ??= make().catch((e) => { made = null; throw e })), new Promise<void>((go) => setTimeout(go, 3000))]),
    get ready() { return ready },
    /** How to show new things to the graphics card before they are drawn. */
    set warm(f: () => Promise<unknown>) { warm = f },
    /** `ajar`: how far a door is open. `seated`: whether somebody looks from the driver's seat. */
    set(ajar: number, seated: boolean) {
      const on = ready && (ajar > 0 || seated)
      if (ready) { all.castShadow = KIND.bounce && ajar > 0; all.geometry.setDrawRange(0, ajar > 0 ? Infinity : shut) }
      if (on === shown) return
      shown = on
      for (const { o, g, m } of swaps) { o.geometry = g[+on]; o.material = m[+on] }
      if (on) car.add(all); else car.remove(all)
    },
  }
}
