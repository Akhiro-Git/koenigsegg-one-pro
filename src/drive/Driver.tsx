import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { ACCENTS, PAINTS, WHEELS, type Spec } from '../car/options'
import { Model } from '../car/Model'
import { look } from '../story/look'
import { shift, type driveSound } from './engine'
import { daylight } from './daylight'
import { watchKeys } from './keys'
import { lightOn } from './land'
import { forest, settle, SINKS, stepBody, type Trunk } from './body'
import { stepThings, type Thing } from './loose'
import type { Trail } from './Trail'
import { settleView, view, watchView } from './view'
import { blow, wind } from './wind'
import { still, TOP_SPEED, type Motion } from './physics'
import { addSteering, isWheel, outside, steer } from './steering'
import { groundAt, road, SUN, tracks } from './track'
import { passing, stepTraffic, type Other } from './traffic'
import { now } from './weather'

/** drive.html?at=700 starts further round the island, for checking one place. */
const START = Math.abs(parseInt(new URLSearchParams(location.search).get('at') ?? '60') || 0) % road.length, LANE = -3.1
/** drive.html?spot=-110,-300,2 starts anywhere: x, z and which way to face. */
const SPOT = new URLSearchParams(location.search).get('spot')?.split(',').map(Number)
const DAY = new THREE.Color('#fff0d8'), MOON = new THREE.Color('#9db8ff')
const PARKED = { gas: 0, brake: 0, steer: 0, hand: true }
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt)

export function Driver({ spec, going, calm, speedo, marker, sound, onNight, onWeather, cars, trunks, things, trail, ride, onRadio }: { things: Thing[]; trail: Trail; onRadio: () => void; cars: Other[]; trunks: Trunk[]; ride: RefObject<{ vx: number; vz: number; open: number }>; onNight: () => void; onWeather: () => void; spec: Spec; going: boolean; calm: boolean; sound: RefObject<ReturnType<typeof driveSound> | null>; speedo: RefObject<HTMLElement | null>; marker: RefObject<SVGGElement | null> }) {
  const { camera, gl } = useThree()
  const body = useRef<THREE.Group>(null!), sun = useRef<THREE.DirectionalLight>(null!), lamp = useRef<THREE.SpotLight>(null!)
  const glows = useMemo(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (let i = 0; i <= 16; i++) r.addColorStop(i / 16, `rgba(255,255,255,${(1 - i / 16) ** 4})`)
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
    const map = new THREE.CanvasTexture(c), shared = { map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }
    return { front: new THREE.SpriteMaterial({ ...shared, color: '#f4f3ff' }), rear: new THREE.SpriteMaterial({ ...shared, color: '#ff1220' }), pool: new THREE.MeshBasicMaterial({ ...shared, color: '#ff1418' }) }
  }, [])
  // the soft shade beneath the car, drawn for the site's studio floor
  const shade = useTexture('./img/floor.png')
  const under = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uShade: { value: shade } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D uShade;
      void main() {
        vec2 e = smoothstep(vec2(0.0), vec2(0.12), vUv) * smoothstep(vec2(1.0), vec2(0.88), vUv);
        gl_FragColor = vec4(vec3(0.012), (1.0 - pow(texture2D(uShade, vUv).r, 1.25)) * e.x * e.y * 0.96);
      }`,
  }), [shade])
  const g = useMemo(() => {
    const p = road[START]
    const m: Motion = SPOT ? still(SPOT[0], SPOT[1], SPOT[2] ?? 0) : still(p.x + Math.cos(p.yaw) * LANE, p.z - Math.sin(p.yaw) * LANE, p.yaw)
    return { m, body: settle(m), hurt: 0, aim: m.yaw, high: 0, look: 0, gears: { gear: 0, revs: 0.12 }, gas: 0, pitch: 0, roll: 0, shake: 0, far: 0, tail: 0, cut: true }
  }, [])
  const around = useMemo(() => forest(trunks), [trunks])
  const back = useMemo(() => () => {
    // onto the nearest road, facing the way the car was already going
    const t = tracks.reduce((a, b) => (b.nearest(g.m.x, g.m.z).far < a.nearest(g.m.x, g.m.z).far ? b : a)), near = t.nearest(g.m.x, g.m.z), p = t.closed ? near : t.spot(Math.max(5, Math.min(t.count - 7, near.at)))
    const turned = Math.cos(g.m.yaw - p.yaw) < 0, lane = t.dirt ? 0 : turned ? -LANE : LANE
    g.m = still(p.x + Math.cos(p.yaw) * lane, p.z - Math.sin(p.yaw) * lane, p.yaw + (turned ? Math.PI : 0))
    g.body = settle(g.m)
    g.cut = true
  }, [g])
  const keys = useRef<ReturnType<typeof watchKeys>>(null)

  useEffect(() => {
    if (!going) return
    keys.current = watchKeys(back, onNight, onWeather, onRadio)
    return () => { keys.current?.stop(); keys.current = null }
  }, [going, back, onNight, onWeather, onRadio])
  useEffect(() => (going ? watchView(gl.domElement.parentElement!) : undefined), [going, gl])

  useLayoutEffect(() => {
    look.uPaint.value.set(PAINTS[spec.paint].color)
    look.uUnder.value.set(PAINTS[spec.paint].color)
    look.uAccent.value.set(ACCENTS[spec.accent].color)
    look.uWheel.value.set(WHEELS[spec.wheel].color)
    look.uAccentMR.value.set(ACCENTS[spec.accent].metalness, ACCENTS[spec.accent].roughness)
    look.uWheelMR.value.set(WHEELS[spec.wheel].metalness, WHEELS[spec.wheel].roughness)
    look.uBare.value = 0
    look.uFlow.value = -9
    look.uCabin.value = 0.15
    const car = body.current.getObjectByName('car')!
    addSteering(car)
    for (const o of car.children as THREE.Mesh[]) o.castShadow = ['Body', 'Base', 'Tyre', 'OutCarbonFiber'].some((n) => (o.material as THREE.Material).name === n)
    sun.current.target = body.current
    lamp.current.target = body.current.getObjectByName('ahead')!
  }, [spec])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), m = g.m, c = keys.current?.read() ?? PARKED
    blow(now, calm ? 0 : dt)
    const dry = g.body.ground.depth < 0.35, fell = Math.min(0, g.body.rise)
    const { knock, scrape, rough } = stepBody(m, g.body, c, now, around, dt)
    if (dry && g.body.ground.depth >= 0.35) {
      const force = Math.min(1, (Math.abs(m.speed) - fell * 2) / 26)
      if (force > 0.12) sound.current?.splash(force)
      trail.splash(m, g.body.ground.y + g.body.ground.depth, force)
    }
    if (g.body.sunk > SINKS) return back()
    const kicked = stepThings(things, m, g.body.y, now.snow > 0.6, dt)
    const { ground } = g.body, met = stepTraffic(cars, m, g.body.y, Math.max(now.snow, now.rain * 0.4), dt), bump = Math.max(knock, met.knock, kicked)
    if (bump > 0.1) sound.current?.hit(bump)
    if (met.honk > 0 && going) sound.current?.honk(met.honk)
    const by = passing(cars, m)
    sound.current?.pass(by.near, by.side)
    g.hurt = Math.max(g.hurt, bump)
    g.hurt *= Math.exp(-6 * dt)
    const pace = Math.abs(m.speed), fast = Math.min(1, pace / TOP_SPEED)

    // the body leans and dips on its springs while the wheels stay flat on the road
    g.pitch += (THREE.MathUtils.clamp(-m.push * 0.0014, -0.018, 0.022) - g.pitch) * ease(7, dt)
    g.roll += (THREE.MathUtils.clamp(m.turn * m.speed * 0.0017, -0.03, 0.03) - g.roll) * ease(6, dt)
    g.shake += (rough - g.shake) * ease(10, dt)
    const t = performance.now() / 1000, jog = calm ? 0 : g.shake * 0.011 // the body trembles over rough ground
    const car = body.current
    car.position.set(m.x, g.body.y, m.z)
    car.rotation.set(-Math.atan(g.body.nose), m.yaw, Math.atan(g.body.side), 'YXZ')
    const pitch = g.pitch + jog * Math.sin(t * 47), roll = g.roll + jog * Math.sin(t * 39 + 2)
    for (const o of car.getObjectByName('car')!.children) if (!isWheel(o)) o.rotation.set(pitch, 0, roll)
    steer.uSteer.value = m.wheel
    look.uSpin.value = (look.uSpin.value + (m.speed / Math.max(0.2, look.uAxles.value.y)) * dt) % (Math.PI * 2)
    const slowing = (c.brake && m.speed > 0.3) || (c.hand && going)
    g.tail += ((slowing ? 1.5 : 0.35) - g.tail) * ease(18, dt)
    const [shine, open, lamps, tunnel] = lightOn(m.x, g.body.y + 1, m.z), night = daylight.uNight.value
    outside.uOutside.value += (Math.min(1, 0.16 + 0.42 * open * open + 0.42 * Math.max(shine, Math.max(night, now.cloud * 0.85) * open)) - outside.uOutside.value) * ease(10, dt)
    outside.uLamps.value += (tunnel * 1.5 + night * (0.12 + lamps * 0.75) - outside.uLamps.value) * ease(14, dt)
    const beam = Math.max(night, 1 - open, now.rain * 0.6, now.snow * 0.45)
    look.uHead.value = 0.45 + beam * 1.1
    lamp.current.intensity = 1500 * Math.max(night, 1 - open, beam * 0.25)
    glows.front.opacity = 0.55 * beam
    glows.rear.opacity = (0.16 + g.tail * 0.34) * beam
    glows.pool.opacity = 0.3 * beam * (g.tail - 0.1)
    sun.current.color.lerpColors(DAY, MOON, night)
    sun.current.intensity = (3.3 + (0.16 - 3.3) * night) * (1 - now.cloud * (0.7 - 0.5 * night))
    sun.current.shadow.intensity = 1 - now.cloud * 0.6
    look.uTail.value = g.tail

    // the camera follows where the car is heading, a little late, so you see it turn
    const drift = pace > 3 ? Math.atan2(m.slip, pace) * 0.5 : 0
    let gap = m.yaw + drift - g.aim
    gap = Math.atan2(Math.sin(gap), Math.cos(gap))
    if (g.cut) { g.aim += gap; g.far = 0 } else g.aim += gap * ease(4.2, dt)
    g.far += ((calm ? 0 : THREE.MathUtils.clamp(m.push * 0.06, -0.5, 0.7)) - g.far) * ease(3, dt)
    const cam = camera as THREE.PerspectiveCamera, tall = Math.min(1.75, Math.max(1, 1.2 / cam.aspect))
    settleView(pace, dt)
    // turned by hand, the camera goes round the car itself. Otherwise it looks a little ahead
    const round = Math.min(1, Math.hypot(Math.atan2(Math.sin(view.az), Math.cos(view.az)), view.el * 1.4) * 1.2), way = g.aim + view.az, front = 5 * (1 - round)
    const d = (6.7 + g.far) * tall * view.zoom * Math.cos(Math.max(0, view.el)), shake = calm ? 0 : Math.max(0, fast - 0.45) * 0.022
    const jolt = shake + (calm ? 0 : g.hurt * 0.12 + g.shake * 0.02)
    let cx = m.x - Math.sin(way) * d, cz = m.z - Math.cos(way) * d
    // beside walls and cliffs the camera stays over the road
    const on = ground.coast, p = road[on.index]
    let floor = groundAt(cx, cz, g.body.y + 1.5, now.snow > 0.6)
    if (Math.abs(on.off) < 9 && g.body.y < on.y + 3 && Math.abs(floor.coast.off) > 7.3 && (floor.coast.off < 0 || ground.under || p.cliff > 0.05 || p.gap > 0.05)) {
      const b = floor.coast, out = Math.abs(b.off) - 7.3
      cx -= Math.cos(b.yaw) * out * Math.sign(b.off)
      cz += Math.sin(b.yaw) * out * Math.sign(b.off)
      floor = groundAt(cx, cz, g.body.y + 1.5, now.snow > 0.6)
    }
    // it rides on the slope the car is on, but above whatever is beneath it
    const down = floor.depth ? floor.y + floor.depth : floor.y, rides = THREE.MathUtils.clamp(down, g.body.y - 3.2, g.body.y + 2.2)
    const ahead = groundAt(m.x + Math.sin(way) * 5, m.z + Math.cos(way) * 5, g.body.y + 1.5, now.snow > 0.6).y
    const goal = rides * 0.6 + g.body.y * 0.4 - g.body.y, sight = THREE.MathUtils.clamp(ahead - g.body.y, -2, 2) * 0.8
    if (g.cut) { g.high = goal; g.look = sight } else { g.high += (goal - g.high) * ease(7, dt); g.look += (sight - g.look) * ease(7, dt) }
    g.cut = false
    const cy = Math.max(g.body.y + g.high * (1 - round * 0.6) + (1.95 + (view.zoom - 1) * 0.8) * tall + Math.sin(view.el) * 6.7 * tall * view.zoom, down + 0.55)
    cam.position.set(cx + (Math.random() - 0.5) * jolt, cy + (Math.random() - 0.5) * jolt, cz)
    cam.lookAt(m.x + Math.sin(way) * front, g.body.y + g.look * (1 - round) + 0.95 - 0.3 * round, m.z + Math.cos(way) * front)
    cam.fov = 50 + (calm ? 0 : 24 * fast ** 0.8)
    cam.updateProjectionMatrix()
    sun.current.position.set(m.x, g.body.y, m.z).addScaledVector(SUN, 30)

    const gas = c.gas || (c.brake && m.speed < 0) ? 1 : 0, gear = g.gears.gear, was = g.gears.revs
    shift(g.gears, m.speed, gas)
    if (going && was > 0.6 && ((g.gas && !gas) || g.gears.gear > gear)) sound.current?.pop(g.gears.gear > gear ? 0.4 : 0.9)
    g.gas = gas
    sound.current?.set(g.gears.revs, gas, fast, Math.max(scrape, THREE.MathUtils.clamp((Math.abs(m.slip) - 2.5) / 6, 0, 1) * (ground.surface === 'road' && !g.body.air ? 1 - 0.8 * now.snow : 0)))
    sound.current?.ground(rough, now.rain, now.snow, ground.under ? 0 : Math.min(1, Math.hypot(wind.x, wind.z) / 16))
    trail.step(m, g.body, going ? c.gas : 0, slowing, dt)
    // snow settles on the car while it stands, and blows off at speed
    const frost = now.snow > 0.5 && !ground.under ? Math.max(0, 1 - pace / 26) : 0
    outside.uFrost.value += Math.sign(frost - outside.uFrost.value) * Math.min(Math.abs(frost - outside.uFrost.value), dt / (frost > outside.uFrost.value ? 22 : 5))
    Object.assign(ride.current, { vx: m.vx, vz: m.vz, open: ground.under ? 0 : 1 })
    sound.current?.place(night, 1 - open)
    marker.current?.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.z.toFixed(1)}) rotate(${((-m.yaw * 180) / Math.PI).toFixed(1)})`)
    if (speedo.current) speedo.current.textContent = String(Math.round(pace * 3.6))
  })

  return (
    <>
      <directionalLight ref={sun} color="#fff1dc" intensity={3.1} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-radius={3}>
        <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 5, 60]} />
      </directionalLight>
      <group ref={body}>
        <Model />
        <mesh rotation-x={-Math.PI / 2} position-y={0.012} material={under} renderOrder={-5}><planeGeometry args={[6, 9]} /></mesh>
        <spotLight ref={lamp} position={[0, 0.72, 2.3]} color="#eef1ff" angle={0.5} penumbra={0.9} decay={1.45} distance={220} />
        <object3D name="ahead" position={[0, 0.25, 22]} />
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, -3.5]} material={glows.pool} renderOrder={-4}><planeGeometry args={[4.6, 4.2]} /></mesh>
        {[1, -1].map((x) => (
          <group key={x}>
            <sprite material={glows.front} position={[0.76 * x, 0.57, 1.95]} scale={0.9} />
            <sprite material={glows.rear} position={[0.7 * x, 0.68, -2.12]} scale={[1.1, 0.7, 1]} />
          </group>
        ))}
      </group>
    </>
  )
}
