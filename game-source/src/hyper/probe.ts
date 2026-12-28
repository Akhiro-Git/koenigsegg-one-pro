/** What the cars mirror: the road, the land, the trees, the sky and the other cars, drawn all around the car for every picture. */
import * as THREE from 'three/webgpu'
import { coverOn, lake } from './earth'
import { light, noise, snowed, T, type N } from './kit'
import { rest } from './calm'
import { join, squares } from './merge'
import { P } from './phone'
import { HALF, LAKE } from './world'
const { attribute, uniform, vec3, vec4, float, cubeTexture, positionWorld, normalWorldGeometry, clearcoatRoughness, mix, smoothstep, abs, step, fract, select, mrt, diffuseColor, varying } = T

const SIZE = P.probe
const target = new THREE.CubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
const ORDER = [0, 2, 4, 1, 3, 5]
const spot = uniform(new THREE.Vector3()), ground = uniform(0)

/** The light that arrives at a shiny surface from the live picture around the car. `open` says how much of the world the surface can see. */
class Around extends (THREE.TempNode as unknown as new (type: string) => N) {
  open: N
  coat: number
  constructor(open: N, coat: number) { super('vec3'); this.open = open; this.coat = coat }
  setup(builder: N) {
    const d = builder.context.getUV(this, builder), rough = builder.context.getTextureLevel(this), coated = rough === clearcoatRoughness
    // downward looks end on the ground close by, so the lines of the road slide over the right part of the sills
    const from = positionWorld.sub(spot), t = positionWorld.y.sub(ground).max(0.02).div(d.y.negate().max(0.015)).min(40), near = from.add(d.mul(t)), at = select(d.y.lessThan(-0.015), near, d)
    const c = cubeTexture(target.texture, at).level(float(rough).mul(float(rough).mul(-0.7).add(1.7)).mul(Math.log2(SIZE)).min(6.4)).rgb
    return c.mul(this.open).mul(coated ? this.coat : 1)
  }
}
export const around = (open: N = float(1), coat = 1.5) => new Around(open, coat) as unknown as THREE.Node<'vec3'>
/** The picture around the car, seen in a direction. */
export const mirrored = (d: N, level: N) => cubeTexture(target.texture, d).level(level).rgb
/** Marks a surface as polished, so that the later steps leave its reflections alone. */
export const polished = mrt({ albedo: vec4(diffuseColor.rgb, 0) })

export function buildProbe(renderer: THREE.WebGPURenderer, o: { earth: THREE.Object3D; road: THREE.Object3D; places: THREE.Mesh[]; trees: THREE.Object3D; distant: THREE.Object3D; look: (d: N) => N; sky: (d: N) => N; cars: { g: THREE.Object3D; m: { parts: { body: THREE.BufferGeometry }[] }; data: { paint: THREE.Color }; x: number; z: number }[] }) {
  const scene = new THREE.Scene(), camera = new THREE.CubeCamera(0.35, 7000, target as never)
  let small!: THREE.Mesh, large!: THREE.Mesh, water!: THREE.Mesh
  const n = normalWorldGeometry, lit = (c: N, shade: N) => snowed(c, n.y, float(0.6), 0.9).mul(light.sunColor.mul(n.dot(light.sun).max(0)).mul(shade).add(light.sky.mul(n.y.mul(0.4).add(0.6)))).div(Math.PI)
  const p = positionWorld.xz, map = coverOn(p), n1 = noise(p.div(9)), gap = map.w.mul(1.5).oneMinus().clamp(0, 1), dapple = mix(1, smoothstep(0.35, 0.6, n1.y.add(gap.sub(0.5).mul(0.6))), smoothstep(0, 0.12, map.w))
  // the same land and road as in the picture, in fewer pieces
  const put = (g: THREE.BufferGeometry, m: THREE.Material) => { const c = new THREE.Mesh(g, m); c.matrixAutoUpdate = false; scene.add(c); rest(c); return c }
  const copy = (from: THREE.Object3D, m: THREE.Material, names: string[], only: (o: THREE.Mesh) => boolean) => {
    for (const l of squares((from.children as THREE.Mesh[]).filter((s) => s.isMesh && !(s as THREE.InstancedMesh).isInstancedMesh && only(s)), 520)) put(join(l.map((s) => s.geometry), names), m)
  }
  {
    const m = new THREE.MeshBasicNodeMaterial(), gold = mix(vec3(0.26, 0.165, 0.065), vec3(0.34, 0.24, 0.105), n1.x), green = vec3(0.075, 0.09, 0.024)
    m.colorNode = lit(mix(mix(mix(gold, green, smoothstep(0.35, 0.7, map.x)), vec3(0.17, 0.095, 0.035), smoothstep(0.3, 0.7, map.y)), vec3(0.15, 0.14, 0.13), smoothstep(0.35, 0.6, map.z)).mul(n1.z.mul(0.6).add(0.7)), dapple)
    copy(o.earth, m, ['position', 'normal'], (s) => s.name !== 'lake' && s.name !== 'far')
    const f = new THREE.MeshBasicNodeMaterial()
    f.colorNode = mix(lit(mix(vec3(0.16, 0.12, 0.055), vec3(0.45), smoothstep(420, 700, positionWorld.y)), float(1)), o.look(vec3(0.6, 0.08, 0.6).normalize()), 0.4)
    // on the car the mountains are tiny, so one point in nine is enough there; the lake shows them in full
    const { geometry: g } = o.earth.children.find((s) => s.name === 'far') as THREE.Mesh, few = new THREE.BufferGeometry(), [R, A] = P.far, index: number[] = []
    for (let r = 0; r < R; r += 3) for (let a = 0; a < A; a += 3) { const k = r * (A + 1) + a, b = Math.min(R, r + 3) * (A + 1) + a; index.push(k, k + 3, b, b, k + 3, b + 3) }
    few.setAttribute('position', g.attributes.position); few.setAttribute('normal', g.attributes.normal); few.setIndex(index)
    small = put(few, f); large = put(g, f); small.frustumCulled = large.frustumCulled = false
    const l = new THREE.MeshBasicNodeMaterial()
    l.colorNode = o.look(vec3(0.5, 0.35, 0.5).normalize()).mul(0.25)
    const s = o.earth.children.find((q) => q.name === 'lake') as THREE.Mesh
    water = put(s.geometry, l); s.updateMatrix(); water.matrix.copy(s.matrix)
  }
  {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), at = varying(attribute('aAt', 'vec3')), side = abs(at.x)
    const edge = smoothstep(0.09, 0.05, abs(side.sub(HALF - 0.32))), mid = smoothstep(0.09, 0.05, side).mul(step(fract(at.y.div(12)), 0.42)), under = positionWorld.xz.distance(spot.xz)
    m.colorNode = lit(mix(vec3(0.115, 0.113, 0.11).mul(n1.w.mul(0.3).add(0.85)), vec3(0.42), edge.max(mid).mul(0.75)), dapple).mul(smoothstep(0.7, 2.7, under).mul(0.9).add(0.1))
    copy(o.road, m, ['position', 'normal', 'aAt'], (s) => !!s.geometry.getAttribute('aAt'))
  }
  /** Houses and the like. In the paint of the car they are only seen while they are near. */
  const stand: THREE.Mesh[] = []
  {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), t = attribute('aTint', 'vec3')
    m.maskNode = positionWorld.y.greaterThan(0) // what stands under water is not in the mirror
    // wood is told by its nearly white tint, which would be too light here
    m.colorNode = lit(mix(t, t.mul(vec3(0.36, 0.23, 0.105)), step(0.3, t.y).mul(step(t.y, 1.5))), float(1)).add(t.mul(step(2.5, t.y)).mul(mix(float(1.6), 0.6, light.night))) // lamps shine by themselves
    const still = o.places.filter((s) => !s.matrixAutoUpdate)
    for (const l of squares(still, 300)) { const c = put(join(l.map((s) => s.geometry), ['position', 'normal', 'aTint'], l.map((s) => s.matrixWorld)), m); c.geometry.computeBoundingSphere(); stand.push(c) }
    for (const s of o.places) if (s.matrixAutoUpdate) { const c = new THREE.Mesh(s.geometry, m); c.matrixAutoUpdate = false; c.matrix = c.matrixWorld = s.matrixWorld; c.matrixWorldAutoUpdate = false; scene.add(c) }
  }
  scene.add(o.trees)
  const sky = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false }), d = positionWorld.sub(spot).normalize(), k = d.dot(light.sun).max(0)
  sky.colorNode = o.sky(d).add(light.sunColor.mul(k.pow(2600).mul(2.2).add(k.pow(180).mul(0.1))))
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6500, 48, 24), sky)
  dome.frustumCulled = false; dome.renderOrder = 10
  scene.add(dome)
  // the other cars, plainly painted
  const paint = T.each(new THREE.Color()).onObjectUpdate(({ object }: N, self: N) => { self.value.copy(object.userData.paint) }), body = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), tone = attribute('aTone', 'vec4'), type = attribute('aKind', 'vec4').z.mul(255 / 50)
  body.colorNode = varying(mix(tone.rgb.mul(tone.rgb), paint, smoothstep(0.5, 0.3, abs(type.sub(1))))).mul(light.sunColor.mul(n.dot(light.sun).max(0)).add(light.sky.mul(1.6)).div(Math.PI)).add(vec3(n.y.max(0).mul(0.05)))
  const others = o.cars.map((c) => { const s = new THREE.Mesh(c.m.parts[2].body, body); s.userData.paint = c.data.paint; s.matrixAutoUpdate = false; scene.add(s); return s })
  large.visible = false
  let turn = 0
  const mirrorCam = new THREE.PerspectiveCamera(), flat = new THREE.Frustum(), ball = new THREE.Sphere(new THREE.Vector3(LAKE.x, 0, LAKE.z), Math.max(LAKE.wide, LAKE.long) * 1.1), M = new THREE.Matrix4(), ahead = new THREE.Vector3()
  return {
    target, scene,
    /** The world upside down, as the lake shows it to this camera. */
    lake(cam: THREE.PerspectiveCamera) {
      flat.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), THREE.WebGPUCoordinateSystem, true)
      if (!flat.intersectsSphere(ball)) return
      cam.getWorldDirection(ahead)
      Object.assign(mirrorCam, { fov: cam.fov + 4, aspect: cam.aspect, near: 0.5, far: 16000 }); mirrorCam.updateProjectionMatrix()
      mirrorCam.position.set(cam.position.x, -cam.position.y, cam.position.z); mirrorCam.up.set(0, -1, 0)
      mirrorCam.lookAt(cam.position.x + ahead.x, -cam.position.y - ahead.y, cam.position.z + ahead.z); mirrorCam.updateMatrixWorld()
      for (const c of stand) c.visible = true
      water.visible = small.visible = false; o.distant.visible = large.visible = true
      const was = renderer.getRenderTarget()
      renderer.setRenderTarget(lake.map); renderer.render(scene, mirrorCam); renderer.setRenderTarget(was)
      lake.view.value.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse)
      water.visible = small.visible = true; o.distant.visible = large.visible = false
    },
    /** Draws everything around this place anew. */
    draw(x: number, y: number, z: number, floor: number, all: boolean) {
      spot.value.set(x, y, z); ground.value = floor; camera.position.set(x, y, z); dome.position.copy(camera.position); dome.updateMatrixWorld()
      o.cars.forEach((c, i) => { const s = others[i]; s.visible = Math.hypot(c.x - x, c.z - z) < 70; if (s.visible) { c.g.updateMatrixWorld(); s.matrix.copy(c.g.matrixWorld); s.matrixWorldNeedsUpdate = true } })
      if (camera.coordinateSystem !== renderer.coordinateSystem) { camera.coordinateSystem = renderer.coordinateSystem; camera.updateCoordinateSystem() }
      camera.updateMatrixWorld()
      for (const c of stand) { const b = c.geometry.boundingSphere!; c.visible = b.center.distanceTo(camera.position) < b.radius + 60 }
      // two sides for every picture, opposite ones, so each side is new again after three of them
      const was = renderer.getRenderTarget(), faces = all ? [0, 1, 2, 3, 4, 5] : P.sides > 1 ? [turn * 2, turn * 2 + 1] : [ORDER[turn]]
      turn = (turn + 1) % (6 / P.sides)
      faces.forEach((f, i) => {
        target.texture.mipmapsAutoUpdate = i === faces.length - 1 && (all || P.sides > 1 || !turn) // the blurred versions of all six, once they are all new
        renderer.setRenderTarget(target, f); renderer.render(scene, camera.children[f] as THREE.Camera)
      })
      renderer.setRenderTarget(was)
    },
  }
}
