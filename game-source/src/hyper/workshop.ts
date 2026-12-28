/** The workshop on the ground floor of the house by the lake: timber and white walls, a gate at both ends, and a ring where the car stops. */
import * as THREE from 'three/webgpu'
import { light, noise, picture, still, T } from './kit'
import { glow } from './lamps'
import { LIGHT } from './level'
import { Bag, hold, move, turn } from './places'
import { fromShop, SHOP } from './world'
const { vec3, float, uniform, positionWorld, mix, smoothstep, uv, texture, fwidth } = T

type C = [number, number, number]
const DARK: C = [0.03, 0.032, 0.035], WALL: C = [0.56, 0.54, 0.5], BEAM: C = [0.74, 0.62, 0.48]
/** How bright the ring on the floor is: it calls while the car is on its way in, and rests while it stands there. */
const call = uniform(1)

const at = (a: number, y: number, b: number): [number, number, number] => { const [x, z] = fromShop(a, b); return [x, SHOP.y + y, z] }
function sign() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 1024; c.height = 160
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '700 118px "Barlow Condensed", "Instrument Sans Variable", Arial, sans-serif'; (g as unknown as { letterSpacing: string }).letterSpacing = '26px'; g.fillText('WORKSHOP', 525, 86)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4
  return t
}

export function buildWorkshop() {
  const group = new THREE.Group(), M = hold(SHOP, SHOP.y), wood = new Bag(900), metal = new Bag(901), inside = new Bag(902), led = new Bag(903), rubber = new Bag(904), day = new Bag(905), W = SHOP.wide / 2, L = SHOP.long / 2, H = SHOP.high, G = SHOP.gate / 2, GH = SHOP.tall, LOW = 2.55
  // ---- the floor: polished concrete, with a ring of light where the car belongs
  const floor = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), off = positionWorld.xz.sub(T.vec2(SHOP.x, SHOP.z)), sn = Math.sin(SHOP.yaw), cs = Math.cos(SHOP.yaw), p = T.vec2(off.x.mul(cs).sub(off.y.mul(sn)), off.x.mul(sn).add(off.y.mul(cs))), rr = p.length(), n = noise(p.div(4.3)), f = noise(p.div(0.7)), soft = fwidth(rr).add(0.006), band = (at: number, w: number) => smoothstep(float(w).add(soft), float(w), rr.sub(at).abs())
  floor.colorNode = mix(vec3(0.25, 0.235, 0.215).mul(n.x.mul(0.5).add(0.75)).mul(f.y.mul(0.2).add(0.9)), vec3(0.115, 0.108, 0.1), smoothstep(soft, 0, rr.sub(2.72)))
  floor.roughnessNode = float(0.26).add(n.y.mul(0.2)); floor.mrtNode = still
  floor.emissiveNode = vec3(1, 0.72, 0.36).mul(band(2.78, 0.035)).mul(mix(float(3.4), 1.1, light.night)).mul(T.sin(light.time.mul(3)).mul(0.3).add(0.7).mul(call).add(0.12))
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(SHOP.wide + 0.1, SHOP.long + 0.3).rotateX(-Math.PI / 2), floor); slab.applyMatrix4(M.clone().multiply(move(0, 0.022, 0))); slab.receiveShadow = true
  // ---- white walls below, timber above, and beams across an open ceiling
  const boards = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, k = Math.round((y1 - y0) / 0.21)) => { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < k; i++) { const v = 0.86 + ((i * 37) % 11) * 0.02; wood.box(M, (x0 + x1) / 2, y0 + ((i + 0.5) / k) * (y1 - y0), (z0 + z1) / 2, l, (y1 - y0) / k - 0.008, 0.05, [v, v * 0.97, v * 0.92], turn(0, a, 0)) } }
  for (const s of [-1, 1]) { inside.box(M, s * (W + 0.01), LOW / 2, 0, 0.06, LOW, L * 2, WALL); boards(s * W, -L, s * W, L, LOW, H); wood.box(M, s * (W - 0.05), LOW, 0, 0.12, 0.16, L * 2, BEAM); wood.box(M, s * (W - 0.02), 0.09, 0, 0.04, 0.18, L * 2, BEAM) }
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) inside.box(M, (s * (G + W)) / 2, LOW / 2, e * L, W - G, LOW, 0.06, WALL)
    inside.box(M, 0, (GH + LOW) / 2, e * L, G * 2, LOW - GH, 0.06, WALL); boards(-W, e * L, W, e * L, LOW, H); wood.box(M, 0, LOW, e * (L - 0.05), W * 2, 0.16, 0.12, BEAM)
  }
  wood.box(M, 0, H + 0.03, 0, W * 2 + 0.1, 0.06, L * 2 + 0.1, [0.9, 0.86, 0.8], undefined, 2.4)
  for (let i = 0; i < 6; i++) { const z = -L + 0.3 + (i * (L * 2 - 0.6)) / 5; wood.box(M, 0, H - 0.17, z, W * 2, 0.3, 0.2, BEAM); for (const s of [-1, 1]) { wood.box(M, s * (W - 0.09), H / 2, z, 0.16, H, 0.18, BEAM); wood.box(M, s * (W - 0.52), H - 0.68, z, 0.13, 1.25, 0.13, BEAM, turn(0, 0, -s * 0.78)) } }
  for (const s of [-1, 1]) wood.box(M, s * 1.5, H - 0.42, 0, 0.18, 0.2, L * 2, BEAM)
  // ---- light: long lamps on the beams, warm and even, so that the paint shows its colour
  for (const [x, w] of [[-2.55, 0.12], [0, 0.2], [2.55, 0.12]]) for (const z of [-2.7, 2.7]) { metal.box(M, x, H - 0.75, z, w + 0.05, 0.05, 4.3, DARK); led.box(M, x, H - 0.785, z, w, 0.03, 4.2); for (const o of [-1.7, 1.7]) metal.rod(M, [x, H - 0.72, z + o], [x, H - 0.05, z + o], 0.008, 0.008, DARK, 5) }
  // ---- the windows on the side of the lake
  for (const z of [-3.4, 0, 3.4]) if (z) { day.box(M, -W + 0.05, 1.5, z, 0.02, 1.1, 1.0); for (const o of [-0.53, 0, 0.53]) wood.box(M, -W + 0.07, 1.5, z + o, 0.05, 1.2, o ? 0.09 : 0.05, BEAM); for (const o of [-0.58, 0, 0.58]) wood.box(M, -W + 0.07, 1.5 + o, z, 0.05, o ? 0.09 : 0.04, 1.12, BEAM); wood.box(M, -W + 0.13, 0.9, z, 0.2, 0.04, 1.3, BEAM) }
  // ---- along the other wall: a bench with drawers, tools on the wall, and tyres on a rack
  const RED: C = [0.42, 0.02, 0.015], STEEL: C = [0.42, 0.43, 0.44], x = W - 0.45
  for (let i = 0; i < 4; i++) { const z = -4.35 + i * 1.12; metal.box(M, x, 0.5, z, 0.62, 0.86, 1.08, RED); for (let k = 0; k < 4; k++) { metal.box(M, x - 0.315, 0.2 + k * 0.2, z, 0.02, 0.17, 1.0, [0.5, 0.03, 0.02]); metal.box(M, x - 0.335, 0.25 + k * 0.2, z, 0.02, 0.02, 0.82, STEEL) } }
  wood.box(M, x, 0.97, -2.67, 0.72, 0.07, 4.6, [1.05, 0.95, 0.8])
  inside.box(M, W - 0.06, 1.8, -2.67, 0.04, 1.1, 4.2, [0.05, 0.052, 0.055]); for (let i = 0; i < 21; i++) { const z = -4.6 + i * 0.19, l = 0.18 + ((i * 7) % 5) * 0.05, y = i % 2 ? 2.08 : 1.62; metal.box(M, W - 0.11, y, z, 0.02, l, 0.035, i % 7 === 3 ? RED : STEEL); metal.box(M, W - 0.11, y + l / 2, z, 0.025, 0.05, 0.075, STEEL) }
  const tyre = new THREE.TorusGeometry(0.245, 0.098, 10, LIGHT ? 18 : 30), rim = new THREE.CylinderGeometry(0.18, 0.18, 0.17, LIGHT ? 14 : 24)
  for (const y of [0.42, 1.24, 2.06]) { for (const d of [-0.16, 0.16]) metal.rod(M, [x + d, y - 0.27, 0.15], [x + d, y - 0.27, 3.55], 0.022, 0.022, STEEL, 6); for (let i = 0; i < 5; i++) { const Q = M.clone().multiply(move(x, y + 0.06, 0.52 + i * 0.66)); rubber.put(tyre, Q.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 1.35)), [0.03, 0.03, 0.031]); const c: C = [[0.4, 0.41, 0.42], [0.3, 0.18, 0.08], [0.04, 0.04, 0.045]][(i + Math.round(y)) % 3] as C; metal.put(rim, Q.clone().multiply(turn(Math.PI / 2, 0, 0)), c) } }
  for (const z of [0.15, 3.55]) metal.box(M, x, 1.2, z, 0.5, 2.5, 0.05, DARK)
  for (const [z, c] of [[4.15, [0.05, 0.12, 0.3]], [4.8, [0.32, 0.02, 0.015]]] as [number, C][]) { metal.rod(M, [W - 0.42, 0.02, z], [W - 0.42, 0.88, z], 0.28, 0.28, c, 22); for (const y of [0.3, 0.6]) metal.rod(M, [W - 0.42, y, z], [W - 0.42, y + 0.02, z], 0.292, 0.292, c, 22) }
  // ---- the board on the balcony, over the gate
  const map = sign(), letters = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 }), on = texture(map, uv()).r
  letters.colorNode = mix(vec3(0.055, 0.035, 0.022), vec3(0.8, 0.74, 0.6), on); letters.emissiveNode = vec3(1, 0.8, 0.5).mul(on).mul(light.night).mul(0.7); letters.mrtNode = still
  { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.44), letters), A = M.clone().multiply(move(0, 3.24, L + 0.2 + 1.6)); b.applyMatrix4(A.clone().multiply(move(0, 0, 0.032))); group.add(b); wood.box(A, 0, 0, 0, 2.3, 0.54, 0.05, [0.4, 0.3, 0.22]) }
  const lamps = [-2.8, 2.8].map((z) => glow(...at(0, H - 0.9, z), [1, 0.92, 0.8], 44, 7.8, { down: 0.6, day: 0.9 }))
  // two softer ones on the side walls, so that the wheels are not in the dark
  const low = [-1, 1].map((e) => glow(...at(e * (W - 0.5), 1.75, 1.2), [1, 0.93, 0.84], 15, 5.5, { day: 0.9 }))
  for (const e of [-1, 1]) glow(...at(0, GH - 0.05, e * (L + 0.7)), [1, 0.82, 0.58], 9, 6, { down: 1 })
  const strip = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 }); strip.colorNode = vec3(0.7); strip.emissiveNode = vec3(1, 0.93, 0.82).mul(mix(float(6.5), 1.9, light.night)); strip.mrtNode = still
  const sky = new THREE.MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0 }); sky.colorNode = vec3(0.05); sky.emissiveNode = vec3(0.8, 0.92, 1).mul(2.6).mul(light.night.oneMinus()); sky.mrtNode = still
  // nothing in here gets rain or snow
  const tint = T.attribute('aTint', 'vec3'), dry = (rough: number, m = 0) => { const q = new THREE.MeshStandardNodeMaterial({ roughness: rough, metalness: m }); q.colorNode = tint.mul(noise(positionWorld.xz.add(positionWorld.y).div(1.7)).x.mul(0.2).add(0.9)); q.mrtNode = still; return q }
  const timber = new THREE.MeshStandardNodeMaterial({ roughness: 0.62, metalness: 0 }); timber.colorNode = texture(picture('pine_d', 'colour'), uv()).rgb.mul(vec3(1.3, 1.08, 0.74)).mul(tint); timber.normalNode = T.normalMap(texture(picture('pine_n'), uv()), T.vec2(0.8, 0.8)); timber.mrtNode = still
  const shed = [wood.mesh(timber), metal.mesh(dry(0.42, 0.35)), inside.mesh(dry(0.85)), led.mesh(strip, false), rubber.mesh(dry(0.85)), day.mesh(sky, false)]
  group.add(slab, ...shed)
  // everything in one place, and that never moves
  return { group, plain: shed, /** 1 while the ring should catch the eye. */ call, update(cam: THREE.Vector3) { for (const l of lamps) l.power = 44 - 25 * light.night.value; for (const l of low) l.power = 15 - 9 * light.night.value; const far = Math.hypot(cam.x - SHOP.x, cam.z - SHOP.z); group.visible = far < 420; for (const o of [slab, shed[1], shed[2], shed[3], shed[4], shed[5]]) o.visible = far < 130 } }
}
