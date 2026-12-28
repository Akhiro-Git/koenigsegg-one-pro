import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HALF, roadOf } from './land'
import { AVENUE, groundAt, KERB, type Post } from './plan'

/** Boards beside the road that measure how fast you come along: green up to the limit, red above it. */
type Board = { x: number; y: number; z: number; /** the way the board looks, towards the cars that come */ face: number; limit: number }
const W = 256, H = 288, SEEN = 170

/** On the right of an open road, for those who drive along it (way 1) or against it (way -1). */
function beside(name: Parameters<typeof roadOf>[0], x: number, z: number, way: 1 | -1, limit: number): Board {
  const m = roadOf(name).marks.reduce((p, q) => ((q.x - x) ** 2 + (q.z - z) ** 2 < (p.x - x) ** 2 + (p.z - z) ** 2 ? q : p)), off = HALF + (way > 0 ? m.r : m.l) + 2.1, bx = m.x - m.dz * way * off, bz = m.z + m.dx * way * off
  return { x: bx, y: groundAt(bx, bz) - 0.1, z: bz, face: Math.atan2(-m.dx * way, -m.dz * way), limit }
}

export function buildBoards(busy: Post[]) {
  const boards: Board[] = [beside('pass', -96, -240, 1, 100), beside('pass', 372, -1114, 1, 80), beside('shore', -445, 60, 1, 100), beside('shore', -447, 180, -1, 100), beside('south', -230, 408, -1, 70)]
  // on the avenue beside the lake, once in each direction, where no tree or lamp is in the way
  for (const [way, from] of [[-1, 170], [1, 60]] as const) for (let z = from; Math.abs(z - from) < 60; z += way) {
    const x = -90 - way * (AVENUE + 0.85)
    if (busy.some((p) => Math.hypot(p.x - x, p.z - z) < 2.4) || busy.some((p) => Math.abs(p.x - x) < 1.6 && (p.z - z) * -way > 0 && Math.abs(p.z - z) < 6) || Math.abs(groundAt(x, z) - KERB) > 0.03) continue
    boards.push({ x, y: KERB, z, face: way > 0 ? Math.PI : 0, limit: 50 })
    break
  }
  const group = new THREE.Group(), c = document.createElement('canvas'), g = c.getContext('2d')!, tex = new THREE.CanvasTexture(c)
  c.width = W; c.height = H
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const face = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.2, 2.2, 2.2) }), iron = new THREE.MeshStandardMaterial({ color: '#8d9296', roughness: 0.45, metalness: 0.7 }), box = new THREE.MeshStandardMaterial({ color: '#17191b', roughness: 0.6 })
  const parts: [THREE.BufferGeometry, THREE.Material][] = [
    [mergeGeometries([new THREE.CylinderGeometry(0.055, 0.055, 3.3, 10).translate(0, 1.65, -0.1), new THREE.CylinderGeometry(0.12, 0.13, 0.12, 12).translate(0, 0.06, -0.1)])!, iron],
    [new THREE.BoxGeometry(1.32, 1.48, 0.14).translate(0, 2.95, 0), box],
    [new THREE.PlaneGeometry(1.2, 1.35).translate(0, 2.95, 0.1), face],
  ]
  for (const [geo, mat] of parts) {
    const o = new THREE.InstancedMesh(geo, mat, boards.length)
    boards.forEach((b, i) => o.setMatrixAt(i, new THREE.Matrix4().makeRotationY(b.face).setPosition(b.x, b.y, b.z)))
    o.castShadow = o.receiveShadow = true
    o.computeBoundingSphere()
    group.add(o)
  }
  // the digits are made of dots, like on the real ones
  const dots = document.createElement('canvas'), d = dots.getContext('2d')!
  dots.width = 34; dots.height = 38
  const draw = (speed: number | undefined, limit: number) => {
    g.fillStyle = '#07080a'; g.fillRect(0, 0, W, H)
    d.clearRect(0, 0, 34, 38)
    if (limit) {
      const fast = speed !== undefined && speed > limit, number = speed ?? limit
      d.fillStyle = '#fff'; d.textAlign = 'center'
      d.font = '700 9px Arial'; d.fillText(speed === undefined ? 'LIMIT' : fast ? 'SLOW' : 'SPEED', 17, 8)
      d.font = `700 ${number > 99 ? 19 : 25}px Arial`; d.fillText(String(number), 17, 31)
      const px = d.getImageData(0, 0, 34, 38).data
      for (let j = 0; j < 38; j++) for (let i = 0; i < 34; i++) { const a = px[(j * 34 + i) * 4 + 3]; if (a < 90) continue; g.fillStyle = j < 10 || speed === undefined ? '#ffb43a' : fast ? '#ff3a22' : '#46f07a'; g.globalAlpha = Math.min(1, a / 200); g.beginPath(); g.arc(i * 7.5 + 4, j * 7.5 + 4, 3.2, 0, 7); g.fill() }
      g.globalAlpha = 1
    }
    tex.needsUpdate = true
  }
  draw(undefined, 0)
  let shown = '', last = 0
  if (import.meta.env.DEV) Object.assign(globalThis, { boards })
  return {
    group, posts: boards.map((b): Post => ({ x: b.x, z: b.z, r: 0.16 })), boards,
    update(x: number, z: number, vx: number, vz: number, t: number) {
      if (t - last < 0.25) return
      last = t
      let near: Board | undefined, far = SEEN
      for (const b of boards) { const dx = b.x - x, dz = b.z - z, l = Math.hypot(dx, dz); if (l < far && dx * Math.sin(b.face) + dz * Math.cos(b.face) < 0) { far = l; near = b } }
      const speed = near ? Math.round(Math.hypot(vx, vz) * 3.6) : undefined, now = near ? `${speed! > 2 ? speed : ''} ${near.limit}` : shown
      if (now === shown) return
      shown = now
      draw(speed! > 2 ? speed : undefined, near?.limit ?? 0)
    },
  }
}
