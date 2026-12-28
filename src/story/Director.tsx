import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { sound } from '../lib/sound'
import { roadFilm } from './RoadFilm'
import { look } from './look'
import { ACCENTS, PAINTS, WHEELS, type Spec } from '../car/options'
import { setRoom } from '../scene/Studio'
import { paintAt, ramp, shotAt, stateAt, story, tyresAt } from './timeline'

const RAD = Math.PI / 180

/** Reads the scroll position once per frame and moves the camera, lights and car to match. */
const target = new THREE.Color()

export function Director({ calm, spec }: { calm: boolean; spec: Spec }) {
  const { camera, scene, invalidate } = useThree()
  const size = useThree((s) => s.size)
  const orbit = useMemo(() => ({ az: 0, el: 0, zoom: 0 }), [])
  const env = useMemo(() => ({ glass: false, painted: false, over: null as string | null }), [])
  useEffect(() => {
    story.wake = invalidate
    invalidate()
  }, [invalidate, spec])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    const follow = calm ? 1 : 1 - Math.exp(-dt * 9)
    story.p += (story.target - story.p) * follow
    if (Math.abs(story.target - story.p) < 0.0004) story.p = story.target
    const p = story.p, s = stateAt(p), shot = shotAt(p)

    // a drag only counts while the configurator is on screen
    const free = p > 8.95 && p < 9.98 ? 1 : 0
    const k = calm ? 1 : 1 - Math.exp(-dt * 7)
    for (const a of ['az', 'el', 'zoom'] as const) orbit[a] += (story.orbit[a] * free - orbit[a]) * k

    const aspect = size.width / size.height
    const tall = aspect < 1
    const pull = 1 + (Math.max(1, 1.5 / aspect) - 1) * shot.wide
    const d = shot.d * Math.min(pull, 3.3) * Math.exp(-orbit.zoom)
    const az = (shot.az + orbit.az) * RAD
    const el = THREE.MathUtils.clamp(shot.el + orbit.el, 1.5, 88) * RAD
    const shake = calm ? 0 : s.launch * 0.007
    const cam = camera as THREE.PerspectiveCamera
    cam.position.set(
      shot.t[0] + Math.sin(az) * Math.cos(el) * d + (Math.random() - 0.5) * shake,
      shot.t[1] + Math.sin(el) * d + (Math.random() - 0.5) * shake,
      shot.t[2] + Math.cos(az) * Math.cos(el) * d,
    )
    cam.position.y = Math.max(cam.position.y, 0.14)
    cam.lookAt(...shot.t)
    cam.fov = shot.fov
    // leave room for the words: sideways on a wide screen, upwards on a tall one
    const lift = (p > 8.7 && p < 10 ? 0.17 : p > 2 ? 0.13 : 0.02) + Math.max(0, p - 10.32) * 1.27 // on a phone the car leaves ahead of the form's words
    cam.setViewOffset(size.width, size.height, tall ? 0 : -shot.sx * size.width, tall ? lift * size.height : 0, size.width, size.height)

    // nothing in the studio needs drawing while the film covers it
    roadFilm.show(p)
    scene.visible = !roadFilm.covers
    setRoom(scene, s.dark, s.power, 1 - s.ghost * 0.5)
    document.documentElement.classList.toggle('dark', roadFilm.shown && s.road.open > 0.5 ? s.road.gone < 0.5 : s.dark > 0.45)
    document.documentElement.classList.toggle('at-form', p > 10.35)

    // colours ease towards the visitor's choice, so a click never snaps
    const paint = paintAt(p)
    const fade = calm || !env.painted ? 1 : 1 - Math.exp(-dt * 6)
    const jump = paint.over !== env.over
    env.over = paint.over
    env.painted = true
    const chosen = PAINTS[paint.over ?? spec.paint]
    look.uUnder.value.set(PAINTS[paint.under].color)
    let settling = 0
    for (const [u, hex, k] of [[look.uPaint, chosen.color, jump ? 1 : fade], [look.uAccent, ACCENTS[spec.accent].color, fade], [look.uWheel, WHEELS[spec.wheel].color, fade]] as const) {
      target.set(hex)
      u.value.lerp(target, k)
      settling += Math.abs(u.value.r - target.r) + Math.abs(u.value.g - target.g) + Math.abs(u.value.b - target.b)
    }
    look.uAccentMR.value.set(ACCENTS[spec.accent].metalness, ACCENTS[spec.accent].roughness)
    look.uWheelMR.value.set(WHEELS[spec.wheel].metalness, WHEELS[spec.wheel].roughness)
    look.uBare.value = paint.bare
    look.uFlow.value = THREE.MathUtils.lerp(2.75, -2.75, paint.flow)

    look.uTrace.value = THREE.MathUtils.lerp(-2.7, 2.8, s.trace)
    look.uRim.value = s.rim
    look.uGhost.value = s.ghost
    look.uCabin.value = Math.max(s.cabin, 0.15)
    look.uHead.value = s.head * (0.32 + s.dark * 1.2)
    look.uTail.value = s.tail
    if (!calm) look.uSpin.value = (look.uSpin.value + dt * (s.launch * 34 + s.wind * 14)) % (Math.PI * 2)
    const glass = s.ghost > 0.02
    if (glass !== env.glass) {
      env.glass = glass
      const car = scene.getObjectByName('car')
      car?.children.forEach((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material
        if (car.userData.glass.includes(m)) m.depthWrite = !glass
      })
    }
    const out = roadFilm.shown ? s.road.open * (1 - s.road.gone) : 0
    // a deep idle, hardly there behind the words. It stays behind when the car drives off, and does not come back for the colours
    const idle = p > 1.1 && p < 8 ? (0.35 + 0.65 * Math.max(s.ghost, 1 - ramp(p, 1.5, 1.9))) * (1 - 0.85 * s.wind) * (1 - out) : 0
    sound.follow(p, idle)
    sound.road(out * (1 - s.road.sundown), out * s.road.sundown, tyresAt(s.road.frame))
    sound.wind(s.wind)

    const moving = story.p !== story.target || settling > 0.004 || Math.abs(story.orbit.az * free - orbit.az) + Math.abs(story.orbit.el * free - orbit.el) + Math.abs(story.orbit.zoom * free - orbit.zoom) * 50 > 0.01
    if (!calm && (moving || s.launch > 0.01 || s.air > 0.01 || s.ghost > 0.01)) invalidate()
  }, -1)
  return null
}
