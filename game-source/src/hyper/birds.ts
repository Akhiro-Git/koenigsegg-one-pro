/** Birds: a few that wheel high over the valley, swallows low over the lake, and crows that sit in the fields until a car comes too close. */
import * as THREE from 'three/webgpu'
import { light, still, T, toView } from './kit'
import { dice, HALF, height, LAKE, marks, onRoad, OUT, shore, woods } from './world'
const { attribute, vec3, float, sin, cos, varying, mix, abs } = T

type Bird = { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; roll: number; size: number; flap: number; beat: number; phase: number; kind: 0 | 1 | 2; a: number; r: number; sits: boolean; home: [number, number]; floor: number; rest: number }

/** One wing is a strip in two pieces; `fold` tells how far out a point lies. */
function shape() {
  const pos: number[] = [], out: number[] = [], index: number[] = [], add = (x: number, y: number, z: number, o: number) => { pos.push(x, y, z); out.push(o); return pos.length / 3 - 1 }
  const ring = [[0.5, 0.012], [0.36, 0.05], [0.1, 0.075], [-0.18, 0.055], [-0.42, 0.02]].map(([z, r]) => [0, 1, 2, 3, 4, 5].map((k) => add(Math.cos((k / 6) * 6.283) * r, Math.sin((k / 6) * 6.283) * r * 0.9, z, 0)))
  for (let j = 0; j < 4; j++) for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; index.push(ring[j][k], ring[j + 1][k], ring[j][n], ring[j][n], ring[j + 1][k], ring[j + 1][n]) }
  // the fan of the tail
  const t = [add(0.03, 0.01, -0.34, 0), add(-0.03, 0.01, -0.34, 0), add(-0.12, 0.01, -0.68, 0), add(0, 0.01, -0.72, 0), add(0.12, 0.01, -0.68, 0)]; index.push(t[0], t[1], t[2], t[0], t[2], t[3], t[0], t[3], t[4])
  for (const s of [1, -1]) { const w = [[0.05, 0.22, -0.12], [0.32, 0.26, -0.12], [0.62, 0.20, -0.10], [0.92, 0.02, -0.10], [1.06, -0.12, -0.16]].map(([x, f, b]) => [add(x * s, 0.03, f, x), add(x * s, 0.03, b, x)]); for (let j = 0; j < 4; j++) index.push(w[j][0], w[j][1], w[j + 1][0], w[j + 1][0], w[j][1], w[j + 1][1]) }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 1)); g.setIndex(index); g.computeVertexNormals()
  return g
}

export function buildBirds() {
  const r = dice(123), birds: Bird[] = [], make = (kind: Bird['kind'], x: number, y: number, z: number, size: number): Bird => { const b: Bird = { x, y, z, vx: 0, vy: 0, vz: 0, yaw: r() * 6.283, roll: 0, size, flap: 0, beat: 0, phase: r() * 6.283, kind, a: r() * 6.283, r: 40 + r() * 60, sits: false, home: [x, z], floor: y, rest: 0 }; birds.push(b); return b }
  for (const [x, z, y] of [[-150, 60, 95], [560, 200, 150], [500, -240, 215]]) for (let i = 0; i < 6; i++) make(0, x + r() * 30, y + r() * 26, z + r() * 30, 0.85)
  for (let i = 0; i < 16; i++) make(1, LAKE.x + 150 + r() * 60, 3 + r() * 8, LAKE.z + (r() - 0.5) * 380, 0.17)
  // crows in the open fields, a few together
  for (let k = 0, tries = 0; k < 8 && tries < 400; tries++) {
    const m = marks[Math.floor(r() * marks.length)], s = r() < 0.5 ? 1 : -1, o = (HALF + 7 + r() * 16) * s, x = m.x + m.dz * o, z = m.z - m.dx * o
    if ((m.part !== 'fields' && m.part !== 'avenue') || shore(x, z) < 12 || woods(x, z) > 0.2) continue
    k++
    // on the posts of a fence where there is one, or else on the short grass beside the road
    for (let i = 0; i < 5; i++) {
      const i0 = (marks.indexOf(m) + i * 2 + Math.floor(r() * 2)) % marks.length, q = marks[i0], line = s > 0 ? q.lineL : q.lineR, w = (line === 1 ? OUT : HALF + 0.9 + r() * 1.2) * s, a = q.x + q.dz * w, b = q.z - q.dx * w, c = make(2, a, height(a, b) + (line === 1 ? 1.165 : 0.07), b, 0.40)
      c.sits = true; c.floor = c.y
    }
  }
  const N = birds.length, g = shape(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(N * 8), 8).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer
  g.setAttribute('iA', new THREE.InterleavedBufferAttribute(data, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(data, 4, 4)); g.instanceCount = N
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), o = attribute('aOut', 'float'), p = T.positionGeometry
  // iB: heading, roll, how far the wings are up (or 9 when they are folded), how it noses up
  const folded = B.z.greaterThan(5).select(1, 0), lift = B.z.mul(folded.oneMinus()), side = p.x.sign(), inner = o.min(0.45), outer = o.sub(0.45).max(0), a1 = lift, a2 = lift.mul(1.7).sub(0.12)
  const wing = vec3(side.mul(cos(a1).mul(inner).add(cos(a2).mul(outer))), p.y.add(sin(a1).mul(inner)).add(sin(a2).mul(outer)), p.z.sub(abs(lift).mul(o).mul(0.08)))
  const closed = vec3(side.mul(o.min(0.12).mul(0.6)), p.y.add(0.03), p.z.mul(0.7).sub(o.mul(0.42))), q0 = o.greaterThan(0).select(mix(wing, closed, folded), p).mul(vec3(1, 1, 1)).mul(A.w)
  const cr = cos(B.y), sr = sin(B.y), q1 = vec3(q0.x.mul(cr).sub(q0.y.mul(sr)), q0.x.mul(sr).add(q0.y.mul(cr)), q0.z), ce = cos(B.w), se = sin(B.w), q2 = vec3(q1.x, q1.y.mul(ce).add(q1.z.mul(se)), q1.z.mul(ce).sub(q1.y.mul(se))), cy = cos(B.x), sy = sin(B.x)
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide })
  m.positionNode = A.xyz.add(vec3(q2.x.mul(cy).add(q2.z.mul(sy)), q2.y, q2.z.mul(cy).sub(q2.x.mul(sy))))
  m.colorNode = varying(mix(vec3(0.016, 0.017, 0.02), vec3(0.045, 0.036, 0.028), A.w.greaterThan(0.6).select(1, 0)).add(vec3(0.16, 0.15, 0.13).mul(A.w.lessThan(0.25).select(1, 0)).mul(p.y.lessThan(0).select(1, 0.1))))
  m.normalNode = toView(varying(vec3(sin(B.y).negate().mul(cy), 1, sin(B.y).mul(sy))).normalize()); m.mrtNode = still
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.castShadow = true
  void float
  let last = 0
  return {
    mesh, birds,
    /** `x`, `z` and `pace` are the car's. */
    update(x: number, z: number, pace: number) {
      const t = light.time.value as number, dt = Math.min(0.05, Math.max(0, t - last)), arr = data.array as Float32Array; last = t
      birds.forEach((b, i) => {
        let up = 9, nose = 0
        if (b.sits) {
          const d = Math.hypot(b.x - x, b.z - z)
          if (d < 9 + Math.min(34, pace * 1.5) && pace > 1) { const l = d || 1, a = 4 + Math.random() * 3; b.sits = false; b.rest = 14 + Math.random() * 22; b.vx = ((b.x - x) / l) * a + Math.random() * 2; b.vz = ((b.z - z) / l) * a + Math.random() * 2; b.vy = 3 + Math.random() * 1.6; b.a = Math.atan2(b.vx, b.vz) }
          else if (Math.random() < dt * 0.25) b.yaw += (Math.random() - 0.5) * 1.6
          nose = -0.25 + 0.55 * Math.max(0, Math.sin(t * 1.3 + b.phase) - 0.72)
        } else {
          // where it wants to go
          let wx = 0, wy = 0, wz = 0, top = 11
          if (b.kind === 0) { b.a += dt * (9 / b.r); wx = b.home[0] + Math.cos(b.a) * b.r - b.x; wz = b.home[1] + Math.sin(b.a) * b.r - b.z; wy = (b.phase * 4 + 90 + Math.sin(t * 0.1 + b.phase) * 8 + (i > 5 ? (i > 11 ? 120 : 55) : 0) - b.y) * 0.5; top = 9 }
          else if (b.kind === 1) { b.a += dt * (0.5 + Math.sin(t * 0.7 + b.phase) * 0.9); const back = Math.max(0, Math.hypot(b.x - b.home[0], b.z - b.home[1]) - 45) * 0.4; wx = Math.cos(b.a) * 20 + Math.sign(b.home[0] - b.x) * back; wz = Math.sin(b.a) * 20 + Math.sign(b.home[1] - b.z) * back; wy = (1.4 + 5 * (0.5 + 0.5 * Math.sin(t * 0.9 + b.phase * 3)) - b.y) * 1.6; top = 13 }
          else {
            b.rest -= dt; const gone = b.rest < 0, hx = b.home[0] - b.x, hz = b.home[1] - b.z, d = Math.hypot(hx, hz), busy = Math.hypot(b.home[0] - x, b.home[1] - z) < 60
            b.a += dt * 0.35
            if (gone && !busy) { wx = hx; wz = hz; wy = b.floor + Math.min(12, d * 0.25) - b.y; top = Math.min(9, 1.2 + d * 0.6); if (d < 0.7 && Math.abs(b.y - b.floor) < 0.5) { b.sits = true; b.x = b.home[0]; b.z = b.home[1]; b.y = b.floor; b.vx = b.vy = b.vz = 0 } }
            else { wx = Math.cos(b.a) * 22 + hx * 0.12; wz = Math.sin(b.a) * 22 + hz * 0.12; wy = height(b.home[0], b.home[1]) + 9 + b.phase * 2 - b.y; top = 9 }
          }
          const l = Math.hypot(wx, wz) || 1, k = Math.min(1, dt * (b.kind === 1 ? 2.6 : 1.3)), was = b.yaw
          b.vx += ((wx / l) * top - b.vx) * k; b.vz += ((wz / l) * top - b.vz) * k; b.vy += (Math.max(-3, Math.min(3.4, wy)) - b.vy) * k
          b.x += b.vx * dt; b.y = Math.max(height(b.x, b.z) + 0.12, b.y + b.vy * dt); b.z += b.vz * dt; b.yaw = Math.atan2(b.vx, b.vz)
          const turn = Math.atan2(Math.sin(b.yaw - was), Math.cos(b.yaw - was)) / Math.max(dt, 0.001)
          b.roll += (Math.max(-0.9, Math.min(0.9, -turn * 0.8)) - b.roll) * Math.min(1, dt * 4)
          // they beat harder while they climb, and glide on the way down
          const work = b.kind === 0 ? Math.max(0, Math.sin(t * 0.35 + b.phase * 5) - 0.55) * 1.6 + Math.max(0, b.vy) * 0.2 : Math.max(0.12, Math.min(1, 0.45 + b.vy * 0.3 + (b.kind === 1 ? 0.35 * Math.sin(t * 1.7 + b.phase) : 0.1)))
          b.beat += (work - b.beat) * Math.min(1, dt * 3); b.flap += dt * (b.kind === 0 ? 12 : b.kind === 1 ? 38 : 22)
          up = 0.12 + Math.sin(b.flap + b.phase) * 0.85 * Math.min(1, b.beat); nose = Math.max(-0.5, Math.min(0.5, b.vy * 0.07))
        }
        arr.set([b.x, b.y, b.z, b.size, b.yaw, b.sits ? 0 : b.roll, up, nose], i * 8)
      })
      data.needsUpdate = true
    },
  }
}
void onRoad
