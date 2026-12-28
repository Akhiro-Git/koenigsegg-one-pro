import { useMemo } from 'react'
import * as THREE from 'three'
import type { Materials } from './materials'

const lathe = (pts: [number, number][], seg = 96) => {
  const g = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg)
  g.rotateZ(-Math.PI / 2) // axis along x, +x is the outer face
  return g
}

/** Forged centre-lock wheel: ten split blades dished into a deep barrel. */
export function Wheel({ r, width, side, m }: { r: number; width: number; side: number; m: Materials }) {
  const g = useMemo(() => {
    const w = width / 2
    const rim = r - 0.068
    const tyre = lathe([
      [rim - 0.004, -w + 0.012], [rim + 0.02, -w], [r - 0.03, -w - 0.004], [r - 0.009, -w + 0.014], [r, -w + 0.04],
      [r, w - 0.04], [r - 0.009, w - 0.014], [r - 0.03, w + 0.004], [rim + 0.02, w], [rim - 0.004, w - 0.012],
    ])
    const barrel = lathe([
      [rim, -w + 0.01], [rim - 0.018, -w + 0.02], [rim - 0.03, 0], [rim - 0.022, w - 0.03],
      [rim - 0.012, w - 0.012], [rim + 0.002, w - 0.004], [rim + 0.006, w - 0.014],
    ])
    const blade = (off: number) => {
      const s = new THREE.Shape()
      s.moveTo(0.042, off * 0.3 - 0.011)
      s.lineTo(rim - 0.012, off - 0.0065 + 0.012)
      s.lineTo(rim - 0.012, off + 0.0065 + 0.012)
      s.lineTo(0.042, off * 0.3 + 0.011)
      const b = new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2, steps: 1, curveSegments: 1 })
      // dish: hub sits deeper than the rim
      const p = b.attributes.position
      for (let i = 0; i < p.count; i++) {
        const k = THREE.MathUtils.clamp((p.getX(i) - 0.04) / (rim - 0.05), 0, 1)
        p.setZ(i, p.getZ(i) + w - 0.085 + 0.05 * k * k)
      }
      b.computeVertexNormals()
      b.rotateY(Math.PI / 2) // extrude axis z → x
      return b
    }
    return {
      tyre, barrel, blades: [blade(0.021), blade(-0.021)],
      hub: lathe([[0, w - 0.045], [0.02, w - 0.045], [0.026, w - 0.052], [0.03, w - 0.075], [0.056, w - 0.08], [0.06, w - 0.1]], 48),
      disc: lathe([[0.09, -0.016], [rim - 0.055, -0.016], [rim - 0.055, 0.016], [0.09, 0.016], [0.09, -0.016]], 72),
      caliper: (() => {
        const s = new THREE.Shape()
        s.absarc(0, 0, rim - 0.04, -0.55, 0.55, false)
        s.absarc(0, 0, rim - 0.125, 0.5, -0.5, true)
        const c = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 20 })
        c.translate(0, 0, -0.03)
        c.rotateY(Math.PI / 2)
        return c
      })(),
    }
  }, [r, width])
  return (
    <group rotation-y={side > 0 ? 0 : Math.PI}>
      <mesh geometry={g.tyre} material={m.rubber} />
      <mesh geometry={g.barrel} material={m.wheel} />
      {Array.from({ length: 10 }, (_, i) =>
        g.blades.map((b, k) => <mesh key={`${i}${k}`} geometry={b} material={m.wheel} rotation-x={(i / 10) * Math.PI * 2} />),
      )}
      <mesh geometry={g.hub} material={m.accent} />
      <mesh geometry={g.disc} material={m.disc} />
      <mesh geometry={g.caliper} material={m.accent} rotation-x={side > 0 ? 0.35 : Math.PI - 0.35} />
      <mesh rotation-z={Math.PI / 2} position-x={-0.03} material={m.dark}>
        <cylinderGeometry args={[r - 0.1, r - 0.1, 0.01, 48]} />
      </mesh>
    </group>
  )
}
