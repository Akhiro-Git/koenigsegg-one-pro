/** The fine detail of the cabin and of the inner sides of the doors: panels, seams, belts, seals, hinges, and what they are made of. It is
 *  only fetched, and only drawn, for somebody who opens a door or sits down inside. A closed car is drawn exactly as if none of this were here.
 *  How much light reaches each point was worked out beforehand, ray by ray (tools/cabin/bake.py). */
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { flat, places, weave } from './bay'
import { beside, hinged } from './doors'
import { cabin } from './inside'
import { light, noise, T, type N } from './kit'
import { LIGHT } from './level'
import { P as KIND } from './phone'
import { around } from './probe'
const { attribute, varying, vec2, vec3, float, positionGeometry, normalView, positionView, positionViewDirection, mix, smoothstep, step, sin, fwidth, max, texture, texture3D, select } = T

/** What the trim needs to know of a part of the car: places, directions, its bare colour, and what glows on it. */
export type Spot = { at: N; face: N; color?: N; rough?: N; mine?: N | false; glow?: N; screen?: { on: N } }
/** The surfaces, with the numbers that the files use for them. A strip with stitches is 15 on leather and 16 on Alcantara. */
const SUEDE = 9, LEATHER = 10, CARPET = 11, WEBBING = 12, HOLES = 13, CARBON = 2, BRUSHED = 5, CAST = 1, SEWN = 15, SEWN2 = 16, GLOW = 18, GONE = 99
type Box = (a: THREE.Vector3, b: THREE.Vector3) => boolean
const wide = (b: THREE.Vector3, a: THREE.Vector3) => b.x - a.x
/** What the pieces of the model are covered with, by the box around each one. */
const COVERS: Record<string, [number, Box][]> = {
  // the seats are built anew; only the pad between them stays
  Seats: [[GONE, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.09], [LEATHER, () => true]],
  Cockpit: [
    [SUEDE, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.09 && wide(b, a) > 0.48 && wide(b, a) < 0.6 && a.y > 0.44 && a.y < 0.53 && b.y > 0.65 && b.y < 0.75 && b.z > 1],
    [LEATHER, (a, b) => wide(b, a) > 0.28 && wide(b, a) < 0.36 && a.y > 0.45 && a.y < 0.53 && b.y > 0.8 && b.y < 0.87 && a.z > 0.4 && b.z < 0.7],
    [GONE, (a, b) => wide(b, a) > 1.1 && b.y < 0.16],
    [GONE, (a, b) => wide(b, a) > 1.8 && a.y < 0.15 && b.y > 0.95], [SUEDE, (a, b) => wide(b, a) > 1.3 && a.y > 0.45 && b.y > 0.98 && b.z > 1.4],
    [GONE, (a, b) => wide(b, a) > 1 && a.y > 0.88 && b.z - a.z > 1], [GONE, (a, b) => wide(b, a) < 0.08 && a.y > 0.93 && b.z - a.z > 0.5],
    [LEATHER, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.53 && wide(b, a) < 0.26 && a.y > 0.55 && b.y < 1 && b.z - a.z > 0.8 && b.y - a.y > 0.3],
    [LEATHER, (a, b) => Math.min(Math.abs(a.x), Math.abs(b.x)) > 0.6 && a.y > 0.48 && a.y < 0.56 && b.y > 0.78 && b.y < 0.86 && a.z > 0.25],
  ],
}

/** Scans of real leather, suede and carpet, and webbing and creases: how steep they are along and across, and how light. In sheets: leather, suede, carpet, webbing, creases. */
const FINE = LIGHT ? 512 : 1024, SIZE = [0.20, 0.17, 0.15, 0.019, 0.36], STEEP = LIGHT ? [0.1845, 0.1225, 0.4672, 0.9609, 0.1397] : [0.3014, 0.1347, 0.5305, 1.3255, 0.1849]
const cloths = new THREE.DataArrayTexture(new Uint8Array(FINE * FINE * 4 * 5).fill(128), FINE, FINE, 5)
cloths.format = THREE.RGBAFormat; cloths.wrapS = cloths.wrapT = THREE.RepeatWrapping; cloths.minFilter = THREE.LinearMipmapLinearFilter; cloths.magFilter = THREE.LinearFilter; cloths.generateMipmaps = true; cloths.anisotropy = KIND.slant
async function fetchCloth() {
  const bmp = await createImageBitmap(await (await fetch(`${KIND.base}cloth.webp`)).blob()), H = FINE / 2, out = cloths.image.data as Uint8Array, c = document.createElement('canvas'); c.width = FINE * 3; c.height = FINE
  const g = c.getContext('2d', { willReadFrequently: true })!, at = [[0, 0, FINE], [0, FINE, FINE], [0, 2 * FINE, H], [3 * H, 2 * FINE, H], [0, 2 * FINE + H, H]]
  for (const [i, [x, y, z]] of at.entries()) {
    for (let k = 0; k < 3; k++) g.drawImage(bmp, x + k * z, y, z, z, k * FINE, 0, FINE, FINE)
    const px = g.getImageData(0, 0, FINE * 3, FINE).data; let o = i * FINE * FINE * 4
    for (let r = 0; r < FINE; r++) for (let q = 0; q < FINE; q++, o += 4) { const p = (r * FINE * 3 + q) * 4; out[o] = px[p]; out[o + 1] = 255 - px[p + FINE * 4]; out[o + 2] = px[p + FINE * 8]; out[o + 3] = 255 }
    await new Promise((go) => setTimeout(go))
  }
  bmp.close(); cloths.needsUpdate = true
}
/** The light in between, for all that is not trim: how much daylight comes by with the doors open, the same with them shut, and the lamps; from which side, and how much. */
const [AX, AY, AZ] = [25, 26, 41], air = new THREE.Data3DTexture(new Uint8Array(AX * AY * AZ * 3 * 4), AX, AY, AZ * 3)
air.format = THREE.RGBAFormat; air.minFilter = air.magFilter = THREE.LinearFilter; air.unpackAlignment = 1
async function fetchAir() {
  const b = new Uint8Array(await new Response((await fetch(`${KIND.base}air.bin`)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  if (b.length !== air.image.data!.length) throw new Error('The light of the cabin does not fit'); (air.image.data as Uint8Array).set(b); air.needsUpdate = true
}
function inAir(at: N, face: N, sheet: number): N {
  const side = at.x.sign(), n = vec3(face.x.mul(side), face.y, face.z).normalize(), p = vec3(at.x.abs(), at.y, at.z).add(n.mul(0.022)), u = p.sub(vec3(0.02, 0.06, -0.62)).div(vec3(0.96, 0.98, 1.62)).clamp(0, 1)
  const t = texture3D(air, vec3(u.x.mul(AX - 1).add(0.5).div(AX), u.y.mul(AY - 1).add(0.5).div(AY), u.z.mul(AZ - 1).add(0.5 + sheet * AZ).div(AZ * 3))).level(0) as N
  return t.x.mul(t.x).mul(t.yzw.sub(0.5).mul(2).dot(n).add(1).max(0)).mul([1, 0.5, 2][sheet])
}
/** Eyes, and cameras, open up in the half dark. */
const seen = (l: N): N => mix(l.add(0.010).sqrt().mul(2.8).div(l.mul(1.1).add(1)), l.mul(0.8), light.night)
/** Small lamps leave bright pools, and dark corners. */
const pool = (l: N): N => l.max(0.00001).pow(1.3).mul(0.85)
/** What the lamp in the roof gives the inner side of an open door. Outside it hangs in the dark, so it gets nearly as much as when it was shut. */
const across = (at: N, n: N): N => { const to = vec3(0, 1.0, -0.12).sub(at) as N, far = to.length(); return n.normalize().dot(to.div(far)).mul(0.85).add(0.15).max(0.02).div(far.mul(far).mul(5).add(0.5)).mul(GIVES) }
const GIVES = 1.8, given = (p: THREE.Vector3, n: THREE.Vector3) => { const x = -p.x, y = 1 - p.y, z = -0.12 - p.z, f = Math.hypot(x, y, z); return (Math.max(0.02, ((n.x * x + n.y * y + n.z * z) / f) * 0.85 + 0.15) / (f * f * 5 + 0.5)) * GIVES }
const lampColor = vec3(1, 0.88, 0.75)

/** Tilts a surface: `d` is how steep it is along and across its picture `uv`. */
const tilted = (uv: N, d: N): N => {
  const n = normalView, x = positionView.dFdx(), y = positionView.dFdy(), a = uv.dFdx(), b = uv.dFdy(), p = y.cross(n), q = n.cross(x), t = p.mul(a.x).add(q.mul(b.x)), s = p.mul(a.y).add(q.mul(b.y)), k = max(t.dot(t), s.dot(s)).max(1e-20).inverseSqrt()
  return n.sub(t.mul(k).mul(d.x)).sub(s.mul(k).mul(d.y)).normalize()
}
/** The look of cloth, leather and metal from close by: how much lighter or darker each point is, how rough, and how steep. `worn`: how creased. */
function touch(is: (k: number) => N, uv: N, worn: N) {
  const px = max(fwidth(uv.x), fwidth(uv.y)), near = (size: number) => smoothstep(size * 0.55, size * 0.2, px)
  const soft = noise(uv.mul(2.3)), fine = noise(uv.mul(23)), brush = noise(uv.mul(vec2(310, 2.3))), s1 = is(SEWN), s2 = is(SEWN2), sewn = s1.add(s2)
  const suede = is(SUEDE).add(s2), leather = is(LEATHER).add(s1), carpet = is(CARPET), web = is(WEBBING), holes = is(HOLES), carbon = is(CARBON), brushed = is(BRUSHED), cast = is(CAST), w = weave(uv.add(uv.yx.mul(vec2(1, -1))).mul(0.7071)), cloth = suede.add(leather).add(carpet).add(web)
  const pick = (v: number[]): N => leather.mul(v[0]).add(suede.mul(v[1])).add(carpet.mul(v[2])).add(web.mul(v[3])), sheet = pick([0, 1, 2, 3]).add(0.5).floor()
  const t = (texture(cloths, uv.div(pick(SIZE).add(cloth.oneMinus()))) as N).depth(sheet), fold = (texture(cloths, uv.yx.div(SIZE[4])) as N).depth(4), creased = leather.add(suede.mul(0.35)).mul(worn).mul(0.62)
  let slope = t.xy.sub(0.502).mul(2).mul(pick([STEEP[0] * 0.65, STEEP[1] * 1.5, STEEP[2] * 1.2, STEEP[3] * 0.85])).add(fold.yx.sub(0.502).mul(2 * STEEP[4]).mul(creased))
  // the thread: short stitches in small holes, a little slanted, twisted, half sunk into the seam
  const P = 0.0042, along = uv.x.div(P), a = along.fract().sub(0.5).mul(P), b = uv.y.add(a.mul(0.16)), L = 0.00105, R = 0.00046, q = vec2(a.sub(a.clamp(-L, L)), b), r = q.length(), clear = near(0.0026), edge = px.max(0.00004), on = smoothstep(edge.add(R), float(R).sub(edge), r)
  const thread = mix(smoothstep(0.0011, 0.0002, uv.y.abs()).mul(0.42), on, clear).mul(sewn), pit = smoothstep(0.0010, 0.0002, vec2(a.abs().sub(L + 0.0005), b).length()).mul(clear), dip = smoothstep(0.0019, 0.0004, uv.y.abs()), twist = sin(a.add(b.mul(1.4)).mul(2 * Math.PI / 0.00062)).mul(near(0.00062))
  slope = mix(slope.sub(vec2(0, uv.y.mul(dip).mul(260)).mul(sewn)), q.div(R).clamp(-0.85, 0.85).mul(-0.9).add(vec2(twist.mul(0.16), 0)), thread.mul(clear))
  // a grille of small round holes
  const h = uv.div(vec2(0.0032, 0.00277)), row = h.y.floor(), cell = vec2(h.x.add(row.mod(2).mul(0.5)).fract().sub(0.5), h.y.fract().sub(0.5).mul(0.87)), hole = mix(float(0.40), smoothstep(0.31, 0.25, cell.length()), near(0.0032)).mul(holes)
  slope = slope.add(vec2(brush.x.sub(0.5).mul(0.10), 0).mul(brushed)).add(fine.xy.sub(0.5).mul(0.16).mul(cast)).add(w.tilt.mul(carbon).mul(0.10))
  const nap = soft.y.smoothstep(0.38, 0.62).mul(0.22).add(0.86).mul(t.z.mul(0.45).add(0.70)), hide = t.z.mul(0.55).add(0.62).mul(soft.x.mul(0.3).add(0.85))
  let shade = mix(float(1), nap, suede).mul(mix(float(1), hide, leather)).mul(mix(float(1), t.z.mul(1.5).add(0.22), carpet)).mul(mix(float(1), t.z.mul(1.5).add(0.30).mul(smoothstep(0.0012, 0.0006, uv.y.abs().sub(0.0168).abs()).mul(0.75).add(1)), web)).mul(hole.mul(0.96).oneMinus()).mul(mix(float(1), w.shade, carbon)).mul(mix(float(1), brush.y.mul(0.24).add(0.88), brushed))
  shade = shade.mul(mix(float(1), fold.z.mul(0.24).add(0.84), creased)).mul(mix(float(1), dip.mul(0.35).oneMinus().mul(pit.mul(0.75).oneMinus()), sewn))
  const rough = suede.mul(fine.y.sub(0.5).mul(0.08)).add(leather.mul(t.z.oneMinus().mul(0.24).add(soft.w.sub(0.5).mul(0.30)).sub(0.05))).add(brushed.mul(brush.z.sub(0.5).mul(0.22).add(soft.z.sub(0.5).mul(0.26)))).add(cast.mul(fine.x.sub(0.5).mul(0.2)))
  // cloth catches the light along its edges
  const fuzz = normalView.dot(positionViewDirection).abs().oneMinus().pow(3).mul(suede.mul(2.2).add(carpet.mul(1.4)).add(web.mul(0.6))).mul(thread.oneMinus())
  // Alcantara, carpet and webbing hardly shine at all, and that is what tells them from leather
  return { shade: shade.mul(fuzz.add(1)), rough, slope, hole, thread, twist, gloss: suede.mul(0.85).add(carpet.mul(0.9)).add(web.mul(0.6)).oneMinus() }
}

function fabric() {
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, roughness: 0.4 }); m.name = 'Trim'
  const c = varying(attribute('color', 'vec4')), s = varying(attribute('_surf', 'vec4')), L = varying(attribute('_light', 'vec4')), at = varying(positionGeometry), uv = varying(attribute('uv', 'vec2')), kind = s.z.mul(32), is = (k: number) => step(k - 0.5, kind).mul(step(kind, k + 0.5)), t = touch(is, uv, c.a)
  const k = beside(at), room = cabin(at), seat = room.in, day = mix(L.y.mul(L.y).mul(0.5), L.x.mul(L.x), k), lamps = pool(L.z.mul(L.z).mul(2)), close = mix(0.6, 1, L.w)
  const thread = mix(c.rgb, vec3(0.72, 0.73, 0.75), 0.66).mul(t.twist.mul(0.14).add(1)), dye = mix(c.rgb, thread, t.thread), base = dye.mul(dye).mul(dye.mul(0.3).add(0.7)).mul(t.shade).mul(is(WEBBING).mul(-0.42).add(1)).mul(vec3(1.29, 1.24, 1.17)), metal = s.x.mul(t.hole.oneMinus()), rough = mix(s.y.add(t.rough), 0.55, t.thread).clamp(0.08, 1), cloth = metal.oneMinus()
  // from the driver's seat, with the doors shut, the glass lets in less, and the eye opens up for it
  const shut = room.light.mul(L.y.mul(1.5).add(0.25)).min(1.05), ao = mix(seen(day), shut, seat.mul(k.oneMinus())).mul(close)
  m.positionNode = hinged().p
  m.colorNode = base.mul(cloth.mul(seat).mul(k.oneMinus()).mul(1.5).add(1)); m.roughnessNode = rough; m.metalnessNode = metal
  m.clearcoat = 1; m.clearcoatNode = is(CARBON); m.clearcoatRoughness = 0.05; m.specularIntensityNode = t.gloss
  m.normalNode = tilted(uv, t.slope)
  m.aoNode = ao; m.envNode = around(ao.mul(0.95).add(0.02).min(1.1)); m.mrtNode = inside(metal, day, k)
  const glass = is(GLOW).mul(light.night.mul(0.96).add(0.04)).mul(k), night = light.night.mul(k)
  m.emissiveNode = base.mul(mix(mirrored(at, normalWorldInCar()), float(1), cloth)).min(0.5).add(0.0012).mul(lamps).mul(1.55).add(shine(at, normalWorldInCar(), rough).mul(lamps.mul(2).min(1)).mul(mix(vec3(1), base.mul(2.6), metal))).mul(lampColor).mul(night).mul(close).add(lampColor.mul(glass).mul(7))
  return m
}
/** The shine of the lamp in the roof on leather, metal and carbon. */
const normalWorldInCar = (): N => T.modelWorldMatrixInverse.mul(T.vec4(T.normalWorld, 0)).xyz.normalize()
const shine = (at: N, n: N, rough: N): N => {
  const eye = T.modelWorldMatrixInverse.mul(T.vec4(T.cameraPosition, 1)).xyz.sub(at).normalize(), to = vec3(0, 0.955, -0.10).sub(at), far = to.length(), half = eye.add(to.div(far)).normalize(), a = rough.mul(rough).max(0.02), d = n.dot(half).max(0), f = d.mul(d).mul(a.mul(a).sub(1)).add(1)
  return a.mul(a).div(f.mul(f)).mul(0.010).div(far.mul(far).mul(3).add(0.5)).min(1.5)
}
/** What the later steps may light: metal only mirrors, and lamps from outside reach the cabin no better than the sky does. */
const inside = (metal: N, day: N, k: N) => T.mrt({ albedo: T.vec4(T.diffuseColor.rgb.mul(mix(float(1), mix(metal.mul(-0.9).add(1), metal.mul(-0.9).add(1).mul(day.mul(0.9).add(0.1).min(1)), light.night), k)), 0) })
/** What metal shows of a cabin at night: the lit roof above, the dark footwells below. */
const mirrored = (at: N, n: N): N => {
  const way = at.sub(T.modelWorldMatrixInverse.mul(T.vec4(T.cameraPosition, 1)).xyz).normalize(), up = way.reflect(n).y.mul(0.5).add(0.5).clamp(0, 1)
  return mix(0.006, 0.12, up.mul(up).mul(up))
}
/** What is left of the model, in the light that really gets there while a door is open. The large plain pieces are covered with what they are made of. */
function rich(old: THREE.MeshPhysicalNodeMaterial, o: Spot, covered: boolean) {
  const m = old.clone(), { at, face } = o, k = beside(at), mine = o.mine || float(0), k0 = covered ? varying(attribute('aTrim', 'float')) : float(0), is = (n: number) => step(n - 0.5, k0).mul(step(k0, n + 0.5)), on = step(0.5, k0)
  const uv = flat(at, face), t = covered ? touch(is, uv, float(0.15)) : null, seat = cabin(at).in, hide = o.screen ? select(o.screen.on, 0, 1) : float(1)
  const day = mix(inAir(at, face, 0), float(0.75), mine), lamps = pool(mix(inAir(at, face, 2), across(at, face), mine)), ao = seen(day)
  let color: N = o.color!, rough: N = o.rough!, metal = old.metalnessNode as N
  if (t) {
    const tone = vec3(0.034, 0.0325, 0.032).mul(is(SUEDE)).add(vec3(0.026, 0.0245, 0.024).mul(is(LEATHER))).add(vec3(0.020, 0.020, 0.021).mul(is(CARPET))).mul(t.shade)
    color = mix(color, tone, on); rough = mix(rough, is(SUEDE).mul(0.93).add(is(LEATHER).mul(0.46)).add(is(CARPET).mul(0.97)).add(t.rough).clamp(0.1, 1), on); metal = mix(metal, float(0), on)
    m.normalNode = tilted(uv, t.slope.mul(on)); if (old.normalNode) m.normalNode = mix(old.normalNode as N, m.normalNode as N, on)
    m.roughnessNode = rough; m.metalnessNode = metal
    // the same surfaces from the driver's seat
    m.colorNode = mix(mix(old.colorNode as N, tone.mul(seat.mul(1.5).add(1)), on), color, k)
  } else m.colorNode = mix(old.colorNode as N, color, k.mul(hide))
  m.aoNode = mix(old.aoNode as N, ao, k); m.envNode = around(mix(mix(0.06, 1, (old.aoNode as N).mul(old.aoNode as N)), ao.mul(0.95).add(0.02).min(1.1), k)); m.mrtNode = inside(metal, day, k)
  const lit = color.mul(mix(float(1), mirrored(at, face.normalize()), metal)).min(0.09).add(0.0015).mul(lamps).mul(1.55).add(shine(at, face.normalize(), rough).mul(lamps.mul(2).min(1)).mul(mix(vec3(1), color.mul(2.6), metal))).mul(lampColor).mul(light.night)
  m.emissiveNode = mix((old.emissiveNode as N) ?? vec3(0), (o.glow ?? vec3(0)).add(lit), k.mul(hide))
  return m
}
/** Notes on every point what its piece is covered with, and leaves out what the trim replaces. */
function cover(g: THREE.BufferGeometry, rules: [number, Box][]) {
  const p = g.getAttribute('position') as THREE.BufferAttribute, w = places(p), ix = g.index!.array, up = Uint32Array.from({ length: p.count }, (_, i) => i), v = new THREE.Vector3(), boxes = new Map<number, THREE.Box3>(), f = new Float32Array(p.count)
  const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < ix.length; i += 3) { const a = top(w[ix[i]]); up[top(w[ix[i + 1]])] = a; up[top(w[ix[i + 2]])] = a }
  for (const i of ix) { const t = top(w[i]); let b = boxes.get(t); if (!b) boxes.set(t, (b = new THREE.Box3())); b.expandByPoint(v.fromBufferAttribute(p, i)) }
  const kind = new Map([...boxes].map(([k, b]) => [k, rules.find(([, is]) => is(b.min, b.max))?.[0] ?? 0]))
  const left: number[] = []; for (let i = 0; i < ix.length; i += 3) if (kind.get(top(w[ix[i]])) !== GONE) left.push(ix[i], ix[i + 1], ix[i + 2])
  for (const i of left) f[i] = kind.get(top(w[i]))!
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setAttribute('aTrim', new THREE.BufferAttribute(f, 1)); o.setIndex(left)
  return o
}

/** The file has the left side. The right side is the same, mirrored. */
function both(src: THREE.Mesh) {
  const a = src.geometry, n = a.getAttribute('position').count, old = a.index!, pos = a.getAttribute('position'), nor = a.getAttribute('normal'), col = a.getAttribute('color'), surf = a.getAttribute('_surf'), glow = a.getAttribute('_light'), tex = a.getAttribute('uv'), v = new THREE.Vector3(), w = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(src.matrixWorld)
  const P = new Float32Array(n * 6), Q = new Float32Array(n * 6), C = new Uint8Array(n * 8), S = new Uint8Array(n * 8), L = new Uint8Array(n * 8), U = new Float32Array(n * 4), D = new Float32Array(n * 2), index: number[] = [], /* on a phone the edge of the glass is thinner than a point of the picture, and would shine like a wire */ dull = LIGHT ? 0.35 : 1, b8 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255), part = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const g = (part[i] = Math.round(surf.getW(i) * 16)); const d = g === 8 ? 1 : g < 4 ? g : 0; D[i] = d; D[n + i] = d && d + 1
    v.fromBufferAttribute(pos, i).applyMatrix4(src.matrixWorld); for (const [k, s] of [[i, 1], [n + i, -1]]) { P[k * 3] = v.x * s; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z }
    v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); for (const [k, s] of [[i, 1], [n + i, -1]]) { Q[k * 3] = v.x * s; Q[k * 3 + 1] = v.y; Q[k * 3 + 2] = v.z }
    const door = g === 1 ? Math.sqrt(given(w.fromBufferAttribute(pos, i).applyMatrix4(src.matrixWorld), v) / 2) : 0
    for (const k of [i, n + i]) for (let j = 0; j < 4; j++) { C[k * 4 + j] = b8(col.getComponent(i, j) * (g === 8 && j < 3 ? dull : 1)); S[k * 4 + j] = j < 3 ? b8(surf.getComponent(i, j)) : 0; L[k * 4 + j] = b8(j === 2 && g === 1 ? Math.max(glow.getZ(i), door) : glow.getComponent(i, j)) }
    U[i * 2] = U[(n + i) * 2] = tex.getX(i) * 4 - 2; U[i * 2 + 1] = U[(n + i) * 2 + 1] = tex.getY(i) * 4 - 2
  }
  // what is written stands only on its own side, or it would be the wrong way round
  const seal: number[] = []
  for (let i = 0; i < old.count; i += 3) { const x = old.getX(i), y = old.getX(i + 1), z = old.getX(i + 2), g = part[x], to = g > 6 ? seal : index; to.push(x, y, z); if (g < 5 || g > 6) to.push(n + x, n + z, n + y) }
  // the seals round the openings and the edges of the side windows come last: they are only drawn while a door is open
  const shut = index.length; for (const i of seal) index.push(i)
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); o.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); o.setAttribute('_surf', new THREE.BufferAttribute(S, 4, true)); o.setAttribute('_light', new THREE.BufferAttribute(L, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setAttribute('aDoor', new THREE.BufferAttribute(D, 1)); o.setIndex(index)
  return { all: o, shut }
}

export function makeTrim(car: THREE.Group, spots: Record<string, Spot>) {
  let made: Promise<void> | null = null, fetched = false, shown = false, ready = false, warm: ((parts: THREE.Object3D[]) => Promise<unknown>) | null = null, shut = 0, all!: THREE.Mesh
  const swaps: { o: THREE.Mesh; g: [THREE.BufferGeometry, THREE.BufferGeometry]; m: [THREE.Material, THREE.Material] }[] = []
  async function make() {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder)
    const [{ scene }] = await Promise.all([loader.loadAsync(`${KIND.base}trim.glb`), fetchCloth(), fetchAir()]); fetched = true; scene.updateMatrixWorld(true)
    let src!: THREE.Mesh; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh })
    const g = both(src); shut = g.shut; all = new THREE.Mesh(g.all, fabric()); all.name = 'Trim'; all.frustumCulled = false; all.receiveShadow = true
    for (const n of ['Cockpit', 'Seats', 'InCarbonFiber', 'Steel']) { const o = car.getObjectByName(n) as THREE.Mesh, m = o.material as THREE.MeshPhysicalNodeMaterial, c = COVERS[n]; swaps.push({ o, g: [o.geometry, c ? cover(o.geometry, c) : o.geometry], m: [m, rich(m, spots[n], !!c)] }); o.userData.plain = m }
    // the graphics card gets to know the new surfaces beforehand, or the picture would stand still when they first appear.
    if (warm) { const like = [all, ...swaps.map(({ o, g, m }) => { const c = new THREE.Mesh(g[1], m[1]); c.frustumCulled = false; c.receiveShadow = o.receiveShadow; return c })]; await warm(like).catch(console.warn) }
    ready = true
  }
  return {
    /** Fetches the detail, the first time. Nobody waits longer than three seconds for a slow line: it then appears once it is there. What is there is made ready first. */
    prepare: () => Promise.race([(made ??= make().catch((e) => { made = null; throw e })), new Promise<void>((go) => { setTimeout(() => fetched || go(), 3000); setTimeout(go, 9000) })]),
    get ready() { return ready },
    /** How to show new things to the graphics card before they are drawn. */
    set warm(f: (parts: THREE.Object3D[]) => Promise<unknown>) { warm = f },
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
