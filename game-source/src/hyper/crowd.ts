/** Many copies of one thing along the whole road. Only those near the camera, and roughly in front of it, are handed to the graphics card. */
import * as THREE from 'three/webgpu'
import { T, type N } from './kit'
import { P } from './phone'

/** The lasting number of a copy, whichever place in the list it has at the moment. */
export const own = (): N => T.attribute('aOwn', 'float').add(0.5).toUint()
const all: Crowd[] = [], last = new THREE.Vector4(1e9, 0, 0, 0), look = new THREE.Vector3()
export class Crowd {
  mesh: THREE.InstancedMesh
  private full: Float32Array
  private id: THREE.InstancedBufferAttribute
  private far: number
  constructor(shape: THREE.BufferGeometry, mat: THREE.Material, places: THREE.Matrix4[], far: number) {
    const g = shape.clone(), n = Math.max(1, places.length)
    this.full = new Float32Array(n * 16); places.forEach((m, i) => m.toArray(this.full, i * 16)); this.far = far * P.reach
    this.id = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute('aOwn', this.id)
    this.mesh = new THREE.InstancedMesh(g, mat, n); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true; all.push(this)
  }
  set(i: number, m: THREE.Matrix4) { m.toArray(this.full, i * 16); last.x = 1e9 }
  /** How many copies there are, from which place, looking along (dx, dz), and how wide the picture is. */
  pick(count: number, x: number, z: number, dx: number, dz: number, wide: number) {
    const f = this.full, to = this.mesh.instanceMatrix.array as Float32Array, id = this.id.array as Float32Array, far = this.far * this.far
    let n = 0
    for (let i = 0; i < count; i++) {
      const o = i * 16, a = f[o + 12] - x, b = f[o + 14] - z, d = a * a + b * b
      if (d > far || (d > 3600 && a * dx + b * dz < wide * Math.sqrt(d))) continue
      for (let k = 0; k < 16; k++) to[n * 16 + k] = f[o + k]
      id[n++] = i
    }
    this.mesh.count = n; this.mesh.visible = n > 0
    if (!n) return
    this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceMatrix.addUpdateRange(0, n * 16); this.mesh.instanceMatrix.needsUpdate = true
    this.id.clearUpdateRanges(); this.id.addUpdateRange(0, n); this.id.needsUpdate = true
  }
  get size() { return this.full.length / 16 }
}
export function gather(cam: THREE.PerspectiveCamera) {
  cam.getWorldDirection(look)
  const { x, z } = cam.position, yaw = Math.atan2(look.x, look.z), turn = Math.atan2(Math.sin(yaw - last.w), Math.cos(yaw - last.w)), l = Math.hypot(look.x, look.z)
  if (Math.abs(x - last.x) + Math.abs(z - last.z) < 6 && Math.abs(turn) < 0.12 && Math.abs(cam.fov - last.y) < 4) return
  last.set(x, cam.fov, z, yaw)
  // looking steeply down or up, everything around is let in
  const half = l < 0.6 ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) + 0.3)
  for (const c of all) c.pick(c.size, x, z, look.x / (l || 1), look.z / (l || 1), Math.cos(half))
}
