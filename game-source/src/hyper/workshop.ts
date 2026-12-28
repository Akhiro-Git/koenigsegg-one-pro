/** The workshop beside the first straight: open at both ends, with a honeycomb of light over the place where the car stops. */
import * as THREE from 'three/webgpu'
import { light, noise, still, T } from './kit'
import { glow } from './lamps'
import { LIGHT } from './level'
import { Bag, hold, move, plain, turn, wooden } from './places'
import { dice, SHOP } from './world'
const { vec3, float, uniform, positionWorld, mix, smoothstep, uv, texture, fwidth } = T

type C = [number, number, number]
const DARK: C = [0.03, 0.032, 0.035], WALL: C = [0.2, 0.205, 0.21], LIME: C = [0.36, 0.6, 0.02]
/** How bright the ring on the floor is: it calls while the car is on its way in, and rests while it stands there. */
const call = uniform(1)

function sign() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 1024; c.height = 160
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '700 118px "Barlow Condensed", "Instrument Sans Variable", Arial, sans-serif'; (g as unknown as { letterSpacing: string }).letterSpacing = '26px'; g.fillText('WORKSHOP', 525, 86)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4
  return t
}

export function buildWorkshop() {
  const group = new THREE.Group(), M = hold(SHOP, SHOP.y), out = new Bag(900), metal = new Bag(901), inside = new Bag(902), led = new Bag(903), rubber = new Bag(904), r = dice(905), W = SHOP.wide / 2, L = SHOP.long / 2, H = SHOP.high, G = SHOP.gate / 2, GH = 3.55
  // ---- the floor: polished concrete, with a ring of light where the car belongs
  const floor = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), p = positionWorld.xz.sub(T.vec2(SHOP.x, SHOP.z)), rr = p.length(), n = noise(p.div(4.3)), f = noise(p.div(0.7)), soft = fwidth(rr).add(0.006), band = (at: number, w: number) => smoothstep(float(w).add(soft), float(w), rr.sub(at).abs())
  const line = smoothstep(0.03, 0.02, p.x.abs().sub(G - 0.28).abs().sub(0.03)).mul(smoothstep(3.0, 3.1, rr))
  floor.colorNode = mix(mix(vec3(0.17, 0.172, 0.175).mul(n.x.mul(0.5).add(0.75)).mul(f.y.mul(0.2).add(0.9)), vec3(0.07, 0.072, 0.075), smoothstep(soft, 0, rr.sub(2.72))), vec3(0.62, 0.45, 0.04), line)
  floor.roughnessNode = float(0.24).add(n.y.mul(0.2)); floor.mrtNode = still
  floor.emissiveNode = vec3(0.5, 1, 0.06).mul(band(2.78, 0.035)).mul(mix(float(3.4), 1.1, light.night)).mul(T.sin(light.time.mul(3)).mul(0.3).add(0.7).mul(call).add(0.12))
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(SHOP.wide - 0.3, SHOP.long + 1.6).rotateX(-Math.PI / 2), floor); slab.position.set(SHOP.x, SHOP.y + 0.022, SHOP.z); slab.receiveShadow = true
  // ---- walls: upright boards outside, smooth panels inside, a long window to the road
  const plank = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => { const l = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(l / 0.19)), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, v = 0.34 + r() * 0.16; out.box(M, x0 + (x1 - x0) * t, (y0 + y1) / 2, z0 + (z1 - z0) * t, l / k - 0.012, y1 - y0, 0.05, [v, v * 0.94, v * 0.86], turn(0, a, 0)) } }
  const WY0 = 1.05, WY1 = 3.1, WZ = L - 2.2
  plank(W, -L, W, L, -0.4, H)
  plank(-W, -L, -W, L, -0.4, WY0); plank(-W, -L, -W, L, WY1, H); plank(-W, -L, -W, -WZ, WY0, WY1); plank(-W, WZ, -W, L, WY0, WY1)
  inside.box(M, W - 0.14, H / 2, 0, 0.16, H, L * 2 - 0.1, WALL); for (const [y, h] of [[WY0 / 2, WY0], [(WY1 + H) / 2, H - WY1]]) inside.box(M, -W + 0.14, y, 0, 0.16, h, L * 2 - 0.1, WALL)
  for (const s of [-1, 1]) inside.box(M, -W + 0.14, (WY0 + WY1) / 2, s * (L + WZ) / 2, 0.16, WY1 - WY0, L - WZ, WALL)
  for (let i = 0; i <= 5; i++) metal.box(M, -W + 0.08, (WY0 + WY1) / 2, -WZ + (i * WZ * 2) / 5, 0.12, WY1 - WY0, 0.07, DARK)
  for (const y of [WY0, WY1]) metal.box(M, -W + 0.05, y, 0, 0.3, 0.07, WZ * 2 + 0.1, DARK)
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) { plank(s * G, e * L, s * W, e * L, -0.4, H); inside.box(M, (s * (G + W)) / 2, H / 2, e * (L - 0.13), W - G, H, 0.14, WALL); metal.box(M, s * (G + 0.02), GH / 2, e * L, 0.14, GH, 0.42, DARK); led.box(M, s * (G - 0.06), GH / 2, e * (L + 0.02), 0.02, GH - 0.25, 0.05) }
    plank(-G, e * L, G, e * L, GH, H); inside.box(M, 0, (GH + H) / 2, e * (L - 0.13), G * 2, H - GH, 0.14, WALL); metal.box(M, 0, GH + 0.03, e * L, G * 2 + 0.2, 0.16, 0.42, DARK)
    // a rolled-up gate under the roof
    metal.rod(M, [-G, GH + 0.34, e * (L - 0.45)], [G, GH + 0.34, e * (L - 0.45)], 0.2, 0.2, [0.16, 0.165, 0.17], 18)
  }
  // ---- the flat roof reaches far out over both gates
  metal.box(M, 0, H + 0.14, 0, SHOP.wide + 1.1, 0.3, SHOP.long + 3.4, DARK); inside.box(M, 0, H - 0.03, 0, SHOP.wide - 0.2, 0.06, SHOP.long - 0.2, [0.07, 0.072, 0.075])
  for (const e of [-1, 1]) for (const s of [-1, 1]) metal.box(M, s * (W + 0.25), H / 2 - 0.2, e * (L + 1.4), 0.13, H + 0.4, 0.13, DARK)
  // ---- the honeycomb of light
  const R = 0.98, hexes: [number, number][] = [], seen = new Set<string>()
  for (let j = -3; j <= 3; j++) for (let i = -1; i <= 1; i++) { const x = (i + (j % 2 ? 0.5 : 0)) * R * Math.sqrt(3), z = j * R * 1.5; if (Math.abs(x) < 2.7) hexes.push([x, z]) }
  for (const [x, z] of hexes) for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3, b = a + Math.PI / 3, A = [x + Math.sin(a) * R, z + Math.cos(a) * R], B = [x + Math.sin(b) * R, z + Math.cos(b) * R], id = `${Math.round((A[0] + B[0]) * 20)},${Math.round((A[1] + B[1]) * 20)}`
    if (seen.has(id)) continue
    seen.add(id); led.box(M, (A[0] + B[0]) / 2, H - 0.42, (A[1] + B[1]) / 2, R * 0.955, 0.035, 0.05, [3.2, 3.25, 3.3], turn(0, Math.atan2(-(B[1] - A[1]), B[0] - A[0]), 0))
  }
  for (const x of [-1.7, 1.7]) for (const z of [-3.2, 0, 3.2]) metal.rod(M, [x, H - 0.4, z], [x, H - 0.05, z], 0.006, 0.006, [0.3, 0.3, 0.3], 4)
  // ---- along the far wall: a bench with drawers, tools on the wall, and tyres on a rack
  const RED: C = [0.42, 0.02, 0.015], STEEL: C = [0.42, 0.43, 0.44], x = W - 0.55
  for (let i = 0; i < 4; i++) { const z = -5.6 + i * 1.25; metal.box(M, x, 0.5, z, 0.62, 0.86, 1.2, RED); for (let k = 0; k < 4; k++) { metal.box(M, x - 0.315, 0.2 + k * 0.2, z, 0.02, 0.17, 1.1, [0.5, 0.03, 0.02]); metal.box(M, x - 0.335, 0.25 + k * 0.2, z, 0.02, 0.02, 0.9, STEEL) } }
  out.box(M, x, 0.97, -3.72, 0.72, 0.07, 5.1, [1.1, 1, 0.85])
  inside.box(M, W - 0.25, 2.0, -3.72, 0.04, 1.3, 4.8, [0.05, 0.052, 0.055]); for (let i = 0; i < 24; i++) { const z = -5.9 + i * 0.19, l = 0.18 + ((i * 7) % 5) * 0.06, y = i % 2 ? 2.35 : 1.8; metal.box(M, W - 0.3, y, z, 0.02, l, 0.035, i % 7 === 3 ? RED : STEEL); metal.box(M, W - 0.3, y + l / 2, z, 0.025, 0.05, 0.075, STEEL) }
  const tyre = new THREE.TorusGeometry(0.245, 0.098, 10, LIGHT ? 18 : 30), rim = new THREE.CylinderGeometry(0.18, 0.18, 0.17, LIGHT ? 14 : 24)
  for (const y of [0.42, 1.24, 2.06]) { for (const d of [-0.16, 0.16]) metal.rod(M, [x + 0.05 + d, y - 0.27, 0.4], [x + 0.05 + d, y - 0.27, 4.4], 0.022, 0.022, STEEL, 6); for (let i = 0; i < 6; i++) { const Q = M.clone().multiply(move(x + 0.05, y + 0.06, 0.75 + i * 0.66)); rubber.put(tyre, Q.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 1.35)), [0.02, 0.02, 0.021]); const c: C = [[0.4, 0.41, 0.42], [0.3, 0.18, 0.08], [0.04, 0.04, 0.045]][(i + Math.round(y)) % 3] as C; metal.put(rim, Q.clone().multiply(turn(Math.PI / 2, 0, 0)), c) } }
  for (const z of [0.4, 4.4]) metal.box(M, x + 0.05, 1.2, z, 0.5, 2.5, 0.05, DARK)
  // drums, a jack, and a stripe along the wall
  for (const [dx, dz, c] of [[W - 0.55, 5.6, LIME], [W - 0.62, 6.4, [0.05, 0.12, 0.3]]] as [number, number, C][]) { metal.rod(M, [dx, 0.02, dz], [dx, 0.88, dz], 0.29, 0.29, c, 22); for (const y of [0.3, 0.6]) metal.rod(M, [dx, y, dz], [dx, y + 0.02, dz], 0.302, 0.302, c, 22) }
  inside.box(M, W - 0.225, 3.05, 0, 0.012, 0.16, L * 2 - 0.4, LIME); inside.box(M, W - 0.225, 3.25, 0, 0.012, 0.05, L * 2 - 0.4, LIME)
  // ---- letters over both gates, and lamps under the roof
  const map = sign(), letters = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 }), on = texture(map, uv()).r
  letters.colorNode = mix(vec3(0.03, 0.032, 0.035), vec3(0.6), on); letters.emissiveNode = vec3(0.82, 1, 0.62).mul(on).mul(mix(float(3.2), 1.5, light.night)); letters.mrtNode = still
  for (const e of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.72), letters); b.applyMatrix4(M.clone().multiply(move(0, (GH + H) / 2 + 0.09, e * (L + 0.06))).multiply(turn(0, e > 0 ? 0 : Math.PI, 0))); group.add(b) }
  { const b = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1), letters); b.applyMatrix4(M.clone().multiply(move(-W - 0.06, 3.86, 0)).multiply(turn(0, -Math.PI / 2, 0))); group.add(b) }
  for (const z of [-4.6, 0, 4.6]) glow(SHOP.x, SHOP.y + H - 0.5, SHOP.z + z, [0.92, 0.97, 1], 30, 9, { down: 0.6, day: 0.9 })
  for (const e of [-1, 1]) glow(SHOP.x, SHOP.y + H - 0.2, SHOP.z + e * (L + 1), [1, 0.9, 0.75], 34, 12, { down: 1 })
  const strip = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0 }); strip.colorNode = vec3(0.7); strip.emissiveNode = vec3(0.92, 0.97, 1).mul(mix(float(5.5), 1.9, light.night)); strip.mrtNode = still
  // nothing in here gets rain or snow
  const dry = (rough: number, m = 0) => { const q = new THREE.MeshStandardNodeMaterial({ roughness: rough, metalness: m }), t = T.attribute('aTint', 'vec3'); q.colorNode = t.mul(noise(positionWorld.xz.add(positionWorld.y).div(1.7)).x.mul(0.2).add(0.9)); q.mrtNode = still; return q }
  const shed = [out.mesh(wooden('deck', 0.8, [1.1, 0.95, 0.8], 1.1)), metal.mesh(plain(0.42, 0.35)), inside.mesh(dry(0.6)), led.mesh(strip, false), rubber.mesh(dry(0.85))]
  group.add(slab, ...shed)
  // everything in one place, and that never moves
  return { group, plain: shed, /** 1 while the ring should catch the eye. */ call, update(cam: THREE.Vector3) { const far = Math.hypot(cam.x - SHOP.x, cam.z - SHOP.z); group.visible = far < 520; slab.visible = shed[3].visible = shed[4].visible = far < 170 } }
}
