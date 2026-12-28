/** Fewer, larger pieces: every piece costs the processor some time in every picture, however small it is. */
import * as THREE from 'three/webgpu'

/** Puts shapes into one. `at` holds the place of each one, if it is not already where it belongs. */
export function join(list: THREE.BufferGeometry[], names: string[], at?: THREE.Matrix4[]) {
  const g = new THREE.BufferGeometry(), count = list.reduce((n, q) => n + q.attributes.position.count, 0), flat = new THREE.Matrix3(), v = new THREE.Vector3()
  for (const name of names) {
    const w = list[0].attributes[name].itemSize, out = new Float32Array(count * w)
    let k = 0
    list.forEach((q, i) => {
      const a = q.attributes[name]
      if (at && (name === 'position' || name === 'normal')) {
        flat.getNormalMatrix(at[i])
        for (let j = 0; j < a.count; j++) { v.fromBufferAttribute(a, j); if (name === 'position') v.applyMatrix4(at[i]); else v.applyNormalMatrix(flat); v.toArray(out, k); k += 3 }
      } else for (let j = 0; j < a.count; j++) for (let c = 0; c < w; c++) out[k++] = a.getComponent(j, c)
    })
    g.setAttribute(name, new THREE.BufferAttribute(out, w))
  }
  const index = new Uint32Array(list.reduce((n, q) => n + (q.index ?? q.attributes.position).count, 0))
  let k = 0, from = 0
  for (const q of list) { const n = q.attributes.position.count, ix = q.index?.array; for (let j = 0; j < (ix?.length ?? n); j++) index[k++] = from + (ix ? ix[j] : j); from += n }
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}
/** Sorts pieces into squares of land of this size. */
export function squares<X extends { geometry: THREE.BufferGeometry; matrixWorld: THREE.Matrix4 }>(list: X[], size: number) {
  const all = new Map<string, X[]>(), c = new THREE.Vector3()
  for (const o of list) {
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    c.copy(o.geometry.boundingSphere!.center).applyMatrix4(o.matrixWorld)
    const k = `${Math.floor(c.x / size)} ${Math.floor(c.z / size)}`, l = all.get(k)
    if (l) l.push(o); else all.set(k, [o])
  }
  return [...all.values()]
}
