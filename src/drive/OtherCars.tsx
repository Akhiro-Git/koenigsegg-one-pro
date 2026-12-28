import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { daylight, lit } from './daylight'
import { lightOn } from './land'
import type { Other } from './traffic'
import { now } from './weather'

/** Three everyday cars, made in code: a small hatchback, a saloon and a van. */
type Kind = { wide: number; axles: [number, number]; body: [number, number][]; glass: [number, number][]; roof: number }
const KINDS: Kind[] = [
  { wide: 1.76, axles: [1.24, -1.24], roof: 1.47, body: [[-1.98, 0.42], [-2, 0.8], [-1.9, 0.98], [0.75, 0.98], [1.6, 0.86], [1.93, 0.68], [2, 0.42]], glass: [[-1.86, 0.95], [-1.45, 1.45], [0, 1.47], [0.95, 0.95]] },
  { wide: 1.82, axles: [1.4, -1.36], roof: 1.42, body: [[-2.32, 0.42], [-2.34, 0.82], [-2.2, 0.98], [-1.5, 1], [0.85, 0.96], [1.95, 0.82], [2.28, 0.64], [2.34, 0.42]], glass: [[-1.75, 0.95], [-0.95, 1.4], [0.05, 1.42], [1.1, 0.93]] },
  { wide: 1.92, axles: [1.55, -1.5], roof: 1.98, body: [[-2.48, 0.42], [-2.5, 1.12], [1.3, 1.12], [2.1, 1], [2.42, 0.78], [2.5, 0.42]], glass: [[-2.44, 1.1], [-2.34, 1.94], [0.9, 1.98], [1.75, 1.08]] },
]
const TINTS = ['#e9e7e1', '#b9bdc2', '#3c4147', '#223a5e', '#8c2f28', '#d8c9a3', '#56705f'].map((c) => new THREE.Color(c))

/** Stretches an outline, seen from the side, across the width of the car. Its corners are rounded and it narrows towards the ends and the roof. */
function pressed(shape: THREE.Shape, wide: number, round: number, narrow: (y: number, z: number) => number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: wide - round * 2, bevelSize: round, bevelThickness: round, bevelSegments: 3, curveSegments: 10 })
  g.translate(0, 0, -(wide - round * 2) / 2).rotateY(-Math.PI / 2).deleteAttribute('uv')
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * narrow(p.getY(i), p.getZ(i)))
  return toCreasedNormals(g, 0.7)
}
const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).translate(x, y, z).toNonIndexed().deleteAttribute('uv')

function build(k: Kind) {
  const half = k.body.at(-1)![0], arch = 0.4, R = 0.05
  const side = new THREE.Shape()
  side.moveTo(k.body[0][0] + R, 0.3)
  for (const [z, y] of k.body) side.lineTo(z - Math.sign(z) * R, y - (y > 0.6 ? R : 0))
  side.lineTo(half - R - 0.05, 0.3)
  for (const z of k.axles) { side.lineTo(z + arch, 0.3); side.absarc(z, 0.33, arch, 0, Math.PI, false) }
  side.closePath()
  const ends = (_: number, z: number) => 1 - 0.13 * Math.abs(z / half) ** 4
  const belt = k.glass[0][1], lean = (y: number, z: number) => ends(y, z) * (0.95 - (0.17 * (y - belt)) / (k.roof - belt))
  const cabin = pressed(new THREE.Shape(k.glass.map(([z, y]) => new THREE.Vector2(z, y))), k.wide - 0.06, 0.04, lean)
  const [, a, b] = k.glass
  const top = pressed(new THREE.Shape([[a[0] - 0.05, a[1] - 0.02], [a[0], a[1] + 0.045], [b[0], b[1] + 0.045], [b[0] + 0.08, b[1] - 0.02]].map(([z, y]) => new THREE.Vector2(z, y))), k.wide - 0.02, 0.03, lean)
  const mirror = [1, -1].map((s) => box(0.2, 0.13, 0.1, s * (k.wide / 2 + 0.04), belt + 0.12, k.glass[3][0] - 0.38))
  const nose = half * 0.985, low = [1, -1].map((s) => box(k.wide * 0.8, 0.16, 0.08, 0, 0.42, s * nose))
  const lampY = k.body.at(-2)![1] - 0.02, tailY = k.body[1][1] - 0.06
  return {
    paint: mergeGeometries([pressed(side, k.wide, R, ends), top, ...mirror]),
    dark: mergeGeometries([cabin, ...low, box(k.wide * 0.82, 0.14, half * 1.9, 0, 0.3, 0)]),
    front: mergeGeometries([1, -1].map((s) => box(0.36, 0.11, 0.1, s * k.wide * 0.34, lampY, half - 0.045))),
    rear: mergeGeometries([1, -1].map((s) => box(0.3, 0.13, 0.08, s * k.wide * 0.36, tailY, k.body[1][0] + 0.03))),
  }
}
function wheel() {
  const tyre = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 22).rotateZ(Math.PI / 2).toNonIndexed().deleteAttribute('uv')
  const parts = [tyre, ...Array.from({ length: 5 }, (_, i) => new THREE.BoxGeometry(0.235, 0.2, 0.05).translate(0, 0.11, 0).rotateX((i * Math.PI * 2) / 5).toNonIndexed().deleteAttribute('uv'))]
  parts.forEach((p, i) => p.setAttribute('color', new THREE.Float32BufferAttribute(new Array(p.getAttribute('position').count * 3).fill(i ? 0.42 : 0.018), 3)))
  return mergeGeometries(parts)
}
function glow() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (let i = 0; i <= 12; i++) r.addColorStop(i / 12, `rgba(255,255,255,${(1 - i / 12) ** 1.8})`)
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

const PARTS = ['paint', 'dark', 'front', 'rear'] as const
const NOWHERE = new THREE.Vector3(0, 0, 0), spot = new THREE.Matrix4(), turn = new THREE.Matrix4(), facing = new THREE.Euler(0, 0, 0, 'YXZ'), tint = new THREE.Color()

export function OtherCars({ cars }: { cars: Other[] }) {
  const root = useRef<THREE.Group>(null!)
  const all = useMemo(() => {
    const map = glow(), std = (o: THREE.MeshStandardMaterialParameters) => lit(new THREE.MeshStandardMaterial(o), 'plain')
    const mats = { paint: std({ roughness: 0.32, metalness: 0.15 }), dark: std({ color: '#0c0e11', roughness: 0.14 }), front: new THREE.MeshBasicMaterial(), rear: new THREE.MeshBasicMaterial(), wheel: std({ vertexColors: true, roughness: 0.6 }) }
    const flat = { map, transparent: true, depthWrite: false }
    const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number, light = false) => {
      const mesh = new THREE.InstancedMesh(g, m, n)
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      if (light) g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage))
      return mesh
    }
    const kinds = KINDS.map((k, kind) => {
      const mine = cars.filter((c) => c.kind === kind), shapes = build(k)
      return { k, mine, mesh: Object.fromEntries(PARTS.map((p) => [p, make(shapes[p], mats[p], mine.length, p === 'paint' || p === 'dark')])) as Record<(typeof PARTS)[number], THREE.InstancedMesh> }
    })
    const shade = make(new THREE.PlaneGeometry(2.9, 6.2).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new THREE.MeshBasicMaterial({ ...flat, color: '#050505', opacity: 0.85 }), cars.length)
    const beam = make(new THREE.PlaneGeometry(6.5, 17).rotateX(-Math.PI / 2).translate(0, 0.05, 9.5), new THREE.MeshBasicMaterial({ ...flat, color: '#fff1d6', blending: THREE.AdditiveBlending, fog: false }), cars.length)
    shade.renderOrder = 2
    beam.renderOrder = 3
    return { kinds, shade, beam, wheels: make(wheel(), mats.wheel, cars.length * 4, true) }
  }, [cars])

  useLayoutEffect(() => {
    const group = root.current, meshes = [...all.kinds.flatMap((k) => Object.values(k.mesh)), all.shade, all.beam, all.wheels].filter((m) => m.count)
    group.add(...meshes)
    for (const { mine, mesh } of all.kinds) mine.forEach((c, i) => {
      if (i < mesh.paint.count) mesh.paint.setColorAt(i, TINTS[Math.floor(c.tint * TINTS.length) % TINTS.length])
    })
    return () => { group.remove(...meshes) }
  }, [all])

  useFrame(({ camera }) => {
    const night = Math.max(daylight.uNight.value, now.rain, now.snow * 0.8) // lamps come on in bad weather too
    let n = 0
    for (const { k, mine, mesh } of all.kinds) {
      if (!mine.length) continue
      mine.forEach((c, i) => {
        const { x, y, z } = c
        spot.makeRotationFromEuler(facing.set(-Math.atan(c.slope), c.yaw, 0)).setPosition(x, y, z)
        if (Math.hypot(x - camera.position.x, z - camera.position.z) < 3.4) spot.scale(NOWHERE) // never fills the picture
        for (const part of PARTS) mesh[part].setMatrixAt(i, spot)
        all.shade.setMatrixAt(n, spot)
        all.beam.setMatrixAt(n, spot)
        const light = lightOn(x, y + 1, z), dim = 1 - light[1]
        for (const g of [mesh.paint, mesh.dark]) (g.geometry.getAttribute('aLight') as THREE.BufferAttribute).setXYZW(i, ...light)
        const on = Math.max(night, dim)
        mesh.front.setColorAt(i, tint.setRGB(1, 0.94, 0.82).multiplyScalar(0.75 + on * 3.2))
        mesh.rear.setColorAt(i, tint.setRGB(1, 0.02, 0.015).multiplyScalar(0.28 + on * 0.6 + (c.braking ? 1.3 : 0)))
        all.beam.setColorAt(n, tint.setScalar(Math.max(daylight.uNight.value, dim) * 0.32))
        for (let w = 0; w < 4; w++) {
          turn.makeRotationX(c.spin).setPosition((w % 2 ? 1 : -1) * (k.wide / 2 - 0.13), 0.32, k.axles[w >> 1])
          all.wheels.setMatrixAt(n * 4 + w, turn.premultiply(spot))
          ;(all.wheels.geometry.getAttribute('aLight') as THREE.BufferAttribute).setXYZW(n * 4 + w, ...light)
        }
        n++
      })
      for (const part of PARTS) mesh[part].instanceMatrix.needsUpdate = true
      for (const g of [mesh.paint, mesh.dark]) g.geometry.getAttribute('aLight').needsUpdate = true
      mesh.front.instanceColor!.needsUpdate = mesh.rear.instanceColor!.needsUpdate = true
    }
    for (const g of [all.shade, all.beam, all.wheels]) g.instanceMatrix.needsUpdate = true
    all.beam.instanceColor!.needsUpdate = true
    all.wheels.geometry.getAttribute('aLight').needsUpdate = true
  })
  return <group ref={root} />
}
