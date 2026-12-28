import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { drawFarShade, farShade } from './farshade'
import { detail, sortCrowds, type City } from './city'
import { lit } from './glow'
import { inTown } from './land'
import { air as haze } from './post'
import { SHADE, type Gfx } from './quality'
import { setAir, type Look } from './weather'

export const SUN = new THREE.Vector3(-0.36, 0.74, -0.56).normalize()
const REACH = SHADE.across / 2, AWAY = (SHADE.deep + 1) / 2, AT = new THREE.Vector3(-88, 0, 60) // where the light is measured

/** The sky picture holds brightness up to 12 in its eight bits. */
export function readSky(img: HTMLImageElement, tint = '#fff') {
  const w = img.width, h = img.height, full = w / 2, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const from = g.getImageData(0, 0, w, h).data, to = new Uint16Array(w * full * 4), half = THREE.DataUtils.toHalfFloat, one = half(1)
  const [red, green, blue] = new THREE.Color(tint).toArray().map((k) => Array.from({ length: 256 }, (_, i) => half((i / 255) ** 3 * 12 * k)))
  for (let y = 0; y < full; y++) {
    const s = Math.min(y, h - 1) * w * 4, d = (full - 1 - y) * w * 4 // the picture stops just below the horizon
    for (let x = 0; x < w * 4; x += 4) { to[d + x] = red[from[s + x]]; to[d + x + 1] = green[from[s + x + 1]]; to[d + x + 2] = blue[from[s + x + 2]]; to[d + x + 3] = one }
  }
  const t = new THREE.DataTexture(to, w, full, THREE.RGBAFormat, THREE.HalfFloatType)
  t.mapping = THREE.EquirectangularReflectionMapping
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = THREE.RepeatWrapping
  t.needsUpdate = true
  // a small copy lights the street. It is always the same size, so that another weather needs no new shaders
  const W = 1024, H = 512, k = w / W, small = new Uint16Array(W * H * 4), from16 = THREE.DataUtils.fromHalfFloat
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
    let sum = 0
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) sum += from16(to[((y * k + j) * w + x * k + i) * 4 + c])
    small[(y * W + x) * 4 + c] = half(sum / (k * k))
  }
  const env = Object.assign(new THREE.DataTexture(small, W, H, THREE.RGBAFormat, THREE.HalfFloatType), { mapping: t.mapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, needsUpdate: true })
  t.userData.env = env
  t.addEventListener('dispose', () => env.dispose())
  return t
}

/** The sky, the sun with its shadows, and the light that the houses throw back. */
export function Light({ sky, air, street, car, gfx, onLit }: { sky: THREE.Texture; air: Look; street: City; car: React.RefObject<THREE.Group>; gfx: Gfx; onLit: () => void }) {
  const { gl, scene, camera } = useThree(), sun = useRef<THREE.DirectionalLight>(null!), places = useRef<{ town: THREE.Texture; wild: THREE.Texture }>(null), out = useRef(false), across = useRef({ a: new THREE.Vector3(), b: new THREE.Vector3() })
  useEffect(() => {
    gl.shadowMap.type = gfx.soft ? THREE.BasicShadowMap : THREE.PCFShadowMap
    street.houses.reach(gfx.houses)
    street.lake.fine(gfx.mirror)
    detail.near = gfx.near
    street.turf.much(gfx.grass)
    if (!gfx.soft) haze.shadow.value = null
  }, [gl, gfx, street])
  useEffect(() => {
    SUN.copy(air.sun)
    across.current.a.set(0, 1, 0).cross(SUN).normalize()
    setAir(air)
    sun.current.color.set(air.colour)
    sun.current.intensity = air.power
    scene.environment = sky.userData.env
    scene.background = air.flat ? air.fog : sky
    scene.backgroundIntensity = air.gain
    scene.environmentIntensity = air.gain * 1.35
    // the sun of the picture goes where the shadows say it is
    scene.backgroundRotation.y = scene.environmentRotation.y = Math.atan2(SUN.z, SUN.x) - (air.sunU - 0.5) * 2 * Math.PI
    scene.fog = new THREE.FogExp2(air.fog, air.thick)
    ;(street.halos.material as THREE.ShaderMaterial).uniforms.uHaze.value = Math.min(1, Math.max(0, (air.thick - 0.0024) / 0.012))
    street.lake.relight(sky, scene.backgroundRotation.y, air.gain, air.flat, air.fog, air.thick, SUN, sun.current.color, air.power)
    haze.sun.value.copy(SUN)
    haze.colour.value.copy(sun.current.color).multiplyScalar(air.power)
    haze.thick.value = air.flat || air.wet || air.snow || air.power < 1 ? 0 : air.night > 0 ? 0.0010 : 0.00042
    haze.night.value = air.night > 0.25 ? air.night * (0.01 + Math.min(1, Math.max(0, (air.thick - 0.0024) / 0.012)) * 0.03) : 0
    const each = (g: THREE.Object3D, f: (m: THREE.MeshStandardMaterial, o: THREE.Object3D) => void) => g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial) f(m, o) })
    each(street.group, (m) => { m.envMap = null })
    // the light only needs what stands close by, and one drawing of the shadows
    const eye = new THREE.PerspectiveCamera(170, 1)
    eye.position.copy(AT)
    eye.updateMatrixWorld()
    street.houses.update(AT)
    sortCrowds(street.crowds, eye)
    drawFarShade(gl, street.houses.group.getObjectByName('bodies')!, SUN)
    street.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material; if (m && o.receiveShadow) farShade(m) })
    each(car.current, (m) => { lit(m, true); m.envMap = null; m.envMapIntensity = 1 })
    let off = false, made: THREE.WebGLRenderTarget[] = []
    const measure = () => {
      const pm = new THREE.PMREMGenerator(gl)
      eye.position.copy(AT)
      eye.updateMatrixWorld()
      street.houses.update(AT)
      sortCrowds(street.crowds, eye)
      const probe = (y: number, where = AT) => {
        const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.3, 900, rt)
        cam.position.set(where.x, y, where.z)
        car.current.visible = false
        scene.add(cam)
        cam.update(gl, scene)
        scene.remove(cam)
        car.current.visible = true
        const t = pm.fromCubemap(rt.texture)
        rt.dispose()
        return t
      }
      sun.current.position.copy(AT).addScaledVector(SUN, AWAY)
      sun.current.target.position.copy(AT)
      sun.current.target.updateMatrixWorld()
      // once for the street, then once more so that the light bounces, for the car
      const first = probe(2.5)
      gl.shadowMap.autoUpdate = false
      each(street.group, (m) => { m.envMap = first.texture })
      const second = probe(1)
      // out of town there are no houses to be seen in the paint
      eye.position.set(-150, 0, -260)
      eye.updateMatrixWorld()
      sortCrowds(street.crowds, eye)
      const wild = probe(9, eye.position)
      gl.shadowMap.autoUpdate = true
      each(street.land.group, (m) => { m.envMap = wild.texture })
      places.current = { town: second.texture, wild: wild.texture }
      each(car.current, (m) => { m.envMap = second.texture })
      out.current = false
      pm.dispose()
      made = [first, second, wild]
    }
    // the graphics card gets all the shaders at once and works on them side by side, which is much faster than one after the other
    const like = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was = gl.getRenderTarget(), fresh = !places.current
    if (fresh) street.group.visible = car.current.visible = false
    gl.setRenderTarget(like)
    const done = gl.compileAsync(scene, camera)
    gl.setRenderTarget(was)
    done.then(() => {
      like.dispose()
      if (off) return
      street.group.visible = car.current.visible = true
      measure()
      onLit()
    })
    return () => { off = true; made.forEach((t) => t.dispose()) }
  }, [gl, scene, camera, sky, air, street, car, onLit])
  useFrame(({ camera }) => {
    const p = car.current.position, away = !inTown(p.x, p.z)
    if (places.current && away !== out.current) {
      out.current = away
      car.current.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial) m.envMap = away ? places.current!.wild : places.current!.town })
    }
    // the shadows follow the view, in whole steps of their own dots so that they do not crawl
    const s = sun.current, { a, b } = across.current, dot = (REACH * 2) / s.shadow.mapSize.x, at = s.target.position
    b.crossVectors(SUN, a)
    camera.getWorldDirection(at)
    at.y = 0
    at.normalize().multiplyScalar(REACH * 0.62).add(camera.position)
    at.y = camera.position.y - 1.5
    const u = at.dot(a), v = at.dot(b)
    at.addScaledVector(a, Math.round(u / dot) * dot - u).addScaledVector(b, Math.round(v / dot) * dot - v)
    s.position.copy(at).addScaledVector(SUN, AWAY)
    s.target.updateMatrixWorld()
    if (!gfx.soft) return
    haze.shadow.value = s.shadow.map?.depthTexture ?? null
    haze.toShadow.value.copy(s.shadow.matrix)
    if (haze.night.value) {
      // the eight nearest lamps, and the last of them fades as another comes closer
      const c = camera.position, near = street.lamps.map((l) => ({ l, d: Math.hypot(l.x - c.x, l.z - c.z) })).filter((q) => q.d < 80).sort((p, q) => p.d - q.d), end = near[8]?.d ?? 80
      haze.lamps.value.forEach((v, i) => { const q = near[i]; if (q) v.set(q.l.x, 4.4, q.l.z, Math.min(1, Math.max(0, (end - q.d) / 12))); else v.w = 0 })
    }
  }, -1)
  return (
    <directionalLight ref={sun} castShadow shadow-mapSize={[gfx.shadow, gfx.shadow]} shadow-bias={-0.00018} shadow-normalBias={0.03} shadow-radius={2}>
      <orthographicCamera attach="shadow-camera" args={[-REACH, REACH, REACH, -REACH, 1, AWAY * 2]} />
    </directionalLight>
  )
}
