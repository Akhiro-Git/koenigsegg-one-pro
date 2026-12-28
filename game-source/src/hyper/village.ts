/** The village between the lake and the mountain: chalets along a small street, and a church. From the viewpoint its windows are the lights of the valley. */
import * as THREE from 'three/webgpu'
import { light, still, T } from './kit'
import { glow } from './lamps'
import { Bag, hold, move, plain, turn } from './places'
import { CHURCH, dice, height, HOMES, VILLAGE } from './world'
const { attribute, vec3, smoothstep, uv, step, mix } = T

type C = [number, number, number]
const WALLS: C[] = [[0.68, 0.66, 0.6], [0.66, 0.6, 0.48], [0.62, 0.5, 0.4], [0.7, 0.68, 0.64]], WOODS: C[] = [[0.17, 0.085, 0.045], [0.25, 0.14, 0.07], [0.11, 0.065, 0.045]], ROOFS: C[] = [[0.12, 0.06, 0.045], [0.085, 0.08, 0.08], [0.16, 0.075, 0.05]], TRIM: C = [0.6, 0.57, 0.5]

export function buildVillage() {
  if (!VILLAGE) return { group: new THREE.Group(), update() {} }
  const group = new THREE.Group(), walls = plain(0.82), sets: THREE.Group[] = []
  // a window: a cross of white bars, dark glass, and at night a warm room behind most of them
  const pane = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.08 }), id = attribute('aTint', 'vec3'), u = uv(), bars = step(0.46, u.x.sub(0.5).abs()).max(step(0.46, u.y.sub(0.5).abs())).max(step(u.x.sub(0.5).abs(), 0.03)).max(step(u.y.sub(0.62).abs(), 0.025))
  pane.colorNode = mix(vec3(0.02, 0.024, 0.03), vec3(0.6, 0.57, 0.5), bars); pane.roughnessNode = mix(T.float(0.08), T.float(0.8), bars)
  pane.emissiveNode = mix(vec3(1, 0.52, 0.2), vec3(1, 0.72, 0.42), id.y).mul(id.x).mul(bars.oneMinus()).mul(smoothstep(0.35, 0.7, light.night)).mul(T.positionView.z.negate().div(130).clamp(0, 5).add(1)); pane.mrtNode = still
  for (let first = 0; first < HOMES.length; first += 16) {
    const body = new Bag(700 + first), top = body, glass = new Bag(702 + first), g = new THREE.Group()
    for (const h of HOMES.slice(first, first + 16)) {
      const r = dice(h.seed), corner = [-1, 1].flatMap((a) => [-1, 1].map((b) => { const x = (a * h.wide) / 2, z = (b * h.long) / 2; return height(h.x + x * Math.cos(h.yaw) + z * Math.sin(h.yaw), h.z + z * Math.cos(h.yaw) - x * Math.sin(h.yaw)) })), low = Math.min(...corner), y0 = Math.max(...corner) * 0.7 + low * 0.3 + 0.15
      const M = hold(h, y0), W = h.wide / 2, L = h.long / 2, wall = WALLS[Math.floor(r() * 4)], wood = WOODS[Math.floor(r() * 3)], roof = ROOFS[Math.floor(r() * 3)], split = r() < 0.75 ? 2.6 : h.tall, pitch = 0.42 + r() * 0.16, tan = Math.tan(pitch), peak = h.tall + W * tan
      body.box(M, 0, (split + low - y0 - 0.6) / 2, 0, h.wide, split - (low - y0) + 0.6, h.long, wall)
      if (split < h.tall) { body.box(M, 0, (split + h.tall) / 2, 0, h.wide + 0.16, h.tall - split, h.long + 0.16, wood); body.box(M, 0, split, 0, h.wide + 0.26, 0.16, h.long + 0.26, [wood[0] * 0.7, wood[1] * 0.7, wood[2] * 0.7]) }
      const end = split < h.tall ? wood : wall
      for (const s of [-1, 1]) {
        const t = new THREE.BufferGeometry(), w = (W + 0.08) * s, z = (L + 0.08) * s
        t.setAttribute('position', new THREE.Float32BufferAttribute([-w, h.tall, z, w, h.tall, z, 0, peak, z], 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, s, 0, 0, s, 0, 0, s], 3)); body.put(t, M, end)
        // the roof reaches over the walls on all sides
        const long = Math.hypot(W + 0.95, (W + 0.95) * tan); top.box(M, (s * (W + 0.95)) / 2, peak + 0.12 - ((W + 0.95) * tan) / 2, 0, long, 0.16, h.long + 1.9, roof, turn(0, 0, -s * pitch))
        for (const e of [-1, 1]) top.box(M, (s * (W + 0.95)) / 2, peak + 0.06 - ((W + 0.95) * tan) / 2, e * (L + 0.97), long + 0.02, 0.24, 0.05, TRIM, turn(0, 0, -s * pitch))
      }
      const cx = W * 0.45 * (r() < 0.5 ? 1 : -1), cz = (r() - 0.5) * L; body.box(M, cx, peak - 0.2, cz, 0.7, 1.9, 0.7, wall); top.box(M, cx, peak + 0.8, cz, 0.86, 0.1, 0.86, [0.1, 0.095, 0.09])
      const window = (x: number, y: number, z: number, a: number, w = 0.95, t = 1.15) => { const lit = r() < 0.62 ? 0.5 + r() * 0.9 : 0, P = M.clone().multiply(move(x, y, z)).multiply(turn(0, a, 0)); glass.put(new THREE.PlaneGeometry(w, t), P, [lit, r(), 0]); if (y > 1 && r() < 0.8) { const c: C = r() < 0.5 ? [0.045, 0.12, 0.075] : [0.3, 0.05, 0.035]; for (const s of [-1, 1]) body.box(P, s * (w / 2 + 0.24), 0, 0.02, 0.4, t + 0.06, 0.05, c) } }
      for (const s of [-1, 1]) {
        const n = Math.max(2, Math.round(h.wide / 2.7)), m = Math.max(2, Math.round(h.long / 3)), out = split < h.tall ? 0.09 : 0.01
        for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * h.wide * 0.92; if (!(s > 0 && i === 0)) window(x, 1.35, s * (L + 0.012), s > 0 ? 0 : Math.PI); window(x, split + (h.tall - split) / 2 + 0.15 || 3.6, s * (L + out + 0.005), s > 0 ? 0 : Math.PI) }
        window(0, h.tall + (peak - h.tall) * 0.36, s * (L + 0.094), s > 0 ? 0 : Math.PI, 0.8, 0.8)
        for (let i = 0; i < m; i++) { const z = ((i + 0.5) / m - 0.5) * h.long * 0.92; window(s * (W + 0.012), 1.35, z, (s * Math.PI) / 2); if (split < h.tall) window(s * (W + out + 0.005), (split + h.tall) / 2 + 0.05, z, (s * Math.PI) / 2, 0.9, 1) }
      }
      // the door, and a balcony over it
      const dx = (0.5 / Math.max(2, Math.round(h.wide / 2.7)) - 0.5) * h.wide * 0.92; body.box(M, dx, 1.02, L + 0.02, 1.0, 2.1, 0.07, [0.13, 0.07, 0.035]); body.box(M, dx, -0.05, L + 0.55, 1.5, 0.3, 1.1, [0.3, 0.29, 0.27])
      if (split < h.tall) { body.box(M, 0, split + 0.02, L + 0.6, h.wide * 0.94, 0.1, 1.2, wood); for (const y of [0.35, 0.95]) body.box(M, 0, split + y, L + 1.15, h.wide * 0.94, 0.07, 0.05, wood); for (let x = -W * 0.94; x <= W * 0.94; x += 0.24) body.box(M, x, split + 0.5, L + 1.15, 0.1, 0.92, 0.03, wood); for (let x = -W * 0.86; x < W * 0.86; x += 0.32) { const c: C = r() < 0.7 ? [0.55, 0.03, 0.03] : [0.62, 0.3, 0.3]; body.box(M, x, split + 1.03, L + 1.24, 0.3, 0.17 + r() * 0.08, 0.2, c) } }
    }
    g.add(body.mesh(walls), glass.mesh(pane, false)); sets.push(g); group.add(g)
  }
  {
    const body = new Bag(790), top = body, glass = new Bag(792), g = new THREE.Group(), ys = [[-4.4, -9], [4.4, -9], [-4.4, 14], [4.4, 14]].map(([a, b]) => height(CHURCH.x + a * Math.cos(CHURCH.yaw) + b * Math.sin(CHURCH.yaw), CHURCH.z + b * Math.cos(CHURCH.yaw) - a * Math.sin(CHURCH.yaw))), low = Math.min(...ys) - 0.6, y0 = Math.max(...ys) + 0.1, M = hold(CHURCH, y0), d = low - y0, white: C = [0.72, 0.7, 0.65], slate: C = [0.075, 0.08, 0.09]
    body.box(M, 0, (6.5 + d) / 2, 0, 8.8, 6.5 - d, 18, white); body.box(M, 0, (17 + d) / 2, 11.6, 5.2, 17 - d, 5.2, white); body.box(M, 0, 17.05, 11.6, 5.6, 0.3, 5.6, [0.42, 0.4, 0.36]); body.box(M, 0, 12.2, 11.6, 5.4, 0.2, 5.4, [0.42, 0.4, 0.36])
    for (const s of [-1, 1]) { const long = Math.hypot(5, 4.6); top.box(M, s * 2.5, 6.5 + 4.05 - 2.3 + 0.15, -0.2, long, 0.18, 18.8, slate, turn(0, 0, -s * Math.atan2(4.6, 5))); const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([-4.4 * s, 6.5, 9 * s, 4.4 * s, 6.5, 9 * s, 0, 10.5, 9 * s], 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, s, 0, 0, s, 0, 0, s], 3)); body.put(t, M, white) }
    // the spire with its gold ball, tall windows, a clock on each side
    top.put(new THREE.ConeGeometry(3.7, 12.5, 4).rotateY(Math.PI / 4).toNonIndexed().translate(0, 23.4, 11.6), M, slate); body.put(new THREE.SphereGeometry(0.32, 14, 10), M.clone().multiply(move(0, 29.8, 11.6)), [0.75, 0.48, 0.12]); body.box(M, 0, 30.9, 11.6, 0.09, 1.7, 0.09, [0.75, 0.48, 0.12]); body.box(M, 0, 31.1, 11.6, 0.8, 0.09, 0.09, [0.75, 0.48, 0.12])
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) glass.put(new THREE.PlaneGeometry(1.15, 3.4), M.clone().multiply(move(s * 4.415, 3.6, -6.6 + i * 4.2)).multiply(turn(0, (s * Math.PI) / 2, 0)), [1.1, 0.2, 0])
    for (let k = 0; k < 4; k++) { const P = M.clone().multiply(move(0, 0, 11.6)).multiply(turn(0, (k * Math.PI) / 2, 0)); body.put(new THREE.CylinderGeometry(1.15, 1.15, 0.1, 28).rotateX(Math.PI / 2), P.clone().multiply(move(0, 14.7, 2.62)), [0.75, 0.73, 0.66]); body.box(P, 0, 15.1, 2.69, 0.1, 0.85, 0.03, [0.04, 0.035, 0.03]); body.box(P, 0.3, 14.7, 2.69, 0.6, 0.12, 0.03, [0.04, 0.035, 0.03]); if (k !== 2) glass.put(new THREE.PlaneGeometry(0.8, 1.9), P.clone().multiply(move(0, 9.4, 2.612)), [0.9, 0.5, 0]) }
    body.box(M, 0, 1.5, 14.24, 1.9, 3.2, 0.1, [0.14, 0.075, 0.04]); g.add(body.mesh(walls), glass.mesh(pane, false)); group.add(g); sets.push(g)
    // lit from the ground at night
    const s = Math.sin(CHURCH.yaw), c = Math.cos(CHURCH.yaw); for (const [x, z] of [[-6.5, 16], [6.5, 16]]) glow(CHURCH.x + x * c + z * s, y0 + 1.2, CHURCH.z + z * c - x * s, [1, 0.72, 0.42], 90, 34)
  }
  const mid = new THREE.Vector3(50, 0, 140)
  return { group, update(cam: THREE.Vector3) { group.visible = Math.hypot(cam.x - mid.x, cam.z - mid.z) < 1500 } }
}
