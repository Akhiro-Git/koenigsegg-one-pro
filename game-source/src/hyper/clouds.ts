/**
 * Clouds with real depth. Light is followed through a layer of soft shapes high above the valley, for the whole sky, a small
 * piece in every picture. The finished sky is a round map that everything reads: the eye, the paint, the lake and the shadows.
 */
import * as THREE from 'three/webgpu'
import { light, T, type N } from './kit'
import { P } from './phone'
import type { Look } from './weather'
const { struct, outputStruct, Fn, If, Loop, Break, vec2, vec3, vec4, float, uniform, mix, smoothstep, exp, texture, texture3D, uv, positionWorld, interleavedGradientNoise, screenCoordinate, hash } = T

/** The layer: where it begins, and how thick it is. */
const LOW = 1350, THICK = 1400, RIM = 1.04, SPREAD = 26000, WIND = [7, 3.2]

/** A block of soft noise that tiles: billows, and three sizes of cells. */
function block(S = 64) {
  const d = new Uint8Array(S * S * S * 4)
  let seed = 11
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const cells = (n: number) => {
    const q = Float32Array.from({ length: n ** 3 * 3 }, rnd), out = new Float32Array(S ** 3), k = n / S
    for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) * k, v = (y + 0.5) * k, w = (z + 0.5) * k, i = Math.floor(u), j = Math.floor(v), l = Math.floor(w)
      let best = 9
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const at = (((l + a + n) % n) * n * n + ((j + b + n) % n) * n + ((i + c + n) % n)) * 3, dx = i + c + q[at] - u, dy = j + b + q[at + 1] - v, dz = l + a + q[at + 2] - w, r = dx * dx + dy * dy + dz * dz
        if (r < best) best = r
      }
      out[z * S * S + y * S + x] = 1 - Math.min(1, Math.sqrt(best))
    }
    return out
  }
  const soft = (n: number) => {
    const q = Float32Array.from({ length: n ** 3 }, rnd), k = n / S, e = (t: number) => t * t * (3 - 2 * t)
    return (x: number, y: number, z: number) => {
      const u = x * k, v = y * k, w = z * k, i = Math.floor(u), j = Math.floor(v), l = Math.floor(w), f = e(u - i), g = e(v - j), h = e(w - l), at = (a: number, b: number, c: number) => q[((l + c) % n) * n * n + ((j + b) % n) * n + ((i + a) % n)]
      const m = (c: number) => (at(0, 0, c) * (1 - f) + at(1, 0, c) * f) * (1 - g) + (at(0, 1, c) * (1 - f) + at(1, 1, c) * f) * g
      return m(0) * (1 - h) + m(1) * h
    }
  }
  const a = cells(4), b = cells(8), c = cells(16), p = [4, 8, 16, 32].map(soft)
  for (let z = 0, i = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const s = (p[0](x, y, z) * 8 + p[1](x, y, z) * 4 + p[2](x, y, z) * 2 + p[3](x, y, z)) / 15, w = a[i] * 0.625 + b[i] * 0.25 + c[i] * 0.125
    // round heads where the cells are, wisps where they are not
    const v = Math.max(0, Math.min(1, (s - (1 - w) * 0.62) / (1 - (1 - w) * 0.62)))
    d.set([Math.min(255, v * 330), a[i] * 255, b[i] * 255, c[i] * 255], i * 4)
  }
  const t = new THREE.Data3DTexture(d, S, S, S)
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
  return t
}

/** Where clouds gather: four slow, very smooth pictures. */
function lay(S = 256) {
  const d = new Float32Array(S * S * 4)
  let seed = 23
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }, e = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  for (let c = 0; c < 4; c++) {
    let lo = 9, hi = -9
    for (const [n, k] of [[4, 0.52], [9, 0.3], [19, 0.18]]) {
      const g = Float32Array.from({ length: n * n }, rnd)
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x / S) * n, v = (y / S) * n, i = Math.floor(u), j = Math.floor(v), f = e(u - i), h = e(v - j), at = (a: number, b: number) => g[((j + b) % n) * n + ((i + a) % n)]; d[(y * S + x) * 4 + c] += k * ((at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - h) + (at(0, 1) * (1 - f) + at(1, 1) * f) * h) }
    }
    for (let i = c; i < d.length; i += 4) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]) }
    for (let i = c; i < d.length; i += 4) d[i] = (d[i] - lo) / (hi - lo)
  }
  const t = new THREE.DataTexture(Uint16Array.from(d, (v) => THREE.DataUtils.toHalfFloat(v)), S, S, THREE.RGBAFormat, THREE.HalfFloatType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return t
}

/** Two pictures in one: the clouds, and how far away they are (in kilometres). */
const sheet = (n: number) => { const t = new THREE.RenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, count: 2 }); t.textures[1].format = THREE.RedFormat; for (const q of t.textures) q.wrapS = q.wrapT = THREE.ClampToEdgeWrapping; return t }
const shade = new THREE.RenderTarget(P.cloudShade, P.cloudShade, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false }), shaded = uniform(0), shadeMoved = uniform(new THREE.Vector2())
/** How much of the sun gets through the clouds to a place in the world. */
export const sunny = (p: N) => mix(1, texture(shade.texture, p.xz.sub(light.sun.xz.div(light.sun.y.max(0.08)).mul(p.y)).sub(shadeMoved).div(SPREAD).add(0.5)).level(0).r, shaded)

export function buildClouds(renderer: THREE.WebGPURenderer, size = P.clouds) {
  const big = texture3D(block()), plan = lay(), cover = uniform(0), dark = uniform(1), moved = uniform(new THREE.Vector2()), here = uniform(new THREE.Vector3()), glow = uniform(new THREE.Color()), sunlight = uniform(new THREE.Color()), hazy = uniform(new THREE.Color())
  const maps = [sheet(size), sheet(size), sheet(size)], blend = uniform(1), shiftA = uniform(new THREE.Vector3()), shiftB = uniform(new THREE.Vector3()), on = uniform(0)
  const mapA = texture(maps[0].texture), mapB = texture(maps[1].texture), farA = texture(maps[0].textures[1]), farB = texture(maps[1].textures[1])
  const remap = (v: N, a: N, b: N) => v.sub(a).div(b.sub(a)).clamp(0, 1)

  /** How much cloud there is at a place. */
  const lump = Fn(([p, fine]: N[]) => {
    const h = p.y.sub(LOW).div(THICK).toVar(), at = p.xz.sub(moved).toVar(), w = texture(plan, at.div(26000)).level(0).toVar(), w2 = texture(plan, at.div(9400).add(0.37)).level(0).toVar()
    // clouds gather in groups, with open sky between them. Some stay flat, others tower
    const much = smoothstep(cover.oneMinus(), cover.oneMinus().add(0.3), w.y.mul(0.5).add(w2.y.mul(0.5))).toVar(), high = mix(0.3, 1.0, smoothstep(0.35, 0.85, w2.x.mul(0.6).add(much.mul(0.4)))).toVar(), out = float(0).toVar()
    If(much.greaterThan(0.01).and(h.greaterThan(0)).and(h.lessThan(high)), () => {
      const shape = smoothstep(0, 0.035, h).mul(h.div(high).oneMinus().max(0).pow(0.55)), q = vec3(at.x, p.y, at.y), a = big.sample(q.mul(vec3(1, 1.05, 1)).div(7600)).level(0).toVar()
      const body = remap(a.x.mul(0.72).add(a.y.mul(0.2)).add(a.z.mul(0.13)), float(1).sub(shape.mul(much.mul(0.62).add(0.34))), float(1)).toVar()
      out.assign(body)
      If(fine.greaterThan(0.5).and(body.greaterThan(0)), () => {
        const b = big.sample(q.div(880).add(vec3(0.3, 0.1, 0.7))).level(0).toVar(), c = big.sample(q.div(230)).level(0), bits = b.y.mul(0.46).add(b.z.mul(0.30)).add(c.y.mul(0.24))
        out.assign(remap(body, mix(bits, bits.oneMinus(), smoothstep(0.02, 0.25, h)).mul(0.68), float(1)).mul(1.35).min(1).mul(b.y.mul(0.7).add(b.z.mul(0.5)).add(0.35)))
      })
    })
    return out
  })
  const lobe = (c: N, g: number) => { const k = 1 + g * g; return float((1 - g * g) / (4 * Math.PI)).div(float(k).sub(c.mul(2 * g)).pow(1.5)) }

  // ---- one dot of the round map: straight up in the middle, the horizon at its rim
  const paint = new THREE.NodeMaterial()
  const Dot = struct({ colour: 'vec4', away: 'vec4' }), painted = Fn(() => {
    const p = uv().mul(2).sub(1).mul(vec2(1, -1)).mul(RIM).toVar(), r2 = p.dot(p), d = vec3(p.x.mul(2), float(1).sub(r2), p.y.mul(2)).div(r2.add(1)).toVar(), light3 = vec3(0).toVar(), clear = float(1).toVar(), near = float(0).toVar(), sum = float(0).toVar()
    If(r2.lessThan(1.07).and(cover.greaterThan(0.01)), () => {
      const up = d.y.max(0.004), from = float(LOW).sub(here.y).div(up).toVar(), to = float(LOW + THICK).sub(here.y).div(up).min(from.add(15000)).toVar(), n = 110
      If(from.lessThan(70000), () => {
        const step = to.sub(from).div(n).toVar(), t = from.add(step.mul(interleavedGradientNoise(screenCoordinate.xy))).toVar(), c = d.dot(light.sun).toVar()
        const ahead = [lobe(c, 0.62).mul(0.62).add(lobe(c, -0.18).mul(0.38)), lobe(c, 0.32).mul(0.62).add(lobe(c, -0.1).mul(0.38)), float(1 / (4 * Math.PI))]
        Loop(n, () => {
          const q = here.add(d.mul(t)).toVar(), m = lump(q, float(1)).toVar()
          If(m.greaterThan(0.004), () => {
            // how much cloud lies between here and the sun
            const deep = float(0).toVar(), s = float(38).toVar(), a = float(0).toVar()
            Loop(5, () => { a.addAssign(s); deep.addAssign(lump(q.add(light.sun.mul(a)), a.lessThan(160).select(1, 0)).mul(s)); s.mulAssign(1.9) })
            const thick = deep.mul(0.034), h = q.y.sub(LOW).div(THICK)
            // light that was turned once, and light that was turned many times and comes out softly
            const sunGlow = ahead[0].mul(exp(thick.negate())).add(ahead[1].mul(exp(thick.mul(-0.35))).mul(0.6)).add(ahead[2].mul(exp(thick.mul(-0.09))).mul(0.55)).mul(exp(m.mul(-9)).mul(-0.45).add(1))
            const lit = sunlight.mul(sunGlow.mul(5.4)).add(glow.mul(h.mul(0.75).add(0.3)).mul(exp(m.mul(-1.2)).mul(0.5).add(0.5))).mul(dark), gone = exp(m.mul(step).mul(-0.030))
            light3.addAssign(lit.mul(clear).mul(gone.oneMinus())); near.addAssign(t.mul(clear).mul(gone.oneMinus())); sum.addAssign(clear.mul(gone.oneMinus())); clear.mulAssign(gone)
          })
          t.addAssign(step)
          If(clear.lessThan(0.012), () => { Break() })
        })
      })
    })
    const far = near.div(sum.max(1e-4)), air = exp(far.div(-26000)).mul(smoothstep(62000, 30000, far)), all = clear.oneMinus()
    // far clouds take on the colour of the air, and dissolve at the horizon
    // where there is no cloud, the distance to the lower part of the layer; it runs over softly at the edges
    const plain = float(LOW + THICK * 0.3).sub(here.y).div(d.y.max(0.03)).min(60000)
    return Dot(vec4(mix(hazy.mul(all), light3, exp(far.div(-34000))).mul(air), all.mul(air).oneMinus()), vec4(near.add(plain.mul(0.06)).div(sum.add(0.06)).div(1000)))
  })().toVar()
  paint.fragmentNode = outputStruct(painted.get('colour'), painted.get('away'))
  // ---- the shadow on the land
  const cast = new THREE.NodeMaterial()
  cast.fragmentNode = Fn(() => {
    const q = uv().sub(0.5).mul(vec2(1, -1)).mul(SPREAD), sum = float(0).toVar(), t = float(LOW).add(THICK * 0.08).toVar()
    Loop(9, () => { sum.addAssign(lump(vec3(q.x, 0, q.y).add(light.sun.div(light.sun.y.max(0.08)).mul(t)), float(0))); t.addAssign(THICK * 0.1) })
    return vec4(vec3(exp(sum.mul(-3.2)).mul(0.86).add(0.14)), 1)
  })()
  paint.depthTest = paint.depthWrite = cast.depthTest = cast.depthWrite = false
  const quad = new THREE.QuadMesh(paint), floor = new THREE.QuadMesh(cast)
  const draw = (q: THREE.QuadMesh, to: THREE.RenderTarget, box?: [number, number, number]) => {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    to.scissorTest = !!box; if (box) to.scissor.set(box[0], box[1], box[2], box[2])
    renderer.setRenderTarget(to); q.render(renderer); renderer.setRenderTarget(was); renderer.autoClear = auto; to.scissorTest = false
  }

  const TILE = Math.max(64, size / 16), ROW = size / TILE, drift = new THREE.Vector2(), at = [0, 1, 2].map(() => ({ drift: new THREE.Vector2(), eye: new THREE.Vector3() })), eye = new THREE.Vector3()
  let a = 0, b = 1, w = 2, alone = true, tile = 0, last = 0, live = false
  const was = new THREE.Vector3(), pace = new THREE.Vector3(), step = new THREE.Vector3()
  let round = 4, began = 0, hurry = false
  // a map is looked at while the next two are painted, so it is painted from where the eye will be in the middle of that time
  const begin = (cam: THREE.Vector3) => { at[w].drift.copy(drift); at[w].eye.copy(pace).multiplyScalar(Math.min(6, round * 2)).clampLength(0, 260).add(cam); at[w].eye.y = cam.y }
  const aim = () => { moved.value.copy(at[w].drift); here.value.copy(at[w].eye) }
  /**
   * The new map takes its place. `fresh` means that it is the only good one. Even then the two that are shown must be different
   * maps: when the page finds the same picture in both places while it prepares a material, it keeps only one of them for good.
   */
  const turn = (fresh: boolean) => { if (fresh) { a = w; b = (w + 1) % 3 } else if (alone) b = w; else { a = b; b = w } alone = fresh; w = 3 - a - b }
  const link = () => { mapA.value = maps[a].texture; mapB.value = maps[b].texture; farA.value = maps[a].textures[1]; farB.value = maps[b].textures[1] }

  /** The clouds in a direction: their light, and in w how much of the sky shines through. */
  const sample = (d: N) => {
    // each map was painted from another place. What is seen in this direction now lay in a slightly different one from there: how
    // different depends on how far away the cloud is, so that is looked up in the map itself, and once more from the better place
    const e = vec3(d.x, d.y.max(-0.02), d.z), on2 = (q: N) => { const n = q.normalize(); return n.xz.div(n.y.add(1).max(0.5)).div(RIM).mul(0.5).add(0.5) }
    const get = (map: N, away: N, shift: N) => {
      let q: N = e.mul(float(LOW + THICK * 0.3).div(d.y.max(0.03)).min(60000)).add(shift)
      for (let k = 0; k < 3; k++) q = e.mul(q.normalize().mul(away.sample(on2(q)).level(0).r.mul(1000)).sub(shift).length()).add(shift)
      return map.sample(on2(q)).level(0)
    }
    return mix(vec4(0, 0, 0, 1), mix(get(mapA, farA, shiftA), get(mapB, farB, shiftB), blend), on.mul(smoothstep(-0.012, 0.012, d.y)))
  }
  void positionWorld; void hash
  return {
    sample, shade: shade.texture,
    /** Another weather: draws the whole sky at once. */
    async set(l: Look, cam: THREE.Vector3) {
      cover.value = l.cloud; dark.value = l.night > 0.9 ? 0.4 : 1; live = l.cloud > 0.01; on.value = live ? 1 : 0; shaded.value = live ? (l.night > 0.9 ? 0.5 : 1) : 0
      sunlight.value.setRGB(l.sun[0], l.sun[1], l.sun[2]); glow.value.setRGB(l.sky[0] / Math.PI, l.sky[1] / Math.PI, l.sky[2] / Math.PI).multiplyScalar(1.35)
      const g = (l.sky[0] + l.sky[1] + l.sky[2]) / 3 / Math.PI; hazy.value.copy(glow.value).multiplyScalar(0.55).add(new THREE.Color(g, g, g).multiplyScalar(0.6)).add(new THREE.Color(l.sun[0], l.sun[1], l.sun[2]).multiplyScalar(0.028))
      if (!live) return
      pace.set(0, 0, 0); was.copy(cam); begin(cam); aim(); shadeAt.copy(drift); shadeMoved.value.set(0, 0); draw(floor, shade)
      for (let k = 0; k < ROW * ROW; k++) { draw(quad, maps[w], [(k % ROW) * TILE, Math.floor(k / ROW) * TILE, TILE]); if (k % 32 === 31) await (renderer.backend as unknown as { device: GPUDevice }).device.queue.onSubmittedWorkDone() }
      turn(true); tile = 0; blend.value = 0; link(); this.move(cam)
    },
    move(cam: THREE.Vector3) {
      for (const [k, s] of [[a, shiftA], [b, shiftB]] as const) s.value.set(cam.x - at[k].eye.x - (drift.x - at[k].drift.x), cam.y - at[k].eye.y, cam.z - at[k].eye.z - (drift.y - at[k].drift.y))
    },
    /** One more piece of the next sky. */
    update(cam: THREE.Vector3) {
      const t = light.time.value as number, dt = Math.min(0.1, Math.max(0, t - last)); last = t
      if (!live) return
      drift.x += WIND[0] * dt; drift.y += WIND[1] * dt; eye.copy(cam)
      step.copy(eye).sub(was); was.copy(eye)
      // after a jump to another place the sky is painted again in a moment
      if (step.lengthSq() > 900) { pace.set(0, 0, 0); if (eye.distanceTo(at[b].eye) > 400) { hurry = true; tile = 0 } } else if (dt > 0) pace.lerp(step.divideScalar(dt), Math.min(1, dt * 1.5))
      for (let k = hurry ? 16 : 1; k > 0; k--) {
        if (!tile) { begin(eye); began = t }
        aim()
        draw(quad, maps[w], [(tile % ROW) * TILE, Math.floor(tile / ROW) * TILE, TILE])
        tile++
        if (tile < ROW * ROW) continue
        draw(floor, shade); shadeAt.copy(at[w].drift); round = Math.min(8, Math.max(0.5, t - began)); turn(hurry)
        tile = 0; hurry = false; link(); break
      }
      blend.value = alone ? 0 : tile / (ROW * ROW)
      shadeMoved.value.copy(drift).sub(shadeAt)
      this.move(eye)
    },
  }
}
const shadeAt = new THREE.Vector2()
