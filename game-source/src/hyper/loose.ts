/** Everything loose in the air: rain and snow, tyre smoke, dust, spray, clods of mud, leaves. It is drawn after the world, on a sheet of its own. */
import * as THREE from 'three/webgpu'
import { landOn } from './earth'
import { light, noise, T, type N } from './kit'
import { LAMPS, TAIL } from './lamps'
import { P } from './phone'
import { dice, HALF, height, SHOP } from './world'
const { attribute, vec2, vec3, vec4, float, varying, smoothstep, uniform, mix, abs, sin, cos, step, max, positionGeometry, cameraPosition, cameraViewMatrix, positionView, screenUV, texture, getViewPosition, hash } = T

export type Kind = 'smoke' | 'clod' | 'leaf' | 'blade'
const CODE: Record<Kind, number> = { smoke: 0, clod: 1, leaf: 2, blade: 3 }
export type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grow: number; life: number; age: number; a: number; c: [number, number, number]; kind: Kind; seed: number; pull: number; hold: number; floor: number }
const MAX = 1100

/** Light on something small that floats: some sun, the sky, and the lamps of the cars. */
const lit = (at: N, sunny: number) => {
  const rear = TAIL.a.xyz.sub(at), front = at.sub(LAMPS[0].a.xyz), far = front.length().max(0.5), beam = smoothstep(0.955, 0.995, front.div(far).dot(LAMPS[0].b.xyz)).mul(LAMPS[0].b.w).div(far.mul(far).add(6))
  return light.sunColor.mul(sunny).add(light.sky.mul(0.85)).add(vec3(1, 0.94, 0.83).mul(beam.mul(0.45)).add(vec3(1, 0.10, 0.06).mul(TAIL.a.w.mul(0.07)).div(rear.dot(rear).add(0.8))).mul(light.night)).div(Math.PI)
}

export function buildLoose() {
  const scene = new THREE.Scene(), bits: Bit[] = [], depth = { value: null as THREE.Texture | null }, inverse = uniform(new THREE.Matrix4())
  const sheet = (m: THREE.NodeMaterial) => { m.transparent = true; m.depthTest = m.depthWrite = false; m.side = THREE.DoubleSide; Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) }

  // ---- bits that are followed one by one
  const g = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * 12), 12).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0
  for (const [k, at] of [['iA', 0], ['iB', 4], ['iC', 8]] as const) g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, 4, at))
  const solid = new THREE.Mesh(g, new THREE.NodeMaterial())
  solid.frustumCulled = false; scene.add(solid)

  /** 0 under the roof of the workshop, where nothing falls. */
  const open = (w: N) => { const s = Math.sin(SHOP.yaw), c = Math.cos(SHOP.yaw), x = w.x.sub(SHOP.x), z = w.z.sub(SHOP.z); return T.step(0, max(abs(x.mul(c).sub(z.mul(s))).sub(SHOP.wide / 2 + 0.2), abs(x.mul(s).add(z.mul(c))).sub(SHOP.long / 2 + 0.4)).max(w.y.sub(SHOP.y + SHOP.high))) }
  // ---- rain and snow fill a box that moves with the camera
  const FALL = [
    { count: 2600, box: [15, 10, 15], wide: 0.0015, blur: 0.018, sway: 0, seed: 11, kind: 0, thick: 0.42 },
    { count: 15000, box: [46, 20, 46], wide: 0.0032, blur: 0.024, sway: 0, seed: 13, kind: 0, thick: 0.5 },
    { count: 3000, box: [14, 9, 14], wide: 0.0062, blur: 0.012, sway: 0.35, seed: 12, kind: 1, thick: 1 },
    { count: 12000, box: [50, 22, 50], wide: 0.014, blur: 0.013, sway: 0.55, seed: 14, kind: 1, thick: 1 },
  ].map((all) => {
    const o = { ...all, count: Math.round(all.count * P.fall) }, q = new THREE.InstancedBufferGeometry(), r = dice(o.seed)
    q.setAttribute('position', g.getAttribute('position')); q.setIndex(g.index); q.setAttribute('iS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: o.count * 4 }, r), 4)); q.instanceCount = o.count
    const moved = uniform(new THREE.Vector3()), run = uniform(new THREE.Vector3()), pixel = uniform(0.001), share = uniform(1), mesh = new THREE.Mesh(q, new THREE.NodeMaterial())
    mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh)
    return { ...o, mesh, moved, run, pixel, share }
  })
  // drops that burst on the ground
  const splash = new THREE.InstancedBufferGeometry()
  splash.setAttribute('position', g.getAttribute('position')); splash.setIndex(g.index); splash.instanceCount = 2600
  const burst = new THREE.Mesh(splash, new THREE.NodeMaterial())
  burst.frustumCulled = false; burst.visible = false; scene.add(burst)

  /** Builds the materials. They need the depth of the world, so that things vanish softly behind it. */
  const link = (map: THREE.Texture, none: (d: N) => N) => {
    depth.value = map
    // how far the world is behind this dot
    const behind = () => { const d = texture(map, screenUV).level(0).r; return none(d).select(99999, getViewPosition(screenUV, d, inverse).z.negate()).sub(positionView.z.negate()) }
    const right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x), up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y)
    {
      const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'), m = new THREE.NodeMaterial(), kind = C.x, spin = C.y, c = cos(spin), s = sin(spin), p = positionGeometry.xy
      const thin = kind.lessThan(0.5).select(1, kind.lessThan(1.5).select(1, abs(cos(spin.mul(1.7).add(C.z.mul(9)))).mul(0.85).add(0.15))), q = vec2(p.x.mul(thin), p.y), w = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)))
      m.positionNode = A.xyz.add(right.mul(w.x).add(up.mul(w.y)).mul(A.w))
      const e = varying(p), vk = varying(kind), seed = varying(C.z), age = varying(C.w), n = noise(e.mul(0.17).add(vec2(seed, seed.mul(1.7))).add(age.mul(0.03))), n2 = noise(e.mul(0.42).add(vec2(seed.mul(2.3), seed))), r = e.length()
      const puff = smoothstep(1, 0.05, r.add(n.y.mul(0.6).add(n2.z.mul(0.35)).sub(0.42))).pow(1.35).mul(smoothstep(0, 0.35, behind())), clod = step(r.add(n2.y.mul(0.5)), 0.78)
      const leaf = step(abs(e.x).add(e.y.mul(e.y).mul(0.75)).add(n2.w.mul(0.12)), 0.72), blade = step(abs(e.x), smoothstep(1, -0.4, e.y).mul(0.13)), is = (k: number) => step(abs(vk.sub(k)), 0.5)
      const shape = mix(clod.mul(is(1)).add(leaf.mul(is(2))).add(blade.mul(is(3))).mul(step(0, behind())), puff, is(0)), b = varying(B), alpha = shape.mul(b.w).clamp(0, 1)
      const bright = varying(lit(A.xyz, 0.3)), shade = mix(e.y.mul(0.22).add(n.y.mul(0.35)).add(0.75), n2.y.mul(0.6).add(0.55), vk.min(1))
      m.fragmentNode = vec4(b.xyz.mul(bright).mul(shade).mul(alpha), alpha)
      sheet(m); solid.material = m
    }
    for (const o of FALL) {
      const S = attribute('iS', 'vec4'), box = vec3(...o.box), m = new THREE.NodeMaterial(), t = light.time, snow = o.kind === 1
      const p0 = S.xyz.mul(box).add(o.moved).add(vec3(sin(t.mul(S.w.add(0.7)).add(S.x.mul(40))), sin(t.mul(1.3).add(S.y.mul(40))).mul(0.3), cos(t.mul(S.w.add(0.6)).add(S.z.mul(40)))).mul(o.sway))
      const p = p0.sub(cameraPosition).div(box).fract().sub(0.5).mul(box), far = p.length(), way = o.run.mul(o.blur).mul(S.w.mul(0.5).add(0.75)), whole = way.length(), long = whole.min(snow ? whole.mul(0.25).add(0.75) : whole.mul(0.16).add(0.24)), line = way.div(whole.max(1e-5)), side = line.cross(p).normalize()
      // thinner than a dot of the screen it gets fainter instead
      const size = S.y.mul(S.y).mul(1.6).add(0.55).mul(o.wide), least = far.mul(o.pixel).mul(0.62), wide = max(size, least), fade = smoothstep(o.box[0] / 2, o.box[0] * 0.3, far).mul((snow ? smoothstep(0.6, 1.5, far) : smoothstep(2.4, 5, far).mul(S.w.lessThan(o.share).select(1, 0)).mul(smoothstep(0.2, 0.7, noise(cameraPosition.add(p).xz.div(70).add(t.mul(0.05))).level(0).y).mul(0.8).add(0.35)))).mul(size.div(wide).pow(snow ? 0.7 : 0.8)).mul(open(cameraPosition.add(p)))
      m.positionNode = cameraPosition.add(p).add(side.mul(positionGeometry.x.mul(wide))).add(line.mul(positionGeometry.y.mul(long.mul(0.5).add(snow ? wide : 0.0))))
      const e = varying(positionGeometry.xy), f = varying(fade), round = varying(wide.div(long.mul(0.5).add(wide))), bright = varying(lit(cameraPosition.add(p), snow ? 0.3 : 0.2).mul(snow ? 1.25 : 1.35))
      // a drop shows the sky above it, a flake spreads its light over the way it went while the picture was taken
      const shape = snow ? smoothstep(1, 0.25, vec2(e.x, max(abs(e.y).sub(round.oneMinus()), 0).div(round)).length()).mul(round.pow(0.55).mul(0.75).add(0.25)) : abs(e.x).oneMinus().mul(smoothstep(-1, -0.2, e.y)).mul(smoothstep(1, 0.55, e.y)).mul(o.thick)
      const alpha = f.mul(shape).mul(smoothstep(0, 0.12, behind())).clamp(0, 0.96)
      m.fragmentNode = vec4(bright.mul(snow ? vec3(0.95, 0.97, 1) : vec3(0.92, 0.98, 1.05)).mul(alpha), alpha)
      sheet(m); o.mesh.material = m
    }
    {
      const i = float(T.instanceIndex), m = new THREE.NodeMaterial(), clock = light.time.mul(2.6).add(hash(i.add(31))), turn = clock.floor(), age = clock.fract(), id = i.mul(3.1).add(turn.mod(97).mul(1511)), r = hash(id.add(5))
      const p = vec2(hash(id), hash(id.add(77))).mul(26).sub(cameraPosition.xz).div(26).fract().sub(0.5).mul(26).add(cameraPosition.xz), land = landOn(p), y = land.x, wide = age.sqrt().mul(0.045).add(0.008).mul(r.mul(0.7).add(0.6))
      m.positionNode = vec3(p.x.add(positionGeometry.x.mul(wide)), y.add(0.02), p.y.add(positionGeometry.y.mul(wide)))
      const e = varying(positionGeometry.xy), a = varying(age), far = varying(p.distance(cameraPosition.xz)), on = varying(smoothstep(HALF + 0.05, HALF - 0.1, land.y).mul(open(vec3(p.x, y, p.y)))), l = e.length(), crown = smoothstep(0.26, 0, abs(l.sub(0.72))).add(smoothstep(0.35, 0, l).mul(smoothstep(0.35, 0, a))), alpha = crown.mul(a.oneMinus().pow(1.5)).mul(0.28).mul(on).mul(smoothstep(13, 6, far)).mul(smoothstep(-0.12, 0, behind()))
      m.fragmentNode = vec4(varying(lit(vec3(p.x, y, p.y), 0.15)).mul(alpha), alpha)
      sheet(m); burst.material = m
    }
  }

  const was = new THREE.Vector3(), rel = new THREE.Vector3(), order: { b: Bit; d: number }[] = []
  let last = 0, warm = 3 // the first pictures draw everything once, so that nothing has to be prepared while driving
  return {
    scene, link, bits, floor: height,
    /** Lets something go. */
    add(b: Omit<Bit, 'age' | 'seed'>) { if (bits.length < MAX) bits.push({ ...b, age: 0, seed: Math.random() * 50 }) },
    busy: () => bits.length > 0 || FALL.some((o) => o.mesh.visible),
    update(cam: THREE.PerspectiveCamera, high: number, rain: number, flakes: number) {
      const t = light.time.value as number, dt = Math.min(0.05, Math.max(0, t - last)); last = t
      inverse.value.copy(cam.projectionMatrixInverse)
      rel.copy(cam.position).sub(was); was.copy(cam.position)
      const first = warm-- > 0, jump = rel.lengthSq() > 400 || !dt
      const a = data.array as Float32Array
      order.length = 0
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]
        b.age += dt
        if (b.age > b.life) { bits[i] = bits[bits.length - 1]; bits.pop(); continue }
        const k = Math.exp(-b.hold * dt)
        b.vx *= k; b.vz *= k; b.vy = b.vy * k - b.pull * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.size += b.grow * dt; b.grow *= Math.exp(-1.1 * dt)
        if (b.kind === 'leaf') { b.vx += Math.sin(b.age * 9 + b.seed) * 5 * dt; b.vz += Math.cos(b.age * 8 + b.seed * 2) * 5 * dt }
        if (b.kind !== 'smoke' && b.y < b.floor) { b.y = b.floor; b.vx *= 0.8; b.vz *= 0.8; b.vy = Math.abs(b.vy) * 0.2 }
        order.push({ b, d: (b.x - cam.position.x) ** 2 + (b.y - cam.position.y) ** 2 + (b.z - cam.position.z) ** 2 })
      }
      order.sort((p, q) => q.d - p.d).forEach(({ b, d }, i) => {
        const f = b.age / b.life, soft = b.kind === 'smoke' ? Math.min(1, b.age * 14) * (1 - f) ** 1.4 * Math.min(1, Math.max(0, (Math.sqrt(d) - 0.5) / 1.6)) : Math.min(1, (1 - f) * 5)
        a.set([b.x, b.y, b.z, b.size, ...b.c, b.a * soft, CODE[b.kind], b.kind === 'smoke' ? b.seed + b.age * 0.25 * (b.seed % 2 > 1 ? 1 : -1) : b.seed + b.age * (b.kind === 'leaf' ? 5 : 11), b.seed, b.age], i * 12)
      })
      g.instanceCount = order.length; solid.visible = first || order.length > 0; if (first && !order.length) { a.fill(0, 0, 12); g.instanceCount = 1 }
      if (first || order.length) { data.clearUpdateRanges(); data.addUpdateRange(0, Math.max(1, order.length) * 12); data.needsUpdate = true }
      FALL.forEach((o) => {
        const i = o.kind
        o.mesh.visible = first || (i ? flakes : rain) > 0.5
        if (!o.mesh.visible) return
        const v = o.run.value.set(i ? 0.9 : 1.6, i ? -1.5 : -10.5, i ? 0.6 : 0.9)
        o.moved.value.addScaledVector(v, dt)
        ;(['x', 'y', 'z'] as const).forEach((k, j) => { o.moved.value[k] %= o.box[j] })
        // the faster the car, the longer and flatter the streaks that come towards the eye
        if (!jump) v.addScaledVector(rel, -1 / dt)
        // in a fast car so many come by that the view would be gone, so fewer are drawn
        o.share.value = 1 - 0.62 * Math.min(1, Math.max(0, (jump ? 0 : rel.length() / dt) - 8) / 45)
        o.pixel.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / high
      })
      burst.visible = first || rain > 0.5
    },
  }
}
export type Loose = ReturnType<typeof buildLoose>
