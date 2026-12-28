import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stateAt, story } from './timeline'

const N = 150, SPAN = 44
/** Lights rushing past during the launch. */
export function Streaks({ calm }: { calm: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), [])
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => {
    const r = (k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
    const low = r(1) < 0.45
    return { x: -1.7 - r(2) * 9, y: low ? 0.012 : 0.25 + r(3) ** 2 * 2.6, z: r(4) * SPAN, v: 0.75 + r(5) * 0.6, l: 0.5 + r(6), red: r(7) < 0.35 }
  }), [])
  const run = useRef(0)
  const warm = useRef(false)
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, dt) => {
    const m = ref.current!
    const v = calm ? 0 : stateAt(story.p).launch
    m.visible = v > 0.01 || !warm.current // drawn once, unseen, so the launch starts without a hitch
    warm.current = true
    if (!m.visible) return
    run.current += Math.min(dt, 0.05) * v * 46
    seeds.forEach((s, i) => {
      o.position.set(s.x, s.y, SPAN / 2 - ((s.z + run.current * s.v) % SPAN))
      o.scale.set(0.012, 0.012, 0.2 + s.l * 4.5 * v)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    mat.opacity = v * 0.9
  })
  return (
    <instancedMesh
      ref={(m) => {
        ref.current = m
        if (m) seeds.forEach((s, i) => m.setColorAt(i, new THREE.Color(s.red ? '#ff5a10' : '#eef4ff').multiplyScalar(s.red ? 2.4 : 1.1)))
      }}
      args={[undefined, undefined, N]} material={mat} frustumCulled={false}
    >
      <boxGeometry />
    </instancedMesh>
  )
}
