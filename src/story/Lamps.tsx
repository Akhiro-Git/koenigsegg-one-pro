import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { stateAt, story } from './timeline'

const FRONT = [0.76, 0.57, 1.86], REAR = [0.7, 0.68, -2.06]

/** The haze around the light bar, the flare around each lamp and the light it throws on the floor. */
export function Lamps() {
  const { root, front, rear, pool } = useMemo(() => {
    const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
      draw(c.getContext('2d')!)
      return new THREE.CanvasTexture(c)
    }
    const glow = paint(256, 256, (g) => {
      const r = g.createRadialGradient(128, 128, 0, 128, 128, 128)
      for (let i = 0; i <= 20; i++) r.addColorStop(i / 20, `rgba(255,255,255,${0.8 * (1 - i / 20) ** 5})`)
      g.fillStyle = r
      g.fillRect(0, 0, 256, 256)
    })
    const make = (color: string) => new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false })
    const front = make('#f4f3ff'), rear = make('#ff1230')
    const pool = new THREE.MeshBasicMaterial({ map: glow, color: '#efeeff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
    const root = new THREE.Group()
    for (const side of [1, -1]) {
      for (const [m, [x, y, z], w, h] of [[front, FRONT, 0.9, 0.9], [rear, REAR, 0.95, 0.6]] as const) {
        const s = new THREE.Sprite(m)
        s.position.set(x * side, y, z)
        s.scale.set(w, h, 1)
        root.add(s)
      }
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6), pool)
      floor.rotation.x = -Math.PI / 2
      floor.position.set(0.75 * side, 0.006, 4.3)
      root.add(floor)
    }
    const haze = new THREE.Sprite(rear)
    haze.position.set(0, 0.735, -2.06)
    haze.scale.set(2.4, 0.42, 1)
    root.add(haze)
    return { root, front, rear, pool }
  }, [])
  useFrame(({ camera }) => {
    const s = stateAt(story.p)
    const facing = camera.position.z / camera.position.length()
    front.opacity = s.head * THREE.MathUtils.smoothstep(facing, 0, 0.7) * s.dark * 0.8
    rear.opacity = Math.min(1, s.tail * 0.08) * THREE.MathUtils.smoothstep(-facing, 0, 0.6) * s.dark
    pool.opacity = s.head * 0.3 * s.dark * (1 - s.power * 0.6)
  })
  return <primitive object={root} />
}
