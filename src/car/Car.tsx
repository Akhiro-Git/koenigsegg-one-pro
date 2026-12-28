import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import * as G from './geometry'
import { createMaterials } from './materials'
import type { Spec } from './options'
import { AXLE, NOSE, TAIL, WHEEL, body } from './surface'
import { Wheel } from './Wheel'

const SIDES = [1, -1] as const

function build() {
  const both = (f: (s: number) => THREE.BufferGeometry) => SIDES.map(f)
  return {
    shell: G.bodyShell(),
    inner: G.innerShell(),
    canopy: G.canopyShell(),
    noseCap: G.cap(NOSE, 0.03),
    tailCap: G.cap(TAIL, 0.03),
    seams: [
      // door
      ...both((s) => G.trace([[0.86, 3.75], [0.83, 3], [0.8, 2], [0.72, 1], [0.6, 0.45], [0.1, 0.4], [-0.22, 0.6], [-0.34, 1.4], [-0.46, 2.1], [-0.56, 3], [-0.6, 3.7]], s, 0.0024, 0, 0.35)),
      // front clamshell
      ...both((s) => G.trace([[2.02, 4.35], [1.5, 4.2], [1.08, 4.1], [0.95, 3.6], [0.93, 3]], s, 0.0022, 0, 0.35)),
      // rear clamshell
      ...both((s) => G.trace([[-0.72, 3.7], [-0.84, 3], [-0.93, 2.3]], s, 0.0022, 0, 0.4)),
    ],
    lens: both((s) => G.patch([[2.2, 2.35], [1.86, 2.35], [1.72, 3.05], [2.19, 3.5]], s, 0.004)),
    vents: both((s) => G.patch([[1.62, 3.55], [1.18, 3.5], [1.14, 3.85], [1.56, 4.0]], s, 0.004)),
    louvres: SIDES.flatMap((s) => [0, 1, 2, 3].map((i) => G.trace([[1.55 - i * 0.1, 3.95 - i * 0.02], [1.52 - i * 0.1, 3.55]], s, 0.007, 0.004))),
    drl: both((s) => G.trace([[2.17, 2.5], [1.9, 2.42], [1.76, 2.95]], s, 0.0045, 0.006, 0.2)),
    lips: SIDES.flatMap((s) => [G.archLip('front', s), G.archLip('rear', s)]),
    linerF: G.archLiner('front'),
    linerR: G.archLiner('rear'),
    floor: G.floorBlade(),
    pinstripe: G.floorBlade(0.006, 0.003),
    wing: G.wing(1.72, 0.3),
    endplate: G.plate([[0.17, 0.05], [-0.18, 0.09], [-0.2, -0.08], [-0.04, -0.12], [0.15, -0.05]], 0.01),
    strut: G.plate([[0.24, -0.28], [0.1, -0.03], [0.04, -0.012], [-0.06, -0.012], [0.02, -0.07], [0.09, -0.28]], 0.014),
    fin: G.sharkFin(-0.55, -2.0, 0.13),
    ribs: SIDES.flatMap((s) => [0, 1, 2, 3, 4].map((i) => G.rib(-0.86 - i * 0.12, s))),
    strake: G.plate([[-1.74, 0.12], [-2.33, 0.4], [-2.4, 0.36], [-2.36, 0.17], [-2.2, 0.1], [-1.8, 0.1]], 0.01),
    diffuser: G.plate([[-1.7, 0.105], [-1.9, 0.17], [-2.12, 0.29], [-2.33, 0.41], [-2.33, 0.43], [-2.12, 0.31], [-1.9, 0.19], [-1.7, 0.12]], 1.7),
    mirror: new THREE.SphereGeometry(1, 40, 24).scale(0.1, 0.034, 0.075),
    intakeBlades: both((s) => G.trace([[-0.36, 1.2], [-0.6, 1.02], [-0.93, 0.95]], s, 0.007, -0.02, 0.3)),
    tailBar: barAcross(TAIL, 0.62, 0.8, 0.0075, -0.004),
    slats: [0.68, 0.56, 0.5].map((y) => barAcross(TAIL, y, 0.78, 0.007, -0.02)),
    noseBar: barAcross(NOSE, 0.318, 0.6, 0.004, 0.002),
  }
}

/** A light blade spanning the car, following the sweep of nose or tail. */
function barAcross(z: number, y: number, half: number, r: number, out: number) {
  const k = z > 0 ? 0.55 : -0.12
  const pts = Array.from({ length: 25 }, (_, i) => {
    const x = (i / 12 - 1) * half
    return new THREE.Vector3(x, y + (z < 0 ? 0.03 * (x / half) ** 2 : -0.012 * (x / half) ** 2), z - k * x * x + Math.sign(z) * out)
  })
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r, 10)
}

export function Car({ spec }: { spec: Spec }) {
  const invalidate = useThree((s) => s.invalidate)
  const m = useMemo(createMaterials, [])
  const g = useMemo(build, [])
  useLayoutEffect(() => {
    m.apply(spec)
    invalidate()
  }, [m, spec, invalidate])
  useEffect(() => () => {
    for (const v of Object.values(g)) (Array.isArray(v) ? v : [v]).forEach((x) => x.dispose())
  }, [g])

  const tail = body(TAIL, 3)
  return (
    <group>
      <mesh geometry={g.shell} material={m.body} />
      <mesh geometry={g.inner} material={m.inner} />
      <mesh geometry={g.canopy} material={m.roof} />
      <mesh geometry={g.canopy} material={m.glass} />
      <mesh geometry={g.noseCap} material={m.dark} />
      <mesh geometry={g.tailCap} material={m.dark} />
      {g.seams.map((x, i) => <mesh key={i} geometry={x} material={m.seam} />)}
      {g.lens.map((x, i) => <mesh key={i} geometry={x} material={m.lens} />)}
      {g.vents.map((x, i) => <mesh key={i} geometry={x} material={m.lens} />)}
      {g.louvres.map((x, i) => <mesh key={i} geometry={x} material={m.panel} />)}
      {g.drl.map((x, i) => <mesh key={i} geometry={x} material={m.ledWhite} />)}
      {g.lips.map((x, i) => <mesh key={i} geometry={x} material={m.carbon} />)}
      {g.intakeBlades.map((x, i) => <mesh key={i} geometry={x} material={m.accent} />)}
      <mesh geometry={g.noseBar} material={m.ledRed} />
      <mesh geometry={g.tailBar} material={m.ledRed} />

      <mesh geometry={g.floor} material={m.carbon} position-y={0.112} />
      <mesh geometry={g.pinstripe} material={m.accent} position-y={0.098} />
      <mesh geometry={g.diffuser} material={m.carbon} />
      {[-0.66, -0.4, -0.14, 0.14, 0.4, 0.66].map((x) => (
        <mesh key={x} geometry={g.strake} material={m.carbon} position-x={x} />
      ))}
      <mesh geometry={g.fin} material={m.carbon} />
      {g.ribs.map((x, i) => <mesh key={i} geometry={x} material={m.lens} />)}
      {g.slats.map((x, i) => <mesh key={i} geometry={x} material={m.lens} />)}

      <group position={[0, 1.04, tail.z + 0.12]}>
        <mesh geometry={g.wing} material={m.carbon} />
        {SIDES.map((s) => (
          <group key={s}>
            <mesh geometry={g.endplate} material={m.accent} position={[s * 0.862, -0.03, 0]} />
            <mesh geometry={g.strut} material={m.carbon} position={[s * 0.36, 0, 0.02]} />
          </group>
        ))}
      </group>

      {SIDES.map((s) => (
        <group key={s}>
          <group position={[s * 0.9, 0.81, 0.66]}>
            <mesh geometry={g.mirror} material={m.carbon} rotation-y={s * 0.2} />
            <mesh material={m.carbon} position={[-s * 0.075, -0.055, 0]} rotation-z={-s * 0.7}>
              <boxGeometry args={[0.008, 0.15, 0.04]} />
            </mesh>
          </group>
          {(['front', 'rear'] as const).map((w) => (
            <group key={w} position={[s * WHEEL[w].x, WHEEL[w].r, AXLE[w]]}>
              <Wheel r={WHEEL[w].r} width={WHEEL[w].width} side={s} m={m} />
              <mesh geometry={w === 'front' ? g.linerF : g.linerR} material={m.dark} position-x={-s * 0.1} />
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}
