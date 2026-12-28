import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { look } from './look'
import { stateAt, story } from './timeline'

const HOT = new THREE.Color('#ff4a00')
const Z = -0.82, CRANK = 0.4, PITCH = 0.115, TURBO = [0.34, 0.42, -1.2] as const
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const tube = (r: number, ...p: THREE.Vector3[]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 36, r, 10)

/** A twin-turbo V8 behind the seats, driving the rear wheels. A simplified drawing: the car model has no engine inside. */
export function Engine() {
  const root = useRef<THREE.Group>(null)
  const axle = useRef<THREE.Group>(null)
  const pistons = useRef<(THREE.Mesh | null)[]>([])
  const warm = useRef(false)
  const mats = useMemo(() => {
    const glow = () => new THREE.MeshBasicMaterial({ color: HOT.clone(), transparent: true, opacity: 0, toneMapped: false })
    const metal = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness: 0.95, roughness, transparent: true, opacity: 0 })
    return { piston: glow(), header: glow(), pipe: glow(), alloy: metal('#a4a7ad', 0.3), dark: metal('#3a3c42', 0.38) }
  }, [])
  const pipes = useMemo(() => [1, -1].map((s) => ({
    headers: [0, 1, 2, 3].map((i) => {
      const z = Z + (i - 1.5) * PITCH
      return tube(0.017, v3(s * 0.27, 0.57, z), v3(s * 0.36, 0.53, z - 0.03), v3(s * 0.38, 0.46, (z + TURBO[2]) / 2), v3(s * TURBO[0], TURBO[1], TURBO[2] + 0.05))
    }),
    out: tube(0.032, v3(s * TURBO[0], TURBO[1], TURBO[2] - 0.05), v3(s * 0.3, 0.46, -1.5), v3(s * 0.14, 0.5, -1.8), v3(s * 0.05, 0.5, -2.05)),
  })), [])
  useFrame(({ clock }) => {
    const g = stateAt(story.p).ghost
    root.current!.visible = g > 0.01 || !warm.current // drawn once, unseen, so the scene starts without a hitch
    warm.current = true
    if (g <= 0.01) return
    // the axle position is only known once the car file has loaded
    axle.current!.position.set(0, look.uAxles.value.w, look.uAxles.value.z)
    const t = clock.elapsedTime * 9
    pistons.current.forEach((m, i) => { if (m) m.position.y = 0.175 + 0.04 * Math.sin(t + i * Math.PI * 0.75) })
    mats.piston.color.copy(HOT).multiplyScalar(2.4 + 0.4 * Math.sin(t))
    mats.header.color.copy(HOT).multiplyScalar(1.5)
    mats.pipe.color.copy(HOT).multiplyScalar(0.55)
    for (const m of Object.values(mats)) m.opacity = g
  })
  return (
    <group ref={root}>
      <mesh material={mats.dark} position={[0, 0.34, Z]}><boxGeometry args={[0.24, 0.17, 0.5]} /></mesh>
      <mesh material={mats.alloy} position={[0, CRANK, Z + 0.29]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.085, 0.085, 0.03, 40]} /></mesh>
      {[1, -1].map((s, bank) => (
        <group key={s}>
          <group position={[0, CRANK, Z]} rotation-z={(-s * Math.PI) / 4}>
            <mesh material={mats.alloy} position-y={0.315}><boxGeometry args={[0.14, 0.07, 0.49]} /></mesh>
            <mesh material={mats.dark} position-y={0.362}><boxGeometry args={[0.1, 0.025, 0.46]} /></mesh>
            {[0, 1, 2, 3].map((i) => (
              <group key={i} position-z={(i - 1.5) * PITCH}>
                <mesh ref={(m) => { pistons.current[bank * 4 + i] = m }} material={mats.piston}><cylinderGeometry args={[0.044, 0.044, 0.045, 28]} /></mesh>
                {[0.115, 0.265].map((y) => <mesh key={y} material={mats.alloy} position-y={y} rotation-x={Math.PI / 2}><torusGeometry args={[0.05, 0.006, 8, 36]} /></mesh>)}
              </group>
            ))}
          </group>
          {pipes[bank].headers.map((g, i) => <mesh key={i} geometry={g} material={mats.header} />)}
          <mesh geometry={pipes[bank].out} material={mats.pipe} />
          <group position={[s * TURBO[0], TURBO[1], TURBO[2]]}>
            <mesh material={mats.alloy}><torusGeometry args={[0.06, 0.032, 16, 40]} /></mesh>
            <mesh material={mats.header} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.03, 0.03, 0.09, 24]} /></mesh>
          </group>
        </group>
      ))}
      <mesh material={mats.dark} position={[0, 0.7, Z]} rotation-x={Math.PI / 2}><capsuleGeometry args={[0.065, 0.36, 10, 28]} /></mesh>
      <mesh material={mats.alloy} position={[0, 0.35, -1.31]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.15, 0.09, 0.48, 36]} /></mesh>
      <group ref={axle}>
        <mesh material={mats.alloy} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.02, 0.02, 1.4, 20]} /></mesh>
      </group>
    </group>
  )
}
