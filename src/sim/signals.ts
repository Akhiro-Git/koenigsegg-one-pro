import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mood } from './kit'
import type { Edge, Node, Post } from './plan'

const GREEN = 11, AMBER = 3, CLEAR = 2, TURN = GREEN + AMBER + CLEAR
export type Colour = 'red' | 'amber' | 'green'
/** Which of the two turns an arm belongs to: streets that run mostly along z go first, the others second. */
const phase = (e: Edge) => (Math.abs(e.dir[1]) > 0.8 ? 0 : 1)
/** Junctions along an avenue switch one after the other, so that a steady driver meets a green wave. */
const clock = (n: Node, t: number) => { const c = (t - (n.x + n.z + 900) * 0.045) % (TURN * 2); return c < 0 ? c + TURN * 2 : c }
export function lightFor(n: Node, e: Edge, t: number): Colour {
  if (!n.signals) return 'green'
  const c = clock(n, t) - phase(e) * TURN
  return c >= 0 && c < GREEN ? 'green' : c >= GREEN && c < GREEN + AMBER ? 'amber' : 'red'
}

/** A post at every arm of a junction, on the right before the crossing, with a second set of lights hung over the road. */
export function buildSignals(nodes: Node[]) {
  const group = new THREE.Group(), posts: Post[] = [], heads: { n: Node; e: Edge; m: THREE.Matrix4 }[] = [], poles: THREE.Matrix4[] = [], arms: THREE.Matrix4[] = [], up = new THREE.Vector3(0, 1, 0)
  for (const n of nodes) if (n.signals) for (const { edge, out: [ox, oz], cut } of n.arms) {
    if (edge.half < 5) continue
    // drivers come in along -out; their right is (oz, -ox)
    const d = cut + 4.2, side = edge.half + 0.9, x = n.x + ox * d + oz * side, z = n.z + oz * d - ox * side, face = Math.atan2(ox, oz)
    const at = (dx: number, y: number) => new THREE.Matrix4().compose(new THREE.Vector3(x - oz * dx, y, z + ox * dx), new THREE.Quaternion().setFromAxisAngle(up, face), new THREE.Vector3(1, 1, 1))
    posts.push({ x, z, r: 0.22 })
    poles.push(at(0, 0))
    heads.push({ n, e: edge, m: at(0.02, 2.75) })
    const reach = Math.min(side - 1.6, 6.4)
    arms.push(at(0, 0).multiply(new THREE.Matrix4().makeScale(reach / 5, 1, 1)))
    heads.push({ n, e: edge, m: at(reach, 5.35) })
  }
  const iron = new THREE.MeshStandardMaterial({ color: '#23272a', roughness: 0.55, metalness: 0.4 })
  const many = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], shadow = true) => { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((a, i) => o.setMatrixAt(i, a)); o.castShadow = shadow; o.receiveShadow = true; o.computeBoundingSphere(); group.add(o); return o }
  many(mergeGeometries([new THREE.CylinderGeometry(0.075, 0.1, 5.9, 10).translate(0, 2.95, 0), new THREE.CylinderGeometry(0.16, 0.19, 0.5, 10).translate(0, 0.25, 0)])!, iron, poles)
  // the arm runs over the road, to the driver's left
  many(new THREE.CylinderGeometry(0.045, 0.06, 5, 8).rotateZ(Math.PI / 2).translate(-2.5, 5.75, 0), iron, arms)
  const visor = (y: number) => new THREE.CylinderGeometry(0.125, 0.125, 0.2, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, y, 0.2)
  many(mergeGeometries([new THREE.BoxGeometry(0.34, 0.98, 0.2), ...[0.31, 0, -0.31].map(visor)])!, Object.assign(iron.clone(), { side: THREE.DoubleSide }), heads.map((h) => h.m))
  const lens = (y: number, on: THREE.Color) => {
    const m = new THREE.MeshBasicMaterial(), o = many(new THREE.CircleGeometry(0.115, 18).translate(0, y, 0.108), m, heads.map((h) => h.m), false)
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(heads.length * 3), 3)
    return { o, on, off: on.clone().multiplyScalar(0.02) }
  }
  const lenses = { red: lens(0.31, new THREE.Color(7, 0.35, 0.15)), amber: lens(0, new THREE.Color(7, 3.2, 0.2)), green: lens(-0.31, new THREE.Color(0.25, 6, 2.6)) }
  let was = -1
  return {
    group, posts,
    update(t: number) {
      const tick = Math.floor(t * 4)
      if (tick === was) return
      was = tick
      heads.forEach(({ n, e }, i) => { const c = lightFor(n, e, t); for (const k of ['red', 'amber', 'green'] as const) { const l = lenses[k]; l.o.setColorAt(i, k === c ? bright(l.on, mood.uNight.value) : l.off) } })
      for (const l of Object.values(lenses)) l.o.instanceColor!.needsUpdate = true
    },
  }
}
const dim = new THREE.Color()
const bright = (c: THREE.Color, night: number) => dim.copy(c).multiplyScalar(1 - 0.35 * night)
