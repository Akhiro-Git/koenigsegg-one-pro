import { Environment, useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { daylight, DUSK, foamMaterial, leafy, lit, seaMaterial, skyMaterial } from './daylight'
import type { buildIsland } from './land'
import { dice } from './noise'
import { airUniforms, drift, LOOKS, now, type Weather } from './weather'

function asphaltTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = c.getContext('2d')!, roll = dice(3)
  g.fillStyle = '#565553'
  g.fillRect(0, 0, 1024, 1024)
  for (const x of [270, 760]) { // slightly polished where the tyres run
    const f = g.createLinearGradient(x - 130, 0, x + 130, 0)
    f.addColorStop(0, 'rgb(0 0 0 / 0)'); f.addColorStop(0.5, 'rgb(0 0 0 / 0.13)'); f.addColorStop(1, 'rgb(0 0 0 / 0)')
    g.fillStyle = f
    g.fillRect(x - 130, 0, 260, 1024)
  }
  g.fillStyle = '#e4e2da'
  g.fillRect(26, 0, 14, 1024)
  g.fillRect(506, 0, 12, 400)
  g.fillStyle = '#d29a2c' // the yellow line on the cliff side, as in the film
  g.fillRect(985, 0, 14, 1024)
  for (let i = 0; i < 90000; i++) {
    g.fillStyle = `rgb(${roll() < 0.5 ? '0 0 0' : '255 255 255'} / ${roll() * 0.13})`
    const s = 0.5 + roll()
    g.fillRect(roll() * 1024, roll() * 1024, s, s)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Many({ shape, spots, material, tint, shadow }: { shape: THREE.BufferGeometry; spots: THREE.Matrix4[]; material: THREE.Material; tint?: [string, string]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const roll = dice(77), a = new THREE.Color(tint?.[0]), b = new THREE.Color(tint?.[1])
    spots.forEach((m, i) => {
      ref.current.setMatrixAt(i, m)
      if (tint) ref.current.setColorAt(i, new THREE.Color().lerpColors(a, b, roll()))
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [spots, tint])
  return <instancedMesh ref={ref} args={[shape, material, spots.length]} castShadow={shadow} />
}
/** Plants in plots, and other shapes in pieces, so that only what is in view gets drawn. */
const Plots = ({ plots, ...rest }: { plots: THREE.Matrix4[][]; shape: THREE.BufferGeometry; material: THREE.Material; tint?: [string, string] }) => plots.map((spots, i) => <Many key={i} spots={spots} {...rest} />)
const Pieces = ({ shapes, material, shade }: { shapes: THREE.BufferGeometry[]; material: THREE.Material; shade?: boolean }) => shapes.map((g, i) => <mesh key={i} geometry={g} material={material} receiveShadow={shade} />)
const PALMS: [string, string] = ['#5f8a34', '#7c9a3c']
const PINES: [string, string] = ['#4d6330', '#6f7f3d'], BROADS: [string, string] = ['#5c7a2e', '#83933f'], BUSHES: [string, string] = ['#66743a', '#9b9156']

export function Island({ land, night, weather, calm }: { land: ReturnType<typeof buildIsland>; night: boolean; weather: Weather; calm: boolean }) {
  const { scene } = useThree()
  useState(() => { daylight.uNight.value = night ? 1 : 0; drift(weather, 1) }) // the first picture is already in the right light
  const [rock, bumps, earth, wall] = useTexture(['./img/drive/rock.webp', './img/drive/rock-normal.webp', './img/drive/earth.webp', './img/drive/wall.webp'])
  const mat = useMemo(() => {
    const asphalt = asphaltTexture()
    for (const t of [rock, bumps, earth, wall, asphalt]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 12 }
    for (const t of [rock, earth, wall]) t.colorSpace = THREE.SRGBColorSpace
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95, ...o })
    return {
      asphalt: lit(std({ map: asphalt, roughness: 0.86 }), 'road'),
      lane: lit(std({ map: asphalt, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2 }), 'road'),
      verge: lit(std({ map: earth, color: '#d8cdb8', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }), 'land'),
      rock: lit(std({ map: rock, normalMap: bumps, normalScale: new THREE.Vector2(1.3, 1.3) }), 'shore', earth),
      hill: lit(std({ map: rock }), 'hill', earth),
      wall: lit(std({ color: '#d9d2c4', roughness: 0.9 }), 'stone'), stone: lit(std({ map: wall, color: new THREE.Color(3.6, 3.4, 3.1) }), 'stone'),
      concrete: lit(std({ color: '#b9b0a0' }), 'stone'), vault: lit(std({ color: '#a39c8f' }), 'plain'),
      green: leafy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.7 })),
      white: new THREE.MeshStandardMaterial({ color: '#e2ddd2', roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: '#3a3d40', roughness: 0.6 }),
      bulb: new THREE.MeshBasicMaterial(), strip: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(3.4) }), stud: new THREE.MeshBasicMaterial(),
      sky: skyMaterial(0), light: skyMaterial(1), sea: seaMaterial(), lake: seaMaterial(5), foam: foamMaterial(),
    }
  }, [rock, bumps, earth, wall])
  // what the car reflects is painted once for each kind of weather
  useMemo(() => {
    const l = LOOKS[weather]
    mat.light.uniforms.uAir.value.set(l.autumn, l.snow, l.rain, l.cloud)
    mat.light.uniforms.uHaze.value.set(l.haze)
  }, [mat, weather])
  const shapes = useMemo(() => ({
    pole: new THREE.CylinderGeometry(0.06, 0.09, 7, 8).translate(0, 3.5, 0),
    arm: new THREE.BoxGeometry(2.4, 0.08, 0.1).translate(-1.15, 6.95, 0),
    bulb: new THREE.BoxGeometry(0.7, 0.05, 0.22).translate(-2.1, 6.87, 0),
    strip: new THREE.BoxGeometry(0.35, 0.08, 4), stud: new THREE.BoxGeometry(0.05, 0.1, 0.16),
  }), [])

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05), n = daylight.uNight, goal = night ? 1 : 0
    n.value = calm ? goal : n.value + Math.max(-dt / 1.8, Math.min(dt / 1.8, goal - n.value))
    daylight.uTime.value += calm ? 0 : dt
    const k = n.value * n.value * (3 - 2 * n.value)
    drift(weather, calm ? 1 : 1 - Math.exp(-1.3 * dt))
    const fog = scene.fog as THREE.Fog
    fog.color.lerpColors(airUniforms.uHaze.value, DUSK, k)
    fog.near = now.near
    fog.far = now.far
    mat.lake.uniforms.uIce.value = now.snow
    scene.environmentIntensity = 1 + (0.09 - 1) * k
    mat.bulb.color.setRGB(1, 0.72, 0.42).multiplyScalar(0.5 + 5 * k)
    mat.stud.color.setRGB(1, 0.30, 0.10).multiplyScalar(0.5 + 1.1 * k)
    scene.getObjectByName('sky')?.position.copy(camera.position)
  })

  return (
    <>
      <fog attach="fog" args={['#c3d3de', 250, 4200]} />
      <Environment key={weather} resolution={512} frames={1}><mesh material={mat.light}><sphereGeometry args={[50, 48, 32]} /></mesh></Environment>
      <mesh name="sky" material={mat.sky} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[6000, 48, 32]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} material={mat.sea}><circleGeometry args={[6500, 64]} /></mesh>
      <mesh geometry={land.foam} material={mat.foam} renderOrder={1} />
      <mesh geometry={land.lake} material={mat.lake} />
      <Pieces shapes={land.hills} material={mat.hill} />
      <Pieces shapes={land.sides} material={mat.verge} shade />
      <Pieces shapes={land.lanes} material={mat.lane} shade />
      <mesh geometry={land.inland} material={mat.rock} />
      <mesh geometry={land.seaward} material={mat.rock} />
      <mesh geometry={land.hood} material={mat.rock} />
      <mesh geometry={land.verge} material={mat.verge} receiveShadow />
      <mesh geometry={land.asphalt} material={mat.asphalt} receiveShadow />
      <mesh geometry={land.wall} material={mat.wall} />
      <mesh geometry={land.portals} material={mat.stone} />
      <mesh geometry={land.vault} material={mat.vault} />
      <mesh geometry={land.deck} material={mat.concrete} />
      <mesh geometry={land.pier} material={mat.concrete} />
      <mesh geometry={land.legs} material={mat.white} />
      <mesh geometry={land.wires} material={mat.white} />
      <Plots shape={land.broad} plots={land.broads.plots} material={mat.green} tint={BROADS} />
      <Plots shape={land.pine} plots={land.pines.plots} material={mat.green} tint={PINES} />
      <Plots shape={land.bush} plots={land.bushes} material={mat.green} tint={BUSHES} />
      <Plots shape={land.bush} plots={land.shore} material={mat.green} tint={BUSHES} />
      <Many shape={land.palm} spots={land.palms} material={mat.green} tint={PALMS} />
      <Many shape={shapes.pole} spots={land.posts} material={mat.metal} />
      <Many shape={shapes.arm} spots={land.posts} material={mat.metal} />
      <Many shape={shapes.bulb} spots={land.posts} material={mat.bulb} />
      <Many shape={shapes.strip} spots={land.strips} material={mat.strip} />
      <Many shape={shapes.stud} spots={land.studs} material={mat.stud} />
    </>
  )
}
