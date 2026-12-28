import * as THREE from 'three'
import type { CarState } from './chassis'
import { mood, patch } from './kit'
import { blocks, edges, KERB, LANE, type Edge, type Node } from './plan'
import { lightFor } from './signals'
import type { Vehicle } from './traffic'

type Ref = [number, number]
type Lod = Record<'index' | 'position' | 'normal' | 'uv' | 'si' | 'sw', Ref>
type Head = { bones: number; frames: { walk: number; idle: number; talk: number }; people: { sex: string; speed: number; near: Lod; far: Lod; frames: Ref }[] }
const STRIDE = 16 / 15 // seconds of one round of the walk
const BONES = /* glsl */ `
  attribute vec4 si, sw; attribute vec3 move; uniform highp sampler2D tBones;
  mat4 pose() {
    mat4 m = mat4(0.0);
    for (int k = 0; k < 4; k++) {
      if (sw[k] < 0.004) continue;
      int x = int(si[k] + 0.5) * 3; ivec2 a = ivec2(x, int(move.x + 0.5)), b = ivec2(x, int(move.y + 0.5));
      for (int r = 0; r < 3; r++) m[r] += sw[k] * mix(texelFetch(tBones, a + ivec2(r, 0), 0), texelFetch(tBones, b + ivec2(r, 0), 0), move.z);
    }
    m[3] = vec4(0.0, 0.0, 0.0, 1.0);
    return m;
  }`

/** The people as they come out of the file: a body in two levels of detail, a picture, and their moves. */
export function buildPeople(file: ArrayBuffer, pictures: THREE.Texture[], use: number[], most: number, close: number) {
  const long = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Head, base = 4 + long, group = new THREE.Group()
  const { walk, idle, talk } = head.frames, rows = walk + idle + talk, wide = head.bones * 3, all = new Uint16Array(wide * 4 * rows * use.length)
  use.forEach((u, i) => { const [o, n] = head.people[u].frames; all.set(new Uint16Array(file, base + o, n), i * wide * 4 * rows) })
  const bones = new THREE.DataTexture(all, wide, rows * use.length, THREE.RGBAFormat, THREE.HalfFloatType)
  bones.needsUpdate = true
  const kinds = use.map((u, i) => {
    const p = head.people[u], t = pictures[i]
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.82, alphaTest: 0.42, side: THREE.DoubleSide })
    const shape = (s: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, mood, { tBones: { value: bones } })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES}`).replace('#include <begin_vertex>', 'vec3 transformed = (vec4(position * 0.000125, 1.0) * pose()).xyz;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = (vec4(normal, 0.0) * pose()).xyz;')
    }
    patch(m, 'people', (s) => { shape(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - 0.3 * uWet;') })
    const dark = new THREE.MeshDepthMaterial({ map: t, alphaTest: 0.42 })
    patch(dark, 'people-d', shape)
    const make = (l: Lod, count: number) => {
      const g = new THREE.BufferGeometry(), view = <T,>(T: new (b: ArrayBuffer, o: number, n: number) => T, [o, n]: Ref) => new T(file, base + o, n)
      g.setAttribute('position', new THREE.BufferAttribute(view(Int16Array, l.position), 3)); g.setAttribute('normal', new THREE.BufferAttribute(view(Int8Array, l.normal), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, l.uv), 2, true))
      g.setAttribute('si', new THREE.BufferAttribute(view(Uint8Array, l.si), 4)); g.setAttribute('sw', new THREE.BufferAttribute(view(Uint8Array, l.sw), 4, true)); g.setIndex(new THREE.BufferAttribute(view(Uint16Array, l.index), 1))
      const move = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
      move.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('move', move)
      const o = new THREE.InstancedMesh(g, m, count)
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      o.customDepthMaterial = dark; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0
      group.add(o)
      return { o, move }
    }
    return { near: make(p.near, 8), far: make(p.far, most), speed: p.speed, at: i * rows }
  })
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), size = new THREE.Vector3()
  return {
    group, speeds: kinds.map((k) => k.speed),
    draw(list: Person[], cam: THREE.Vector3) {
      const n = kinds.map(() => [0, 0])
      for (const p of list) {
        if (!p.live) continue
        const k = kinds[p.kind], d = Math.hypot(p.x - cam.x, p.z - cam.z), i = n[p.kind], fine = d < close && i[0] < 8, l = fine ? k.near : k.far, at = fine ? i[0]++ : i[1]++
        if (d > 150 || at >= l.o.instanceMatrix.count) { if (fine) i[0]--; else i[1]--; continue }
        l.o.setMatrixAt(at, m4.compose(pos.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), size.setScalar(p.tall)))
        // standing and walking melt into each other
        const w = ((p.phase % 1) + 1) % 1 * walk, still = p.talks ? talk : idle, from = p.talks ? walk + idle : walk, s = (((p.calm % 1) + 1) % 1) * still
        if (p.stride > 0.98) l.move.setXYZ(at, k.at + Math.floor(w) % walk, k.at + (Math.floor(w) + 1) % walk, w % 1)
        else if (p.stride < 0.02) l.move.setXYZ(at, k.at + from + Math.floor(s) % still, k.at + from + (Math.floor(s) + 1) % still, s % 1)
        else l.move.setXYZ(at, k.at + from + Math.round(s) % still, k.at + Math.round(w) % walk, p.stride)
      }
      kinds.forEach((k, i) => { for (const [l, c] of [[k.near, n[i][0]], [k.far, n[i][1]]] as const) { l.o.count = c; l.o.visible = c > 0; if (c) l.o.instanceMatrix.needsUpdate = l.move.needsUpdate = true } })
    },
  }
}
export type People = ReturnType<typeof buildPeople>

type Ring = { X: Float32Array; Z: Float32Array; NX: Float32Array; NZ: Float32Array; ok: Uint8Array; n: number; step: number }
type Cross = { n: Node; e: Edge; ends: { ring: number; at: number; x: number; z: number }[]; busy: number }
export type Person = {
  kind: number; tall: number; live: boolean; x: number; y: number; z: number; yaw: number; phase: number; calm: number; stride: number; talks: boolean
  ring: number; at: number; way: number; off: number; pace: number; state: 'walk' | 'wait' | 'cross' | 'stand'; cross?: Cross; side: number; k: number; since: number; dx: number; dz: number; swerve: number
}

/** The pavements around every block as closed lines, and the crossings between them. */
export function buildWalks() {
  const rings: Ring[] = [], crosses: Cross[] = []
  for (const b of blocks) {
    // the line 2.6 metres behind the kerb, round the corners, in steps of about a metre
    const pts: [number, number, number, number, number][] = [], R = b.r - 2.6, m = b.core.length
    b.core.forEach((p, i) => {
      const o = b.core[(i + 1) % m], a = b.core[(i + m - 1) % m], l = Math.hypot(o[0] - p[0], o[1] - p[1]), nx = (o[1] - p[1]) / l, nz = -(o[0] - p[0]) / l, l0 = Math.hypot(p[0] - a[0], p[1] - a[1]), mx = (p[1] - a[1]) / l0, mz = -(p[0] - a[0]) / l0
      const from = Math.atan2(mz, mx), sweep = Math.atan2(mx * nz - mz * nx, mx * nx + mz * nz), to = from + sweep, reach = sweep < 0 ? R / Math.cos(sweep / 2) : R // where the street bends the other way there is no arc
      const open = b.fronts[i] ? 1 : 0, was = b.fronts[(i + m - 1) % m] ? 1 : 0
      for (let k = 0; k <= 6; k++) { const t = sweep < 0 ? from + sweep / 2 : from + ((to - from) * k) / 6; pts.push([p[0] + Math.cos(t) * reach, p[1] + Math.sin(t) * reach, Math.cos(t), Math.sin(t), open & was]); if (sweep < 0) break }
      const steps = Math.floor(l)
      for (let k = 2; k < steps - 1; k++) pts.push([p[0] + ((o[0] - p[0]) * k) / steps + nx * R, p[1] + ((o[1] - p[1]) * k) / steps + nz * R, nx, nz, open])
    })
    // even steps
    const run = [0]; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; run.push(run[i] + Math.hypot(q[0] - p[0], q[1] - p[1])) })
    const long = run.at(-1)!, n = Math.max(8, Math.round(long)), g: Ring = { X: new Float32Array(n), Z: new Float32Array(n), NX: new Float32Array(n), NZ: new Float32Array(n), ok: new Uint8Array(n), n, step: long / n }
    for (let i = 0, j = 0; i < n; i++) { const d = i * g.step; while (run[j + 1] < d) j++; const p = pts[j % pts.length], q = pts[(j + 1) % pts.length], k = (d - run[j]) / Math.max(1e-6, run[j + 1] - run[j]), mix = (a: number) => p[a] + (q[a] - p[a]) * k, h = Math.hypot(mix(2), mix(3)) || 1; g.X[i] = mix(0); g.Z[i] = mix(1); g.NX[i] = mix(2) / h; g.NZ[i] = mix(3) / h; g.ok[i] = p[4] && q[4] ? 1 : 0 }
    // the direction to the kerb changes gently round the corners
    for (let r = 0; r < 2; r++) { const a = g.NX.slice(), b = g.NZ.slice(); for (let i = 0; i < n; i++) { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const j = (i + k + n) % n; x += a[j]; z += b[j] } const h = Math.hypot(x, z) || 1; g.NX[i] = x / h; g.NZ[i] = z / h } }
    rings.push(g)
  }
  for (const e of edges) for (const n of [e.a, e.b]) {
    if (n.under || n.arms.length < 3 || e.half <= LANE || e.tunnel && (n === e.b ? e.a : e.b).under) continue
    const arm = n.arms.find((a) => a.edge === e)!, d = arm.cut + 1.5, [ox, oz] = arm.out, c: Cross = { n, e, ends: [], busy: 0 }
    for (const s of [1, -1]) {
      const x = n.x + ox * d + oz * s * (e.half + 1.1), z = n.z + oz * d - ox * s * (e.half + 1.1)
      let best = 12, ring = -1, at = 0
      rings.forEach((g, i) => { for (let j = 0; j < g.n; j++) { const f = (g.X[j] - x) ** 2 + (g.Z[j] - z) ** 2; if (f < best && g.ok[j]) { best = f; ring = i; at = j } } })
      if (ring >= 0) c.ends.push({ ring, at, x, z })
    }
    if (c.ends.length === 2) crosses.push(c)
  }
  return { rings, crosses }
}

/** Lets `count` people walk around the player. */
export function makeCrowd(kinds: number, speeds: number[], count: number) {
  const { rings, crosses } = buildWalks(), long = rings.reduce((a, r) => a + r.n, 0), at = new Map<number, { c: Cross; side: number }>(), of = new Map<Node, Cross[]>()
  for (const c of crosses) { c.ends.forEach((e, side) => at.set(e.ring * 10000 + e.at, { c, side })); (of.get(c.n) ?? of.set(c.n, []).get(c.n)!).push(c) }
  const people = Array.from({ length: count }, (_, i): Person => ({ kind: i % kinds, tall: 0.95 + Math.random() * 0.1, live: false, x: 0, y: KERB, z: 0, yaw: 0, phase: Math.random(), calm: Math.random(), stride: 1, talks: false, ring: 0, at: 0, way: 1, off: 0, pace: 0.88 + Math.random() * 0.24, state: 'walk', side: 0, k: 0, since: 0, dx: 0, dz: 0, swerve: 0 }))
  const spot = (g: Ring, a: number, off: number, o: { x: number; z: number }) => { const f = ((a % g.n) + g.n) % g.n, i = Math.floor(f), j = (i + 1) % g.n, k = f - i; o.x = g.X[i] + (g.X[j] - g.X[i]) * k + (g.NX[i] + (g.NX[j] - g.NX[i]) * k) * off; o.z = g.Z[i] + (g.Z[j] - g.Z[i]) * k + (g.NZ[i] + (g.NZ[j] - g.NZ[i]) * k) * off }
  const o = { x: 0, z: 0 }
  const release = (p: Person) => { if (p.state === 'cross' && p.cross) p.cross.busy--; p.cross = undefined; p.live = false }
  const place = (i: number, mx: number, mz: number, first: boolean, look: number) => {
    const p = people[i], mate = i % 7 === 1 || i % 7 === 2 ? people[i - 1] : undefined
    for (let n = 0; n < 30; n++) {
      let r = Math.floor(Math.random() * long), g = 0
      while (r >= rings[g].n) r -= rings[g++].n
      if (!rings[g].ok[r]) continue
      const off = (Math.random() - 0.5) * (i % 7 < 3 ? 0.4 : 1.9)
      const way = Math.random() < 0.5 ? 1 : -1
      spot(rings[g], r, off * way, o)
      const dx = o.x - mx, dz = o.z - mz, d = Math.hypot(dx, dz), turn = Math.atan2(dx, dz) - look, seen = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.75
      if (d > 118 || d < (first ? 6 : seen ? 92 : 40)) continue
      if ((i % 7 > 2 || !(i % 7)) && people.some((q) => q !== p && q.live && (q.x - o.x) ** 2 + (q.z - o.z) ** 2 < (i % 7 ? 100 : 400))) continue // not all in one place
      Object.assign(p, { live: true, ring: g, at: r, off, way, state: 'walk', dx: 0, dz: 0, swerve: 0, cross: undefined, x: o.x, z: o.z, y: KERB, stride: 1, talks: false })
      // now and then a few stand together and talk
      if (i % 7 < 3) {
        const lead = i % 7 === 0 ? p : mate
        if (lead?.live && lead.state === 'stand' && lead !== p) { const a = (i % 7) * 2.2 + lead.ring; Object.assign(p, { ring: lead.ring, at: lead.at, off: lead.off }); p.x = lead.x + Math.sin(a) * 0.95; p.z = lead.z + Math.cos(a) * 0.95; p.yaw = Math.atan2(lead.x - p.x, lead.z - p.z); if (i % 7 === 1) lead.yaw = p.yaw + Math.PI }
        else p.yaw = Math.random() * 6.28
        p.state = 'stand'; p.stride = 0; p.talks = i % 14 !== 0
      }
      return
    }
  }
  /** One person for this many metres of pavement: at the edge of the town, where there is little of it, only a few are left. */
  const APART = 38
  let started = false, room = 0, next = 0
  const measure = (mx: number, mz: number) => { let n = 0; for (const g of rings) for (let i = 0; i < g.n; i += 4) if (g.ok[i] && (g.X[i] - mx) ** 2 + (g.Z[i] - mz) ** 2 < 118 * 118) n += 4 * g.step; return n / APART }
  return {
    people,
    reset() { for (const p of people) if (p.live) release(p); started = false },
    /** Cars wait while somebody is on the crossing. */
    busy: (n: Node, e: Edge | undefined) => !!e && (of.get(n)?.some((c) => c.e === e && c.busy > 0) ?? false),
    update(me: CarState, cars: Vehicle[], dt: number, t: number, share = 1, look = me.yaw) {
      const mx = me.p[0], mz = me.p[2], sin = Math.sin(me.yaw), cos = Math.cos(me.yaw), v = Math.hypot(me.v[0], me.v[2]), way = me.speed < 0 ? -1 : 1
      if (t > next || t < next - 1) { next = t + 0.5; room = measure(mx, mz) }
      const most = Math.min(count, room) * share
      people.forEach((p, i) => {
        if (!p.live) { if (i < most) place(i, mx, mz, !started, look); return }
        const far = Math.hypot(p.x - mx, p.z - mz)
        const turn = Math.atan2(p.x - mx, p.z - mz) - look, hidden = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > 1
        if (far > 135 || (i >= most && (hidden ? far > 12 : far > 95))) { release(p); return }
        const g = rings[p.ring], step = speeds[p.kind] * p.tall * p.pace
        let gx = p.x - p.dx, gz = p.z - p.dz, go = 0, yaw = p.yaw
        if (p.state === 'walk') {
          go = step
          const was = Math.floor(p.at)
          p.at += (p.way * step * dt) / g.step
          const now = Math.floor(p.at), here = (((p.way > 0 ? now : was) % g.n) + g.n) % g.n
          if (!g.ok[((now + p.way * 2) % g.n + g.n) % g.n]) { p.way = -p.way; p.off = -p.off }
          else if (now !== was) { const x = at.get(p.ring * 10000 + here); if (x && Math.random() < 0.4) { p.state = 'wait'; p.cross = x.c; p.side = x.side; p.k = (Math.random() - 0.5) * 2; p.since = t } }
          spot(g, p.at, p.off * p.way, o); gx = o.x; gz = o.z
          spot(g, p.at + p.way * 0.6, p.off * p.way, o); yaw = Math.atan2(o.x - gx, o.z - gz)
        } else if (p.state === 'wait' || p.state === 'cross') {
          const c = p.cross!, a = c.ends[p.side], b = c.ends[1 - p.side], l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l, end = p.state === 'wait' ? a : b, tx = end.x + uz * p.k, tz = end.z - ux * p.k, d = Math.hypot(tx - gx, tz - gz)
          if (d > step * dt * 1.5) { go = p.state === 'cross' ? step * 1.12 : step; gx += ((tx - gx) / d) * go * dt; gz += ((tz - gz) / d) * go * dt; yaw = Math.atan2(tx - gx, tz - gz) } else if (p.state === 'wait') {
            yaw = Math.atan2(ux, uz)
            const need = l / step + 0.5
            // people go while the cars have red, or when no car is near where there are no lights
            const free = c.n.signals ? lightFor(c.n, c.e, t) === 'red' && lightFor(c.n, c.e, t + need) === 'red' : !cars.some((q) => q.live && q.v > 1.5 && Math.hypot(q.x - a.x, q.z - a.z) < 24)
            // and nobody turns into this street just now
            const taken = cars.some((q) => { if (q.live && q.on.kind === 'lane' && q.on.out === c.e && q.on.a === c.n && q.s - q.size.back < 4) return true; const u = !q.live ? undefined : q.on.kind === 'turn' ? q.on : q.go ? q.next : q.was?.kind === 'turn' ? q.was : undefined; return u && u.node === c.n && (u.into.out === c.e || u.from.edge === c.e) })
            const mine = Math.hypot(mx - (a.x + b.x) / 2, mz - (a.z + b.z) / 2) < 6 + v * 2.2 && v > 1.5
            if (free && !taken && !mine) { p.state = 'cross'; c.busy++ }
            // whoever has waited too long walks on along the houses
            else if (t - p.since > 32) { p.state = 'walk'; p.cross = undefined; p.ring = a.ring; p.at = a.at; p.off = 0; spot(rings[a.ring], a.at, 0, o); p.dx += gx - o.x; p.dz += gz - o.z; gx = o.x; gz = o.z }
          } else { c.busy--; p.cross = undefined; p.state = 'walk'; p.ring = b.ring; p.at = b.at; p.way = Math.random() < 0.5 ? 1 : -1; p.off = 0; spot(rings[b.ring], b.at, 0, o); p.dx += gx - o.x; p.dz += gz - o.z; gx = o.x; gz = o.z }
        }
        // out of the way of the car, in time
        const rx = gx + p.dx - mx, rz = gz + p.dz - mz, side = rx * cos - rz * sin, front = (rx * sin + rz * cos) * way
        const danger = v > 2.5 && front > -2.4 && front < 4 + v * 1.25 && Math.abs(side) < 1.9
        if (danger) { p.swerve = Math.sign(side) || 1; const k = 4.6 * dt * p.swerve; p.dx += cos * k; p.dz -= sin * k; go = 4.2; yaw = Math.atan2(cos * p.swerve, -sin * p.swerve) }
        else {
          p.swerve = 0
          const d = Math.hypot(p.dx, p.dz)
          if (d > 0.02 && !(front > -4 && front < 9 && Math.abs(side) < 3)) { const k = Math.min(d, 1.1 * dt) / d; p.dx -= p.dx * k; p.dz -= p.dz * k; if (d > 0.4 && p.state !== 'walk') { go = 1.1; yaw = Math.atan2(-p.dx, -p.dz) } }
        }
        // nobody is ever run over: the car pushes them aside
        const a = Math.abs(side), f = front * way
        if (a < 1.35 && f > -2.75 && f < 2.65) { const k = (1.35 - a) * (Math.sign(side) || 1); p.dx += cos * k; p.dz -= sin * k }
        p.x = gx + p.dx; p.z = gz + p.dz
        const lift = p.state === 'cross' ? 0 : KERB
        p.y += (lift - p.y) * Math.min(1, dt * 7)
        const gap = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))
        if (go > 0 || p.state !== 'stand') p.yaw += gap * Math.min(1, dt * (danger ? 14 : 6))
        p.stride += ((go > 0.2 ? 1 : 0) - p.stride) * Math.min(1, dt * 8)
        p.phase += (go * dt) / (speeds[p.kind] * p.tall * STRIDE)
        p.calm += dt / (p.talks ? 22 : 24)
      })
      started = true
    },
  }
}
