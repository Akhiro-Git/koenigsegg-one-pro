/** The street lights: slim steel posts with a flat warm lamp, and low lanterns beside the track to the viewpoint. */
import * as THREE from 'three/webgpu'
import { light, still, T } from './kit'
import { glow } from './lamps'
import { Bag, move, plain, turn } from './places'
import { height, POSTS } from './world'
const { vec3, smoothstep } = T

const WARM: [number, number, number] = [1, 0.66, 0.34]
/** Something that shines when it gets dark. */
export function shining(color: [number, number, number], power: number, day = 0.02) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0 })
  m.colorNode = vec3(0.6, 0.58, 0.52); m.emissiveNode = vec3(...color).mul(smoothstep(0.3, 0.6, light.night).mul(power).add(day)); m.mrtNode = still
  return m
}
export function buildLights(solid: { x: number; z: number; r: number }[]) {
  const group = new THREE.Group(), steel = plain(0.45, 0.55), bright = shining([1, 0.7, 0.4], 5.5), sets: { o: THREE.Group; x: number; z: number }[] = [], DARK: [number, number, number] = [0.035, 0.038, 0.04]
  for (let i = 0; i < POSTS.length; i += 4) {
    const few = POSTS.slice(i, i + 4), body = new Bag(300 + i), lens = new Bag(301 + i), g = new THREE.Group()
    for (const p of few) {
      const f = height(p.x, p.z), M = move(p.x, 0, p.z).multiply(turn(0, p.yaw, 0)), y = p.y
      solid.push({ x: p.x, z: p.z, r: p.low ? 0.1 : 0.12 })
      if (p.low) {
        const h = y + 2.55
        body.rod(M, [0, f - 0.4, 0], [0, h, 0], 0.055, 0.045, DARK, 10); body.rod(M, [0, h, 0], [0, h + 0.03, 0], 0.12, 0.12, DARK, 14); body.rod(M, [0, h + 0.34, 0], [0, h + 0.42, 0], 0.17, 0.06, DARK, 14)
        for (let k = 0; k < 4; k++) { const a = (k + 0.5) * Math.PI / 2; body.rod(M, [Math.sin(a) * 0.1, h, Math.cos(a) * 0.1], [Math.sin(a) * 0.1, h + 0.35, Math.cos(a) * 0.1], 0.008, 0.008, DARK, 5) }
        lens.rod(M, [0, h + 0.05, 0], [0, h + 0.32, 0], 0.07, 0.06, [1, 1, 1], 12)
        glow(p.x, h + 0.25, p.z, WARM, 26, 17)
      } else {
        // the arm leaves the post in a soft bend
        const h = y + 6.6, bend: [number, number, number][] = Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [0, h + Math.sin(t * Math.PI / 2) * 0.55, (1 - Math.cos(t * Math.PI / 2)) * 1.0 + t * 0.65] })
        body.rod(M, [0, f - 0.5, 0], [0, f + 0.9, 0], 0.11, 0.105, DARK, 12); body.rod(M, [0, f + 0.9, 0], [0, h, 0], 0.075, 0.05, DARK, 12)
        for (let k = 0; k < 6; k++) body.rod(M, bend[k], bend[k + 1], 0.05 - k * 0.002, 0.048 - k * 0.002, DARK, 10)
        const [, ty, tz] = bend[6]; body.box(M, 0, ty, tz + 0.3, 0.27, 0.06, 0.74, DARK); lens.box(M, 0, ty - 0.034, tz + 0.32, 0.2, 0.012, 0.56)
        const s = Math.sin(p.yaw), c = Math.cos(p.yaw); glow(p.x + s * (tz + 0.4), ty - 0.1, p.z + c * (tz + 0.4), WARM, 240, 31, { down: 1 })
      }
    }
    g.add(body.mesh(steel), lens.mesh(bright, false)); group.add(g); sets.push({ o: g, x: few[0].x, z: few[0].z })
  }
  return { group, update(cam: THREE.Vector3) { for (const a of sets) a.o.visible = Math.hypot(cam.x - a.x, cam.z - a.z) < (light.night.value > 0.3 ? 900 : 420) } }
}
