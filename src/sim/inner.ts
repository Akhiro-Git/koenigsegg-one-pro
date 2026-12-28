import * as THREE from 'three'
import { look } from '../story/look'
import { TYRES, type CarState, type Setup } from './chassis'

type End = { at: THREE.Vector3; hub: boolean }
type Rod = { o: THREE.Object3D; a: End; b: End; wheel: number }
const UP = new THREE.Vector3(0, 1, 0)

/** The arms, dampers and springs, with a column beside every tyre that shows its load. Drawn only inside the see-through car. */
export function makeInner() {
  const group = new THREE.Group(), rods: Rod[] = [], [fz, fy, rz, ry] = look.uAxles.value.toArray()
  const lit = (color: string, glow = 0.5) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(glow), toneMapped: false })
  const steel = lit('#dfe5ec', 0.75), dark = lit('#6b7480', 0.6), gold = lit('#f0a020', 0.9), yellow = lit('#ffd21f', 1)
  const tube = new THREE.CylinderGeometry(1, 1, 1, 12), ball = new THREE.SphereGeometry(1, 14, 10)
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const rod = (wheel: number, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, hubA = false, hubB = false) => { const o = new THREE.Mesh(tube, m); o.scale.set(r, 1, r); group.add(o); rods.push({ o, a: { at: a, hub: hubA }, b: { at: b, hub: hubB }, wheel }) }
  const turns = 7, pts = Array.from({ length: turns * 14 + 1 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return V(Math.cos(a), i / (turns * 14) - 0.5, Math.sin(a)) })
  const coil = (r: number) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p.x * r, p.y, p.z * r))), turns * 16, r * 0.16, 6); return new THREE.Mesh(g, yellow) }
  const dampers: { rock: THREE.Object3D; fixed: THREE.Vector3; end: THREE.Vector3; spring: THREE.Object3D; body: THREE.Object3D; shaft: THREE.Object3D; wheels: number[] }[] = []
  const damper = (fixed: THREE.Vector3, end: THREE.Vector3, r: number, wheels: number[]) => {
    const spring = coil(r * 1.9), body = new THREE.Mesh(tube, dark), shaft = new THREE.Mesh(tube, steel), rock = new THREE.Mesh(ball, gold)
    body.scale.set(r, 1, r); shaft.scale.set(r * 0.4, 1, r * 0.4); rock.scale.setScalar(0.03)
    group.add(spring, body, shaft, rock)
    dampers.push({ rock, fixed, end, spring, body, shaft, wheels })
  }
  const columns: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [], rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []
  ;[[fz, fy, 0.8], [rz, ry, 0.76]].forEach(([z, y, w], k) => { for (const s of [1, -1]) {
    const n = k * 2 + (s > 0 ? 0 : 1), hub = V(s * (w - 0.13), y, z)
    for (const [hy, iy, th] of [[0.13, 0.12, 0.013], [-0.12, -0.1, 0.017]]) for (const dz of [-0.19, 0.19]) rod(n, V(s * 0.3, y + iy, z + dz), hub.clone().add(V(0, hy, 0)), th, steel, false, true)
    rod(n, hub.clone().add(V(0, -0.13, 0)), hub.clone().add(V(0, 0.14, 0)), 0.026, dark, true, true)
    rod(n, V(s * 0.3, y - 0.03, z + 0.1), hub.clone().add(V(-s * 0.02, -0.02, 0.1)), 0.009, steel, false, true)
    const rock = V(s * 0.27, y + 0.27, z)
    rod(n, hub.clone().add(V(-s * 0.03, -0.1, 0)), rock, 0.012, gold, true, false)
    damper(V(s * 0.24, y + 0.27, z + (k ? 0.46 : -0.46)), rock, 0.03, [n])
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 20).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, toneMapped: false }))
    column.position.set(s * (w + 0.4), 0, z)
    group.add(column); columns[n] = column
    const ring = new THREE.Mesh(new THREE.TorusGeometry((k ? ry : fy) * 0.985, 0.02, 10, 64).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false }))
    ring.position.set(s * (k ? 0.888 : 0.9), y, z)
    group.add(ring); rings[n] = ring
  } })
  damper(V(0.26, ry + 0.4, rz), V(-0.26, ry + 0.4, rz), 0.034, [2, 3])
  const d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), color = new THREE.Color()
  const lay = (o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => { d.subVectors(to, from); const l = d.length(); o.position.copy(from).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); o.scale.y = l }
  return {
    group,
    move({ wheels }: CarState, set: Setup) {
      for (const r of rods) { const t = wheels[r.wheel].travel; a.copy(r.a.at); b.copy(r.b.at); if (r.a.hub) a.y += t; if (r.b.hub) b.y += t; lay(r.o, a, b) }
      for (const m of dampers) {
        const t = m.wheels.reduce((s, i) => s + wheels[i].travel, 0) / m.wheels.length
        d.subVectors(m.fixed, m.end).normalize()
        b.copy(m.end).addScaledVector(d, t * 1.6) // drawn a little larger than life
        m.rock.position.copy(b)
        a.copy(m.fixed)
        const mid = d.copy(a).lerp(b, 0.55).clone()
        lay(m.body, a, mid); lay(m.shaft, mid, b); lay(m.spring, a, b)
      }
      wheels.forEach((w, i) => {
        columns[i].scale.y = Math.max(0.01, w.load / 6500)
        columns[i].material.color.copy(color.setHSL(0.36 - Math.min(1, w.use) * 0.36, 0.95, 0.5))
        const off = (w.heat - TYRES[set.tyre].best) / 45
        rings[i].material.color.copy(color.setHSL(off < 0 ? 0.33 + Math.min(1, -off) * 0.25 : 0.33 - Math.min(1, off) * 0.33, 0.9, 0.5))
        rings[i].position.y = (i < 2 ? fy : ry) + w.travel
      })
    },
  }
}

/** Draws the see-through car into a corner of the picture. */
export function drawInner(gl: THREE.WebGLRenderer, car: THREE.Object3D, inner: THREE.Object3D, cam: THREE.PerspectiveCamera, yaw: number, at: DOMRect, screen: DOMRect) {
  cam.aspect = at.width / at.height
  cam.updateProjectionMatrix()
  const turn = yaw + 0.62, far = 6.1
  cam.position.set(car.position.x + Math.sin(turn) * far, car.position.y + 3.1, car.position.z + Math.cos(turn) * far)
  cam.lookAt(car.position.x, car.position.y + 0.42, car.position.z)
  cam.updateMatrixWorld()
  const x = at.left - screen.left, y = screen.bottom - at.bottom, auto = gl.autoClear, shadows = gl.shadowMap.autoUpdate, tone = gl.toneMapping, bright = gl.toneMappingExposure, ghost = look.uGhost.value, tail = look.uTail.value
  inner.visible = true
  look.uGhost.value = 1; look.uTail.value = Math.min(tail, 1)
  gl.autoClear = false; gl.shadowMap.autoUpdate = false
  gl.toneMapping = THREE.LinearToneMapping; gl.toneMappingExposure = 3.4
  gl.setRenderTarget(null)
  gl.setViewport(x, y, at.width, at.height)
  gl.setScissor(x, y, at.width, at.height)
  gl.setScissorTest(true)
  gl.setClearColor('#0c0e12', 1)
  gl.clear()
  gl.render(car, cam)
  gl.setScissorTest(false)
  gl.setViewport(0, 0, screen.width, screen.height)
  gl.toneMapping = tone; gl.toneMappingExposure = bright
  gl.autoClear = auto; gl.shadowMap.autoUpdate = shadows
  look.uGhost.value = ghost; look.uTail.value = tail
  inner.visible = false
}
