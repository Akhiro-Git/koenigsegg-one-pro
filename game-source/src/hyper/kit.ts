/** What every part of the picture shares: the light, the wind, the noise picture and the loaders. */
import * as THREE from 'three/webgpu'
import * as TSL from 'three/tsl'
import { P } from './phone'

// The shading language is typed very strictly, which gets in the way of long formulas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any
const all = TSL as unknown as Record<string, N>
/** A value that changes over time is kept once for everything in a picture, and not once for each thing in it. A value that differs from
 *  one thing to the next has to say so with `T.each`. */
export const T: Record<string, N> = { ...all, uniform: (...a: unknown[]) => all.uniform(...a).setGroup(all.renderGroup), each: all.uniform }
const { uniform, vec2, vec3, vec4, float, positionWorld, mrt, cameraViewMatrix, texture } = T

export const BASE = P.base
/** Waits until the graphics card has done all that it was told. */
export async function drawn(renderer: THREE.WebGPURenderer) {
  const { device, gl } = renderer.backend as unknown as { device?: GPUDevice; gl?: WebGL2RenderingContext }
  if (device) return device.queue.onSubmittedWorkDone()
  const mark = gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!gl || !mark) return
  gl.flush()
  while (gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED && !gl.isContextLost()) await new Promise((go) => setTimeout(go, 2))
  gl.deleteSync(mark)
}
export const light = {
  sun: uniform(new THREE.Vector3(0, 1, 0)), sunColor: uniform(new THREE.Color(1, 1, 1)), sky: uniform(new THREE.Color(1, 1, 1)),
  time: uniform(0), wind: uniform(1), eye: uniform(new THREE.Vector3()), wet: uniform(0), snow: uniform(0), night: uniform(0),
}
const now = uniform(new THREE.Matrix4()), before = uniform(new THREE.Matrix4())
/** Call once for every picture, before it is drawn. */
export function track(camera: THREE.PerspectiveCamera, cut = false) {
  before.value.copy(now.value)
  now.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  if (cut) before.value.copy(now.value)
  light.eye.value.copy(camera.position)
}
const flat = (m: N) => { const p = m.mul(vec4(positionWorld, 1)); return p.xy.div(p.w) }
/** How far a still point has moved across the picture since the last one. */
export const still = mrt({ velocity: vec4(flat(now).sub(flat(before)), 0, 1) })

/** A tiling picture of soft noise: four different ones, from coarse to fine. */
export const noiseMap = (() => {
  const S = 256, d = new Uint8Array(S * S * 4)
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(S * S)
    for (let o = 0, n = [4, 8, 16, 64][c], a = 1; o < 4 && n <= 256; o++, n *= 2, a *= 0.5) {
      const g = Float32Array.from({ length: n * n }, rnd), k = S / n
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / k, v = y / k, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, s = f * f * (3 - 2 * f), t = h * h * (3 - 2 * h), i1 = (i + 1) % n, j1 = (j + 1) % n
        sum[y * S + x] += a * ((g[j * n + i] * (1 - s) + g[j * n + i1] * s) * (1 - t) + (g[j1 * n + i] * (1 - s) + g[j1 * n + i1] * s) * t)
      }
    }
    let lo = 1e9, hi = -1e9
    for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    for (let i = 0; i < S * S; i++) d[i * 4 + c] = ((sum[i] - lo) / (hi - lo)) * 255
  }
  const t = new THREE.DataTexture(d, S, S)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true
  t.needsUpdate = true
  return t
})()
export const noise = (p: N) => texture(noiseMap, p)

const loader = new THREE.TextureLoader()
export const jobs: Promise<unknown>[] = []
export function picture(name: string, kind: 'colour' | 'plain' = 'plain', repeat = true) {
  const t = new THREE.Texture()
  jobs.push(loader.loadAsync(`${BASE}${name}.webp`).then((l) => { t.image = l.image; t.needsUpdate = true }))
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (kind === 'colour') t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = P.slant
  return t
}
/** Turns a direction in the world into one that the renderer lights with. */
export const toView = (n: N) => cameraViewMatrix.transformDirection(n)
/** Bends an upward surface by a bump picture that is laid flat on the land. */
export const bump = (n: N, tex: N, k: N) => { const t = tex.xy.mul(2).sub(1).mul(k); return n.add(vec3(t.x, 0, t.y.negate())).normalize() }
/** Snow that lies on whatever faces up. `up` is how level it is, `n` a soft noise from 0 to 1. */
export const snowed = (c: N, up: N, n: N, most: N = 1) => T.mix(c, vec3(0.70, 0.74, 0.80), T.smoothstep(0.25, 0.7, up.add(n.sub(0.5).mul(0.5))).mul(light.snow).mul(most))
/** Rain makes earth and stone darker. */
export const damp = (c: N, k: N = 0.42) => c.mul(light.wet.mul(k).oneMinus())
export const grey = (c: N) => c.dot(vec3(0.2126, 0.7152, 0.0722))
export { vec2, float }
