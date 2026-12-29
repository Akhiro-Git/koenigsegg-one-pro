/** Everything that happens to the picture after the world has been drawn. */
import * as THREE from 'three/webgpu'
import { ssgi } from 'three/addons/tsl/display/SSGINode.js'
// @ts-expect-error plain JavaScript
import { taau } from './taau.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { light, noise, T, type N } from './kit'
import { fire, FLASH, HUE } from './flame'
import { lens } from './lens'
import { ANY, LAMPS, NEAR, TAIL } from './lamps'
import type { Loose } from './loose'
import { P } from './phone'
import { mirrored } from './probe'
import type { Look } from './weather'
import { LAKE } from './world'
const { pass, mrt, output, normalView, diffuseColor, velocity, packNormalToRGB, unpackRGBToNormal, sample, vec3, vec4, float, uv, uniform, getViewPosition, cameraProjectionMatrixInverse, mix, exp, rtt, convertToTexture, smoothstep, screenUV, time, rand, renderOutput, Fn, If, Loop, Break, vec2, select } = T

/** Where the nearest cars stand: the ground under them sees less of the sky. */
export const FEET = Array.from({ length: 5 }, () => ({ a: uniform(new THREE.Vector4(0, 0, 0, 1)), b: uniform(new THREE.Vector4(1, 1, 0, 0)) }))
const WIDE = 0.7
/** How much crisper our own car is drawn, from 0 to 1. Much more than this shows a grid on the paint. */
const CRISP = 0.5
/** Where our own car stood in the picture before. */
export const LEFT = { a: uniform(new THREE.Vector4(0, 0, 0, 1)), b: uniform(new THREE.Vector4(1, 1, 0, 0)) }
/** How far a place on the ground is from under a car, and whether it is ground at all. */
const beside = (w: N, { a, b }: typeof LEFT) => { const d = w.xz.sub(a.xy), x = d.x.mul(a.w).sub(d.y.mul(a.z)).abs().sub(b.x), z = d.x.mul(a.z).add(d.y.mul(a.w)).abs().sub(b.y); return { out: x.max(0).mul(x.max(0)).add(z.max(0).mul(z.max(0))).sqrt(), low: smoothstep(0.35, 0.1, w.y.sub(b.z).abs()).mul(b.w) } }
const under = (w: N, feet = FEET) => feet.reduce((all: N, f) => {
  const { out, low } = beside(w, f), dark = mix(1, 0.32, exp(out.mul(-3.4)).mul(low))
  // our own car also has a wide, soft shade, in place of the one that is worked out from the picture and lags behind
  return all.mul(f === FEET[0] || f === LEFT ? dark.mul(mix(1, WIDE, exp(out.mul(-1.1)).mul(low))) : dark)
}, float(1))
export type Air = { near: THREE.Vector3; colour: THREE.Color }
export function buildPost(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sky: (d: N) => N, loose: Loose, o: { scale?: number; gi?: boolean; taa?: boolean } = {}) {
  const { scale = 0.67, gi = P.bounce, taa = true } = o
  // where nothing was drawn there is only sky. Some phones count the depth the other way round
  const none = (d: N) => (renderer.reversedDepthBuffer ? d.lessThanEqual(0) : d.greaterThanEqual(1)), some = (d: N) => none(d).not()
  const p = pass(scene, camera)
  p.setResolutionScale(scale)
  p.setMRT(mrt({ output, normal: packNormalToRGB(normalView), albedo: vec4(diffuseColor.rgb, 1), velocity: vec4(velocity, 0, 1) }))
  for (const k of ['normal', 'albedo']) p.getTexture(k).type = THREE.UnsignedByteType
  const beauty = p.getTextureNode('output'), depth = p.getTextureNode('depth'), packed = p.getTextureNode('normal'), albedo = p.getTextureNode('albedo'), speed = p.getTextureNode('velocity')
  // on a sheet as fine as the screen, because drops are thin
  loose.link(p.getTexture('depth'), none)
  const air2 = pass(loose.scene, camera, { depthBuffer: false }), floating = air2.getTextureNode('output')
  const normal = sample((q: N) => unpackRGBToNormal(packed.sample(q)))
  const world = uniform(new THREE.Matrix4()), inverse = uniform(new THREE.Matrix4()), haze = uniform(1), murk = uniform(0), fog = uniform(new THREE.Color()), veil = uniform(0), inverseWorld = uniform(new THREE.Matrix4()), project = uniform(new THREE.Matrix4())
  let lit: N = beauty.rgb, node: N = null
  if (gi) {
    node = ssgi(beauty as never, depth, normal, camera)
    node.sliceCount.value = 1; node.stepCount.value = 12; node.radius.value = 9; node.giIntensity.value = 3.2; node.aoIntensity.value = 1.25; node.thickness.value = 0.6
    node.resolutionScale = 0.5
    // far away the depth is too coarse for this, and the shading would flicker
    // polished paint keeps its reflections: only what lies under them is shaded
    const matt = T.step(0.3, albedo.a)
    const off = getViewPosition(uv(), depth.r, inverse).z.negate(), close = smoothstep(420, 120, off), mine = beside(light.eye.add(world.mul(vec4(getViewPosition(uv(), depth.r, inverse), 0)).xyz), FEET[0]), ao = mix(1, node.getAONode().r, close.mul(mix(0.3, 1, matt)).mul(smoothstep(3.2, 0.9, mine.out).mul(mine.low).mul(matt).oneMinus())), bounce = node.getGINode().rgb.mul(close).mul(mix(0.35, 1, matt))
    lit = beauty.rgb.mul(mix(float(0.12), 1, ao)).add(albedo.rgb.mul(bounce))
  }
  // air: far things take on the colour of the sky behind them, bluer first
  const air = Fn(() => {
    const d = depth.r, v = getViewPosition(uv(), d, inverse).toVar(), w = world.mul(vec4(v, 0)).xyz.toVar(), far = w.length().toVar(), dir = w.div(far).toVar(), y = light.eye.y.add(w.y.mul(0.5)).max(0)
    const thick = exp(y.div(-420)).mul(haze), k = exp(vec3(0.000062, 0.000105, 0.000205).mul(-1).mul(far).mul(thick))
    const ahead = dir.dot(light.sun).max(0), level = vec3(dir.x, dir.y.max(0.02).mul(0.35).add(0.03), dir.z).normalize()
    const clear = sky(level), glow = mix(clear, vec3(clear.dot(vec3(0.25, 0.55, 0.2))).mul(vec3(0.97, 1, 1.06)), 0.45).mul(0.92).add(light.sunColor.mul(ahead.pow(6).mul(0.035).add(ahead.pow(40).mul(0.05))))
    const n = world.mul(vec4(normal.sample(uv()).xyz, 0)).xyz.normalize().toVar(), matt = T.step(0.3, albedo.a), place = light.eye.add(w), seen = lit.mul(mix(1, under(place), matt)).toVar()
    // the lamps of the cars, laid over everything they reach
    If(light.night.greaterThan(0.3).and(some(d)), () => {
      const glow = vec3(0).toVar()
      for (const { a, b } of LAMPS) {
        const to = a.xyz.sub(place), l2 = to.dot(to).add(0.6), l = to.div(l2.sqrt()), c = l.negate().dot(b.xyz), cut = smoothstep(0.05, -0.005, l.negate().y.sub(b.y)).mul(0.88).add(0.12)
        const beam = smoothstep(0.86, 0.985, c).mul(0.35).add(smoothstep(0.955, 0.998, c).mul(0.9)).mul(cut)
        glow.addAssign(vec3(1, 0.94, 0.83).mul(beam.mul(b.w).div(l2)).mul(n.dot(l).max(0).mul(0.75).add(0.25)))
      }
      // the light at the back is a bar, so what it lays on the road has no hard middle
      const off = place.sub(TAIL.a.xyz), rear = TAIL.a.xyz.add(TAIL.c.mul(off.dot(TAIL.c).clamp(-0.6, 0.6))).sub(place), r2 = rear.dot(rear).add(0.7)
      glow.addAssign(vec3(1, 0.022, 0.012).mul(TAIL.a.w.div(r2)).mul(n.dot(rear.div(r2.sqrt())).max(0)).mul(smoothstep(-0.05, 0.9, rear.dot(TAIL.b)).mul(0.36)))
      seen.addAssign(glow.min(60).mul(albedo.rgb.max(0.012)).div(Math.PI).mul(light.night))
    })
    // street lights and the like
    If(ANY.greaterThan(0.5).and(some(d)).and(far.lessThan(260)), () => {
      const shine = vec3(0).toVar()
      for (const { a, b } of NEAR) {
        const to = a.xyz.sub(place), l2 = to.dot(to).add(0.15), l = to.div(l2.sqrt()), edge = l2.div(a.w.mul(a.w)).oneMinus().max(0)
        shine.addAssign(b.rgb.mul(edge.mul(edge).div(l2)).mul(mix(1, smoothstep(0.12, 0.8, l.y), b.w)).mul(n.dot(l).max(0).mul(0.82).add(0.18)))
      }
      seen.addAssign(shine.min(60).mul(albedo.rgb.max(0.012)).div(Math.PI))
    })
    // a sudden flame lights what is near it
    If(FLASH.w.greaterThan(0.01).and(far.lessThan(40)), () => { const to = FLASH.xyz.sub(place), l2 = to.dot(to).add(0.12); seen.addAssign(HUE.mul(FLASH.w).div(l2).mul(n.dot(to.div(l2.sqrt())).max(0).mul(0.8).add(0.2)).mul(albedo.rgb.max(0.02))) })
    // standing water mirrors what is on the screen, and the surroundings where the screen ends
    const soak = albedo.a.oneMinus().mul(2).mul(matt).toVar()
    If(soak.greaterThan(0.04).and(far.lessThan(160)).and(some(d)), () => {
      const shake = rand(uv().add(time.fract())).sub(0.5), rough = soak.oneMinus().mul(0.10).add(0.012), m = mix(n, vec3(0, 1, 0), soak.mul(0.55).add(0.4)).add(vec3(shake.mul(rough), 0, rand(uv().add(time.fract().add(0.37))).sub(0.5).mul(rough))).normalize(), out = dir.reflect(m).toVar()
      out.y.assign(out.y.abs().max(0.01))
      const step = inverseWorld.mul(vec4(out, 0)).xyz.toVar(), t = far.mul(0.012).add(0.12).toVar(), found = vec3(0).toVar(), hit = float(0).toVar()
      Loop(P.steps, () => {
        const q = v.add(step.mul(t.mul(shake.mul(0.2).add(1)))).toVar(), s = project.mul(vec4(q, 1)).toVar(), at = s.xy.div(s.w).mul(vec2(0.5, -0.5)).add(0.5).toVar()
        If(at.x.lessThan(0).or(at.x.greaterThan(1)).or(at.y.lessThan(0)).or(at.y.greaterThan(1)).or(s.w.lessThan(0.05)), () => { Break() })
        const z = getViewPosition(at, depth.sample(at).level(0).r, inverse).z.toVar(), deep = z.sub(q.z)
        If(deep.greaterThan(0).and(deep.lessThan(t.mul(0.45).add(0.35))), () => { found.assign(beauty.sample(at).level(0).rgb); hit.assign(smoothstep(0, 0.06, at.x).mul(smoothstep(1, 0.94, at.x)).mul(smoothstep(0, 0.05, at.y))); Break() })
        t.mulAssign(1.3)
      })
      const wide = mirrored(out, soak.oneMinus().mul(2.5).add(1)), bright = mix(wide, found, hit).min(30), fresnel = dir.negate().dot(m).max(0).oneMinus().pow(5).mul(0.95).add(0.03)
      seen.assign(mix(seen, bright, fresnel.mul(soak).mul(smoothstep(160, 90, far))))
    })
    const mist = exp(far.negate().mul(murk).mul(exp(y.div(-160)))).oneMinus(), grey = fog.mul(ahead.pow(4).mul(0.35).add(1))
    const c: N = seen.mul(k).add(glow.mul(k.oneMinus())).toVar()
    // in the morning thin mist lies over the lake and drifts to the shore
    const through = float(1).toVar()
    If(veil.greaterThan(0.01), () => {
      const HIGH = 24, dy = select(dir.y.abs().lessThan(0.0004), float(0.0004), dir.y), t1 = light.eye.y.negate().sub(2).div(dy), t2 = float(HIGH).sub(light.eye.y).div(dy), from = t1.min(t2).max(0).toVar(), to = t1.max(t2).min(none(d).select(2400, far.min(2400))).toVar()
      If(to.greaterThan(from), () => {
        const sum = float(0).toVar(), shake = rand(uv().add(time.fract().add(0.61))), N0 = 9
        Loop(N0, ({ i }: { i: N }) => {
          const a = float(i).add(shake).div(N0), t = from.add(to.sub(from).mul(a.mul(a))), q = light.eye.add(dir.mul(t)), e = vec2(q.x.sub(LAKE.x).div(LAKE.wide), q.z.sub(LAKE.z).div(LAKE.long)).length()
          const soft = noise(q.xz.div(330).add(vec2(light.time.mul(0.0011), light.time.mul(0.0007)))).level(0).x, wisp = noise(q.xz.div(vec2(74, 96)).add(vec2(light.time.mul(0.0052), q.y.mul(0.016)))).level(0).y
          const there = smoothstep(1.75, 0.75, e).mul(0.96).add(0.04), body = smoothstep(0.34, 0.72, soft.mul(0.5).add(wisp.mul(0.5)))
          sum.addAssign(exp(q.y.max(0).div(-6.5)).mul(there).mul(body).mul(a.mul(2)).mul(to.sub(from)).div(N0))
        })
        through.assign(exp(sum.mul(-0.021).mul(veil)))
      })
    })
    const milk = light.sky.mul(0.30).add(light.sunColor.mul(ahead.pow(3).mul(0.10).add(ahead.pow(24).mul(0.16)).add(0.028)))
    c.assign(c.mul(through).add(milk.mul(through.oneMinus())))
    return vec4(mix(none(d).select(beauty.rgb.mul(through).add(milk.mul(through.oneMinus())), c), grey, none(d).select(murk.mul(95).min(1).mul(smoothstep(0.75, 0.0, dir.y).mul(0.9).add(murk.mul(80).min(0.98))).min(1), mist)).min(60), 1)
  })()
  const low = rtt(air, null, null, { resolutionScale: scale })
  const sharp: N = taa ? taau(low, depth, speed, camera) : low
  if (taa) {
    sharp.currentFrameWeight = 0.06
    // The dark ground under the car moves with the car and not with the road. Without this the road would keep the old darkness for
    // a while, and the strip that has just come out from under the car would look pale next to it. That strip starts afresh.
    sharp.relight = (at: N, d: N) => { const place = light.eye.add(world.mul(vec4(getViewPosition(at, d, inverse), 0)).xyz); { const { out, low } = beside(place, LEFT); return vec2(under(place, [FEET[0]]).div(under(place, [LEFT])).clamp(0.2, 5), T.step(out, 0.15).mul(low)) } }
  }
  const full = convertToTexture(sharp), shine = bloom(full, 0.10, 0.75, 0)
  const aspect = uniform(1.78), exposure = uniform(0.64), at = new THREE.Vector3()
  // the soft glow round the light bar: worked out from how near each line of sight passes to it, so it has no edge and no grain
  const halo = Fn(([q]: N[]) => {
    const way = world.mul(vec4(getViewPosition(q, float(0.5), inverse), 0)).xyz.normalize(), mid = TAIL.a.xyz.add(TAIL.b.mul(0.15)).sub(light.eye), away = mid.length(), facing = smoothstep(0.02, 0.55, mid.div(away).dot(TAIL.b)), sum = vec3(0).toVar()
    If(facing.greaterThan(0).and(mid.dot(way).greaterThan(0)).and(away.lessThan(140)), () => {
      const m = mid.sub(way.mul(mid.dot(way))), a = TAIL.c.sub(way.mul(TAIL.c.dot(way))), s = m.dot(a).negate().div(a.dot(a).max(1e-4)).clamp(-0.52, 0.52), d2 = m.add(a.mul(s)).toVar(), r2 = d2.dot(d2)
      // hidden behind something, it does not glow
      const open = float(0).toVar()
      for (const x of [-0.4, 0, 0.4]) { const p = inverseWorld.mul(vec4(mid.add(TAIL.c.mul(x)), 0)).xyz, e = project.mul(vec4(p, 1)), g = e.xy.div(e.w).mul(vec2(0.5, -0.5)).add(0.5), z = depth.sample(g).level(0).r; open.addAssign(none(z).select(1, smoothstep(-0.9, -0.5, getViewPosition(g, z, inverse).length().sub(p.length()))).div(3)) }
      const k = TAIL.a.w.mul(facing).mul(open)
      sum.assign(vec3(1, 0.012, 0.006).mul(exp(r2.mul(-420)).mul(0.03).add(exp(r2.mul(-34)).mul(0.008)).add(float(0.006).div(r2.mul(14).add(1).pow(1.6)))).mul(k))
    })
    return sum
  })
  const end = Fn(() => {
    const here = uv(), wet = lens(here, aspect).toVar(), q = wet.xy, one = full.sample(q).rgb.toVar()
    // inside a drop the picture is small and a little out of focus
    If(wet.w.greaterThan(0.02), () => { for (const [x, y] of [[1, 0.4], [-0.4, 1], [-1, -0.4], [0.4, -1]]) one.addAssign(full.sample(q.add(vec2(x, y).mul(wet.w.mul(0.006)))).rgb); one.divAssign(5) })
    // our car is drawn a touch crisper (FidelityFX RCAS, by AMD, MIT): what differs from its neighbours differs a little more, but never leaves their range
    const mid = FEET[0].a.xy.sub(light.eye.xz), to = vec3(mid.x, FEET[0].b.z.add(0.6).sub(light.eye.y), mid.y), line = world.mul(vec4(getViewPosition(q, float(0.5), inverse), 0)).xyz.normalize(), on = smoothstep(3.1, 2.2, to.sub(line.mul(to.dot(line))).length()).mul(smoothstep(1.6, 2.6, to.length())).mul(smoothstep(60, 40, to.length())).mul(CRISP).toVar()
    If(on.greaterThan(0.01).and(wet.w.lessThan(0.02)), () => {
      const dot1 = vec2(1).div(vec2(full.size())), tame = (v: N) => v.div(v.dot(vec3(0.2126, 0.7152, 0.0722)).add(1)), four = [[0, -1], [-1, 0], [1, 0], [0, 1]].map(([x, y]) => tame(full.sample(q.add(vec2(x, y).mul(dot1))).rgb).toVar()), e = tame(one).toVar()
      const low4 = four.reduce((m, v) => m.min(v)).toVar(), top4 = four.reduce((m, v) => m.max(v)).min(0.999).toVar()
      const lobe3 = low4.div(top4.mul(4).max(1e-4)).negate().max(top4.oneMinus().div(low4.mul(4).sub(4).min(-1e-4))), lobe = lobe3.x.max(lobe3.y).max(lobe3.z).min(0).max(-0.1875).mul(on).toVar()
      const out = four.reduce((m, v) => m.add(v)).mul(lobe).add(e).div(lobe.mul(4).add(1)).max(0).toVar()
      one.assign(out.div(out.dot(vec3(0.2126, 0.7152, 0.0722)).oneMinus().max(0.004)))
    })
    const c = one.add((shine as N).sample(q).rgb.mul(0.16)).mul(exposure).mul(wet.z).toVar()
    // whatever floats in the air was drawn on its own sheet
    { const l = floating.sample(q); c.assign(c.mul(l.a.oneMinus()).add(l.rgb.mul(exposure))) }
    { const ray = getViewPosition(q, float(0.5), inverse), z0 = depth.sample(q).level(0).r; c.addAssign(fire(world.mul(vec4(ray, 0)).xyz.normalize(), some(z0).select(getViewPosition(q, z0, inverse).length(), 9999))) }
    c.addAssign(halo(q).mul(exposure))
    const v = smoothstep(1.1, 0.25, here.sub(0.5).length()).mul(0.22).add(0.78)
    return vec4(c.mul(v), 1)
  })()
  const pipeline = new THREE.RenderPipeline(renderer)
  pipeline.outputColorTransform = false
  const graded = renderOutput(end, THREE.AgXToneMapping, THREE.SRGBColorSpace)
  // AgX is flat by itself, so it gets some of its strength back
  pipeline.outputNode = Fn(() => {
    const c = graded.rgb.toVar(), l = c.dot(vec3(0.2126, 0.7152, 0.0722)), s = mix(vec3(l), c, 1.24).clamp(0, 1), k = s.mul(s).mul(s.mul(-2).add(3))
    return vec4(mix(s, k, 0.36).add(rand(uv().add(time.fract())).sub(0.5).mul(0.018)), 1)
  })()
  void cameraProjectionMatrixInverse; void screenUV
  return {
    pipeline, gi: node,  exposure, haze, pass: p,
    sharpen(k: number) { p.setResolutionScale(k); low.setResolutionScale(k); low.textureNeedsUpdate = true },
    /** Forgets the pictures before this one, after a jump to another place. */
    forget() { if (taa) sharp.forget = true },
    air(l: Look) { murk.value = l.mist; veil.value = l.veil; fog.value.setRGB(l.fog[0] / Math.PI, l.fog[1] / Math.PI, l.fog[2] / Math.PI) },
    /** Tells the picture where the lamps of the nearest cars are. */
    lamps(car: THREE.Object3D, others: { g: THREE.Object3D; m: { size: number[] } }[], cam: THREE.Camera, tail: number, cover = 0) {
      const near = others.filter((o) => o.g.visible && o.g.position.distanceToSquared(cam.position) < 160 ** 2).sort((a, b) => a.g.position.distanceToSquared(cam.position) - b.g.position.distanceToSquared(cam.position))
      LAMPS.forEach(({ a, b }, i) => {
        const o = i ? near[i - 1]?.g : car
        if (!o) { b.value.w = 0; return }
        const long = i ? near[i - 1].m.size[2] / 2 : 2.05
        at.set(0, 0.66, long).applyQuaternion(o.quaternion).add(o.position); a.value.set(at.x, at.y, at.z, 1)
        at.set(0, -0.035, 1).normalize().applyQuaternion(o.quaternion); b.value.set(at.x, at.y, at.z, i ? 900 : 2600)
        // the open cover keeps the lamps of whoever waits behind off the engine
        if (i && cover) { at.set(0, 0, 1).applyQuaternion(car.quaternion); if (o.position.distanceTo(car.position) < 40 && (o.position.x - car.position.x) * at.x + (o.position.z - car.position.z) * at.z < 0) b.value.w *= 1 - 0.94 * cover }
      })
      at.set(0, 0.73, -2.2).applyQuaternion(car.quaternion).add(car.position); TAIL.a.value.set(at.x, at.y, at.z, 0.3 + tail * tail * 2.4)
      TAIL.b.value.set(0, 0, 1).applyQuaternion(car.quaternion); TAIL.c.value.set(1, 0, 0).applyQuaternion(car.quaternion)
    },
    render() { world.value.copy(camera.matrixWorld); inverse.value.copy(camera.projectionMatrixInverse); project.value.copy(camera.projectionMatrix); inverseWorld.value.copy(camera.matrixWorldInverse)
      aspect.value = camera.aspect
      // a flame lights the road for a moment only, so the past counts for less then
      if (taa) sharp.haste.value = (FLASH.value as THREE.Vector4).w > 0.01 ? 1.5 : 0.25
      pipeline.render() },
  }
}
