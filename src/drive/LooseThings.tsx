import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { THINGS, type Thing } from './loose'
import { now } from './weather'

const paint = (g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => string) => {
  const flat = g.index ? g.toNonIndexed() : g, p = flat.getAttribute('position'), c = new THREE.Color(), out: number[] = []
  for (let i = 0; i < p.count; i += 3) { // one colour for each triangle, so stripes have sharp edges
    const at = (f: 'getX' | 'getY' | 'getZ') => (p[f](i) + p[f](i + 1) + p[f](i + 2)) / 3
    c.set(color(at('getX'), at('getY'), at('getZ')))
    for (let k = 0; k < 3; k++) out.push(c.r, c.g, c.b)
  }
  flat.setAttribute('color', new THREE.Float32BufferAttribute(out, 3))
  flat.deleteAttribute('uv')
  return flat
}
const sixth = (x: number, z: number) => Math.floor(((Math.atan2(z, x) / Math.PI + 1) * 6)) % 2
function shapes(): Record<Thing['kind'], THREE.BufferGeometry> {
  const wood = () => '#b98d5b', cloth = () => '#f2efe6'
  const slats = Array.from({ length: 9 }, (_, i) => paint(new THREE.BoxGeometry(0.62, 0.03, 0.15).translate(0, 0.34, -0.62 + i * 0.17), i % 2 ? cloth : wood))
  const back = Array.from({ length: 4 }, (_, i) => paint(new THREE.BoxGeometry(0.62, 0.03, 0.15).translate(0, 0, -0.1 - i * 0.17).rotateX(0.75).translate(0, 0.36, -0.68), i % 2 ? cloth : wood))
  return {
    ball: paint(new THREE.SphereGeometry(THINGS.ball.r, 24, 14), (x, y, z) => (Math.abs(y) > 0.38 ? '#ffffff' : ['#e63a2e', '#ffffff', '#1f6fd0', '#ffffff', '#ffc62b', '#ffffff'][Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 5.999)])),
    bale: paint(new THREE.CylinderGeometry(0.72, 0.72, 1.15, 20, 1).rotateZ(Math.PI / 2), (x, y, z) => (Math.abs(x) > 0.5 ? '#c9a552' : ['#b58f3e', '#bf9a48'][Math.floor((Math.atan2(y, z) / Math.PI + 1) * 10) % 2])),
    parasol: mergeGeometries([
      paint(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8).translate(0, 1.15, 0), cloth),
      paint(new THREE.ConeGeometry(1.35, 0.5, 24, 1, true).translate(0, 2.2, 0), (x, _, z) => (sixth(x, z) ? '#f4f1e8' : '#d8432f')),
    ]),
    lounger: mergeGeometries([...slats, ...back, ...[[-0.28, -0.6], [0.28, -0.6], [-0.28, 0.65], [0.28, 0.65]].map(([x, z]) => paint(new THREE.BoxGeometry(0.05, 0.34, 0.05).translate(x, 0.17, z), wood))]),
  }
}
const at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), spot = new THREE.Matrix4()
export function LooseThings({ things }: { things: Thing[] }) {
  const root = useRef<THREE.Group>(null!)
  const sets = useMemo(() => {
    const all = shapes(), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })
    return (Object.keys(THINGS) as Thing['kind'][]).map((kind) => {
      const mine = things.filter((t) => t.kind === kind), mesh = new THREE.InstancedMesh(all[kind], m, mine.length)
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      return { mine, mesh }
    }).filter((s) => s.mine.length)
  }, [things])
  const place = () => {
    for (const { mine, mesh } of sets) {
      mine.forEach((t, i) => mesh.setMatrixAt(i, spot.compose(at.set(t.x, t.y, t.z), t.turn, one)))
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  useLayoutEffect(() => {
    const group = root.current, meshes = sets.map((s) => s.mesh)
    place()
    group.add(...meshes)
    return () => { group.remove(...meshes) }
  })
  useFrame(() => { (sets[0].mesh.material as THREE.MeshStandardMaterial).color.setScalar(1 - 0.25 * now.rain); place() })
  return <group ref={root} />
}
