/** Lets the graphics card sort out, before every picture, which of many small plants are there and in view. Only those are drawn. */
import * as THREE from 'three/webgpu'
import { T, type N } from './kit'
const { Fn, If, instanceIndex, uint, vec4, storage, instancedArray, atomicAdd, atomicStore, uniform } = T

const view = uniform(new THREE.Matrix4()), work: N[] = []
/** Could something about this large at (x, y, z) be in the picture? */
export const inView = (x: N, y: N, z: N, size: number): N => {
  const c = view.mul(vec4(x, y, z, 1)).toVar(), room = c.w.abs().add(size * 2.4)
  return c.w.greaterThan(-size).and(c.x.abs().lessThan(room)).and(c.y.abs().lessThan(room))
}
/** `keep` says whether plant number i is needed. Gives back the number of the plant that is being drawn. */
export function thin(g: THREE.InstancedBufferGeometry, most: number, keep: (i: N) => N): N {
  const args = new THREE.IndirectStorageBufferAttribute(new Uint32Array([g.index!.count, 0, 0, 0, 0]), 5), draw = storage(args, 'uint').toAtomic(), list = instancedArray(most, 'uint')
  g.setIndirect(args); g.instanceCount = most
  work.push(Fn(() => { atomicStore(draw.element(uint(1)), uint(0)) })().compute(1))
  work.push(Fn(() => { const i = instanceIndex; If(keep(i), () => { const k = atomicAdd(draw.element(uint(1)), uint(1)); list.element(k).assign(i) }) })().compute(most))
  return list.element(instanceIndex).toVar()
}
/** Call before the picture is drawn, once everything has been told where the camera is. */
export function sortOut(renderer: THREE.WebGPURenderer, cam: THREE.PerspectiveCamera) {
  view.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  renderer.compute(work)
}
