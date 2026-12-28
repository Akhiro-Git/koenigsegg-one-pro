/** Lets the graphics card sort out, before every picture, which of many small plants are there and in view. Only those are drawn. */
import * as THREE from 'three/webgpu'
import { T, type N } from './kit'
import { GL } from './level'
const { Fn, If, attribute, instanceIndex, uint, vec4, storage, instancedArray, atomicAdd, atomicStore, uniform } = T

const view = uniform(new THREE.Matrix4()), work: N[] = []
/** Could something about this large at (x, y, z) be in the picture? */
export const inView = (x: N, y: N, z: N, size: number): N => {
  const c = view.mul(vec4(x, y, z, 1)).toVar(), room = c.w.abs().add(size * 2.4)
  return c.w.greaterThan(-size).and(c.x.abs().lessThan(room)).and(c.y.abs().lessThan(room))
}
/** The squares that the plants stand in: how many along a side, how large, and between which distances from the camera they grow. */
type Grid = { n: number; cell: number; from: number; to: number }
const lists: { g: THREE.InstancedBufferGeometry; who: THREE.InstancedBufferAttribute; o: Grid }[] = [], ahead = new THREE.Vector3()
/** Without WebGPU the graphics card can't sort. The processor then picks the squares that lie in front of the camera. */
function pick(cam: THREE.PerspectiveCamera) {
  cam.getWorldDirection(ahead)
  const flat = Math.hypot(ahead.x, ahead.z) || 1, fx = ahead.x / flat, fz = ahead.z / flat, { x, z } = cam.position
  // looking steeply down or up, more of what lies beside is in the picture
  const wide = Math.tan(Math.min(1.45, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.aspect)) / Math.max(0.35, flat) + 0.06))
  for (const { g, who, o } of lists) {
    const list = who.array as Uint32Array, half = o.n / 2, cx = Math.floor(x / o.cell), cz = Math.floor(z / o.cell), near = Math.max(0, o.from - 3 - o.cell) ** 2, far = (o.to + o.cell) ** 2, room = 1.2 + o.cell * 1.5
    let k = 0
    for (let j = 0; j < o.n; j++) {
      const dz = (j - half + cz + 0.5) * o.cell - z
      for (let i = 0; i < o.n; i++) {
        const dx = (i - half + cx + 0.5) * o.cell - x, d = dx * dx + dz * dz
        if (d < near || d > far) continue
        const front = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx)
        if (front > -room && side < Math.max(0, front) * wide + room * 1.6) list[k++] = j * o.n + i
      }
    }
    g.instanceCount = k; who.clearUpdateRanges(); who.addUpdateRange(0, k); who.needsUpdate = true
  }
}
/** `keep` says whether plant number i is needed. Gives back the number of the plant that is being drawn. */
export function thin(g: THREE.InstancedBufferGeometry, o: Grid, keep: (i: N) => N): N {
  const most = o.n * o.n
  if (GL) {
    const who = new THREE.InstancedBufferAttribute(new Uint32Array(most), 1); who.setUsage(THREE.DynamicDrawUsage); who.gpuType = THREE.IntType
    g.setAttribute('aWho', who); lists.push({ g, who, o })
    return attribute('aWho', 'uint').toVar()
  }
  const args = new THREE.IndirectStorageBufferAttribute(new Uint32Array([g.index!.count, 0, 0, 0, 0]), 5), draw = storage(args, 'uint').toAtomic(), list = instancedArray(most, 'uint')
  g.setIndirect(args); g.instanceCount = most
  work.push(Fn(() => { atomicStore(draw.element(uint(1)), uint(0)) })().compute(1))
  work.push(Fn(() => { const i = instanceIndex; If(keep(i), () => { const k = atomicAdd(draw.element(uint(1)), uint(1)); list.element(k).assign(i) }) })().compute(most))
  return list.element(instanceIndex).toVar()
}
/** Call before the picture is drawn, once everything has been told where the camera is. */
export function sortOut(renderer: THREE.WebGPURenderer, cam: THREE.PerspectiveCamera) {
  if (GL) { pick(cam); return }
  view.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  renderer.compute(work)
}
