import * as THREE from 'three'

export type Part = { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }
/** Hands out the models of the street file by name, with their size and place worked into the points. */
export function openKit(kit: THREE.Object3D) {
  const cache = new Map<string, Part[]>()
  return (name: string) => {
    const had = cache.get(name)
    if (had) return had
    const root = kit.getObjectByName(name)
    if (!root) throw new Error(`The street file has no ${name}`)
    const out: Part[] = []
    root.updateWorldMatrix(true, true)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const g = new THREE.BufferGeometry(), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld)
      for (const [key, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
        const a = o.geometry.getAttribute(key), to = new Float32Array(a.count * size)
        for (let i = 0; i < a.count; i++) {
          if (size === 2) { to[i * 2] = a.getX(i); to[i * 2 + 1] = a.getY(i); continue }
          v.fromBufferAttribute(a, i)
          if (key === 'position') v.applyMatrix4(o.matrixWorld)
          else v.applyMatrix3(nm).normalize()
          v.toArray(to, i * 3)
        }
        g.setAttribute(key, new THREE.BufferAttribute(to, size))
      }
      g.setIndex(o.geometry.index)
      out.push({ geometry: g, material: o.material as THREE.MeshStandardMaterial })
    })
    cache.set(name, out)
    return out
  }
}
export type Kit = ReturnType<typeof openKit>

/** Shared by everything outside: how dark it is, how wet, and how much snow lies. Each runs from 0 to 1. */
export const mood = { uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 } }
/** Adds to a material's shader, after whatever was added before. */
export function patch(m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  const before = m.onBeforeCompile, was = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); f(s) }
  m.customProgramCacheKey = () => `${was}|${key}`
  m.needsUpdate = true
}
