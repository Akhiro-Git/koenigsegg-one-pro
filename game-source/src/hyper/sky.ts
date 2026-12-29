import * as THREE from 'three/webgpu'
import { BASE, light, T, type N } from './kit'
import { buildClouds } from './clouds'
import type { Look } from './weather'
import { START } from './world'
const { Fn, vec2, vec3, float, texture, positionWorld, cameraPosition, uniform, mix, smoothstep, time } = T
void time

/** Where the sun stands, as seen from above: over the lake and a little ahead when the drive starts. */
const AZ = Math.atan2(0.42, -0.9)
/** Half the width of the moon in the sky (about 0.8 degrees), with the empty rim of its picture. */
const MOON = 0.0165

export function buildSky(renderer: THREE.WebGPURenderer, size?: number) {
  const clouds = buildClouds(renderer, size), eye = new THREE.Vector3(START.x, START.y + 1.5, START.z)
  const sun = new THREE.Vector3(), turn = uniform(0), max = uniform(24), tint = uniform(new THREE.Color(1, 1, 1)), disc = uniform(1), /** At night the last light of the evening in the photograph is held back. */ calm = uniform(0), bounce = uniform(new THREE.Color())
  const map = new THREE.Texture()
  map.wrapS = THREE.RepeatWrapping; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter
  const had = new Map<string, Promise<HTMLImageElement | ImageBitmap>>(), load = (file: string) => { let p = had.get(file); if (!p) { p = new THREE.TextureLoader().loadAsync(`${BASE}${file}.webp`).then((t) => t.image as HTMLImageElement); had.set(file, p) } return p }
  /** The sky in a direction, without the sun. */
  const look = Fn(([d]: N[]) => {
    const u = d.z.atan(d.x).div(2 * Math.PI).add(0.5).add(turn), v = d.y.clamp(-1, 1).asin().div(Math.PI).add(1 / 32).div(0.5 + 1 / 32).max(0.004)
    const c = texture(map, vec2(u, v)).level(0).rgb
    const l = c.mul(c).mul(c).mul(max).mul(tint)
    return l.div(l.b.mul(calm).add(1))
  })
  /** The same with the clouds in front of it. */
  const full = Fn(([d]: N[]) => { const c = clouds.sample(d); return look(d).mul(c.w).add(c.xyz) })
  // the moon stands where the light of the night comes from, a little larger than life. It hides the stars behind it
  const moon = uniform(0), side = uniform(new THREE.Vector3(1, 0, 0)), rise = uniform(new THREE.Vector3(0, 1, 0)), face = new THREE.TextureLoader().load(`${BASE}moon.webp`)
  face.anisotropy = 4
  const lune = (d: N, k: N) => { const c = texture(face, vec2(d.dot(side), d.dot(rise)).div(k.max(0.5)).div(MOON).mul(0.5).add(0.5)), on = smoothstep(0.98, 0.99, k).mul(moon); return { hides: c.a.mul(on).mul(0.35), shine: c.rgb.mul(c.rgb).mul(c.a).mul(vec3(1, 0.97, 0.90)).mul(on).mul(0.62).add(light.sunColor.mul(moon).mul(k.max(0).pow(5200).mul(0.28).add(k.max(0).pow(700).mul(0.09)))) } }
  // a sky for the eye, with the sun in it
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false })
  const d = positionWorld.sub(cameraPosition).normalize(), k = d.dot(light.sun)
  const veil = clouds.sample(d), at = lune(d, k)
  m.colorNode = look(d).mul(at.hides.oneMinus()).add(at.shine).mul(veil.w).add(veil.xyz).add(light.sunColor.mul(veil.w.pow(1.5)).mul(smoothstep(0.99994, 0.99998, k).mul(900).mul(disc).add(k.max(0).pow(2600).mul(2.2).mul(disc)).add(k.max(0).pow(180).mul(0.1))))
  const dome = new THREE.Mesh(new THREE.SphereGeometry(15000, 48, 24), m)
  dome.frustumCulled = false; dome.renderOrder = 10
  // the same sky for the light that comes from all around, with lit ground under it
  const e = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }), dir = positionWorld.normalize()
  const earth = bounce
  e.colorNode = mix(earth.mul(mix(float(0.55), 1, smoothstep(-0.9, -0.05, dir.y))), full(dir), smoothstep(-0.03, 0.015, dir.y))
  const room = new THREE.Scene()
  room.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), e))
  const maker = new THREE.PMREMGenerator(renderer)
  let made: ReturnType<typeof maker.fromScene> | undefined
  return {
    dome, look, full, sun, clouds,
    update(cam: THREE.Vector3) { eye.copy(cam); clouds.update(cam) },
    /** Puts up another sky. Gives back the light that comes from all around. */
    async change(s: Look) {
      map.image = await load(s.file); map.needsUpdate = true
      const el = (s.elev * Math.PI) / 180
      sun.set(Math.cos(AZ) * Math.cos(el), Math.sin(el), Math.sin(AZ) * Math.cos(el))
      light.sun.value.copy(sun); light.sunColor.value.setRGB(...s.sun); light.sky.value.setRGB(...s.sky)
      moon.value = s.moon; side.value.set(-sun.z, 0, sun.x).normalize(); rise.value.crossVectors(side.value, sun).normalize()
      turn.value = s.u - 0.5 - AZ / (2 * Math.PI); max.value = s.max; tint.value.setRGB(...s.tint); disc.value = s.disc; calm.value = s.file === 'sky_night' ? 16 : 0
      const E = [0, 1, 2].map((i) => (s.sun[i] * Math.sin(el) * 0.75 + s.sky[i]) / Math.PI), g = s.snow ? [0.6, 0.62, 0.66] : [0.27, 0.215, 0.12]
      bounce.value.setRGB(E[0] * g[0], E[1] * g[1], E[2] * g[2])
      await clouds.set(s, eye)
      made = maker.fromScene(room, 0, 0.1, 100, made ? { renderTarget: made } as never : undefined)
      return made.texture
    },
  }
}
