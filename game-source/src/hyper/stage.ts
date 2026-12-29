/** Puts the world together and draws it. */
import { calm, rest } from './calm'
import { savedLook } from './look'
import * as THREE from 'three/webgpu'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { DEFAULT_SPEC } from '../car/options'
import { buildCar } from './car'
import { buildEarth, cover } from './earth'
import { gather } from './crowd'
import { buildEdge } from './edge'
import { buildFlora } from './flora'
import { buildGrass } from './grass'
import { drawn, jobs, light, T, track } from './kit'
import { giveUpGpu, GL } from './level'
import { wetLens } from './lens'
import { buildLoose } from './loose'
import { buildPost, FEET, LEFT } from './post'
import { P, PHONE } from './phone'
import { buildProbe } from './probe'
import { buildBirds } from './birds'
import { buildPlaces } from './places'
import { buildRoadside } from './roadside'
import { buildRamps } from './stunts'
import { buildLights } from './lights'
import { buildSummit } from './summit'
import { buildVillage } from './village'
import { buildWorkshop } from './workshop'
import { gatherGlows } from './lamps'
import { buildRoad } from './road'
import { sunny } from './clouds'
import { buildSky } from './sky'
import { sortOut } from './thin'
import { drawTracks } from './tracks'
import { lookOf, setAir, type Air } from './weather'
import { buildTraffic } from './traffic'
import { buildForest } from './trees'
import { survey } from './survey'
import { inShop, NET, SHOP } from './world'
const indoors = (p: { x: number; z: number }) => { const [a, b] = inShop(p.x, p.z); return Math.abs(a) < SHOP.wide / 2 && Math.abs(b) < SHOP.long / 2 + 0.4 }

/** Lets the page show what has changed before the next long piece of work. A hidden page draws nothing, so the wait has an end. */
const pause = () => new Promise<void>((go) => { const t = setTimeout(go, 80); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); go() })) })
/** `say` hears what is being done and how much of all the loading is finished, from 0 to 1. The shares follow the time each part takes. */
export async function buildStage(canvas: HTMLCanvasElement, say: (what: string, done: number) => void = () => {}, o: { scale?: number; gi?: boolean; taa?: boolean; shadow?: number; air?: Air; clouds?: number } = {}) {
  if (GL && !document.createElement('canvas').getContext('webgl2')) throw new Error('no-webgpu')
  const l = GL ? null : (await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }))!.limits
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, reversedDepthBuffer: true, powerPreference: 'high-performance', forceWebGL: GL, ...(l && { requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(P.textures, l.maxSampledTexturesPerShaderStage), ...(PHONE ? {} : { maxBufferSize: l.maxBufferSize, maxStorageBufferBindingSize: l.maxStorageBufferBindingSize }) } }) } as ConstructorParameters<typeof THREE.WebGPURenderer>[0])
  await renderer.init()
  const quiet = calm(renderer)
  if (!GL && (renderer.backend as { isWebGLBackend?: boolean }).isWebGLBackend) { if (giveUpGpu()) return new Promise<never>(() => {}); throw new Error('no-webgpu') }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 1, renderer.reversedDepthBuffer ? 0.12 : 0.2, 16000)
  say('Shaping the land', 0.05)
  const { trees } = await survey((k) => say('Shaping the land', 0.05 + 0.07 * k))
  // the ground under the trees is darker, also where no shadow is drawn
  const shade = new Float32Array(NET.nx * NET.nz)
  for (const t of trees) { const i = Math.round((t.x - NET.x0) / NET.step), j = Math.round((t.z - NET.z0) / NET.step); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (j + b) * NET.nx + i + a; if (shade[k] !== undefined) shade[k] += a || b ? 0.22 : 0.4 } }
  cover(shade)
  await pause()
  const sky = buildSky(renderer, o.clouds)
  const earth = await buildEarth((k) => { say('Shaping the land', 0.12 + 0.18 * k); return pause() }), road = buildRoad()
  scene.add(sky.dome, earth, road)
  say('Growing the grass', 0.31); await pause()
  const grass = buildGrass()
  scene.add(grass.group)
  const flora = buildFlora()
  scene.add(flora.group)
  say('Building the roadside', 0.32); await pause()
  const roadside = buildRoadside()
  scene.add(roadside.group)
  say('Building the house', 0.36); await pause()
  const places = buildPlaces()
  const ramps = buildRamps(), lights = buildLights(places.solid), summit = buildSummit(places.solid), village = buildVillage(), shop = buildWorkshop(), tinted = (g: THREE.Object3D) => { const l: THREE.Mesh[] = []; g.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && q.geometry.getAttribute('aTint')) { q.updateWorldMatrix(true, false); q.matrixAutoUpdate = false; l.push(q) } }); return l }
  scene.add(places.group, ramps.group, lights.group, summit.group, village.group, shop.group)
  const birds = buildBirds(), edge = buildEdge()
  scene.add(birds.mesh, edge.mesh)
  say('Planting the trees', 0.38); await pause()
  const forest = await buildForest(renderer, trees)
  scene.add(forest.group)
  say('Fetching your car', 0.42); await pause()
  const car = await buildCar()
  car.dress(savedLook(DEFAULT_SPEC))
  scene.add(car.group)
  say('Fetching the other cars', 0.45); await pause()
  const traffic = await buildTraffic()
  scene.add(traffic.group)
  let here = 0
  await Promise.all(jobs.map((j) => j.then(() => say('Fetching the pictures', 0.47 + (0.02 * ++here) / jobs.length))))
  await pause()

  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(o.shadow ?? P.shadow.size, o.shadow ?? P.shadow.size)
  sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.03; sun.shadow.radius = 1.6
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 900
  sun.shadow.camera.layers.enable(2)
  const csm = new CSMShadowNode(sun, { cascades: P.shadow.sheets, maxFar: P.shadow.far, mode: 'custom', lightMargin: 160, customSplitsCallback: (_n: number, _a: number, _f: number, t: number[]) => { t.push(...P.shadow.split) } } as never)
  csm.fade = true
  ;(sun.shadow as unknown as { shadowNode: unknown }).shadowNode = csm
  sun.position.copy(sky.sun).multiplyScalar(400)
  scene.add(sun, sun.target)
  // the clouds take some of the sun away from the land under them
  ;(sun as unknown as { colorNode: unknown }).colorNode = light.sunColor.mul(sunny(T.positionWorld))
  const probe = buildProbe(renderer, { earth, road, trees: forest.mirrored, distant: forest.distant, places: [...places.plain, ...shop.plain, ...tinted(summit.near), ...tinted(village.group), ...tinted(ramps.group)], look: sky.look, sky: sky.full, cars: traffic.cars })
  const loose = buildLoose(), post = buildPost(renderer, scene, camera, sky.look, loose, o)
  // New parts of the car, before anybody sees them. Translating their materials is done aside, but the graphics card only finishes one when it
  // draws it for the first time. So each is drawn once, one in every few pictures: a single triangle, hidden inside the closed car.
  const waiting: (() => void)[] = [], pictures = async (k: number) => { while (k--) await new Promise<void>((go) => waiting.push(go)) }
  car.trim.warm = car.bay.warm = async (parts) => {
    const g = car.group, known = new Set<unknown>(); g.traverse((q) => known.add((q as THREE.Mesh).material))
    g.add(...parts); const done = post.pass.compileAsync(renderer); g.remove(...parts); await done
    const each: THREE.Mesh[] = []
    for (const q of parts) q.traverse((c) => { const o = c as THREE.Mesh; if (!o.isMesh || known.has(o.material)) return; known.add(o.material); const m = new THREE.Mesh(o.geometry, o.material); m.frustumCulled = false; m.receiveShadow = o.receiveShadow; m.renderOrder = -6; m.name = 'First'; each.push(m) })
    for (const m of each) {
      const { start, count } = m.geometry.drawRange
      m.geometry.setDrawRange(0, 3); g.add(m); await pictures(1); g.remove(m); m.geometry.setDrawRange(start, count); await drawn(renderer); await pictures(2)
    }
  }
  let expose = 0.64, now = lookOf({ sky: 'clear', hour: 'day' })
  const change = async (air: Air) => {
    const l = lookOf(air)
    scene.environment = await sky.change(l)
    setAir(l); sun.color.copy(light.sunColor.value); expose = l.expose; now = l; post.air(l)
    const on = l.night
    car.light.head.value = 0.3 + on * 7; for (const c of traffic.cars) c.data.lamps = 0.8 + on * 6
    cut = true
  }
  // what usually hides other things is drawn first, and the ground and the sky last
  const order = (g: THREE.Object3D, k: number) => g.traverse((o) => { if (!o.renderOrder) o.renderOrder = k })
  order(car.group, -6); order(traffic.group, -5); order(places.group, -1); order(roadside.group, -1); order(ramps.group, -1); order(lights.group, -1); order(summit.group, -1); order(village.group, -1); order(shop.group, -1); order(grass.group, -1); order(flora.group, -1); order(earth, 1)
  // the land and what stands on it never moves, so its place is worked out once
  for (const g of [earth, road, roadside.group, ramps.group, lights.group, village.group, shop.group, grass.group, flora.group, forest.group]) g.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false })
  // what was built beside the road only throws a shadow while it is near: far away nobody sees it, and each one costs a little
  const casting = [ramps.group, lights.group, summit.group, village.group, shop.group].flatMap((g) => { const l: { o: THREE.Mesh; at: THREE.Vector3; far: number }[] = []; g.updateMatrixWorld(true); g.traverse((q) => { const o = q as THREE.Mesh; if (!o.isMesh || !o.castShadow || (o as unknown as THREE.InstancedMesh).isInstancedMesh) return; o.geometry.computeBoundingSphere(); const b = o.geometry.boundingSphere!.clone().applyMatrix4(o.matrixWorld); l.push({ o, at: b.center, far: b.radius + (g === village.group ? 60 : 90) }) }); return l })
  rest(earth, road, roadside.group, ramps.group, lights.group, village.group, shop.group)
  let cut = true, fresh = 3, n = 0, before = 0
  const seen = new THREE.Vector3(), spot = new THREE.Vector3()
  let moving = 0, warming = false
  say('Lighting the sky', 0.49); await pause()
  await change(o.air ?? { sky: 'clear', hour: 'day' })
  /** The first time something is drawn, the graphics card has to get ready for it, which can take seconds. So all of it is drawn
   *  once here, one kind of thing after the other, also what stands behind the camera. `frame` draws a whole picture. */
  const warm = async (frame: () => void) => {
    traffic.sample(true)
    const parts = scene.children.filter((q) => !(q as THREE.Light).isLight && q !== sun.target), held: [THREE.Object3D, THREE.Object3D][] = [], loose: THREE.Object3D[] = [], known = new Set<unknown>(), all = new Set<unknown>()
    const once = async () => {
      cut = true
      ;(renderer as unknown as { _nodes: { nodeFrame: { update(): void } } })._nodes.nodeFrame.update()
      frame()
      await drawn(renderer)
    }
    for (const q of parts) q.traverse((c) => { if (c.frustumCulled) { loose.push(c); c.frustumCulled = false } })
    for (const q of parts) q.traverse((c) => { const m = (c as THREE.Mesh).material; if (m) for (const k of [m].flat()) all.add(k) })
    for (const q of parts) if (q.children.length > 1) { for (const c of q.children) held.push([q, c]); q.children = [] } else if (q.children.length || (q as THREE.Mesh).isMesh) { held.push([scene, q]); scene.children.splice(scene.children.indexOf(q), 1) }
    warming = true
    try {
      say('Getting the picture ready', 0.51); await pause()
      await once()
      while (held.length) {
        // everything up to the next material that has not been drawn yet
        let fresh = false
        while (held.length) {
          let own = false
          held[0][1].traverse((c) => { const m = (c as THREE.Mesh).material; if (m && [m].flat().some((k) => !known.has(k))) own = true })
          if (own && fresh) break
          if (own) { fresh = true; held[0][1].traverse((c) => { const m = (c as THREE.Mesh).material; if (m) for (const k of [m].flat()) known.add(k) }) }
          const [to, c] = held.shift()!
          to.children.push(c)
        }
        await once()
        say('Getting the picture ready', 0.55 + 0.41 * (known.size / all.size)); await pause()
      }
    } finally {
      warming = false
      for (const [to, c] of held) to.children.push(c)
      for (const c of loose) c.frustumCulled = true
      traffic.sample(false)
    }
    // a few whole pictures, until they come quickly one after the other
    let quick = 0, was = performance.now()
    for (let i = 0; i < 40 && quick < 4; i++) { await once(); const now = performance.now(); quick = now - was < 60 && i > 3 ? quick + 1 : 0; was = now; say('Getting the picture ready', Math.min(0.99, 0.96 + i * 0.004)) }
    cut = true
  }
  return {
    warm, quiet,
    renderer, scene, camera, car, traffic, forest, grass, flora, roadside, places, shop, birds, edge, post, csm, trees, sky, probe, loose,
    change, expose: () => expose, look: () => now,
    cut() { cut = true },
    size(w: number, h: number, ratio = 1) { quiet.wake(); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (csm.camera) csm.updateFrustums() },
    /** `still`: in photo mode, where no time passes. */
    draw(t: number, still = false) {
      light.time.value = t
      camera.updateMatrixWorld()
      sky.dome.position.copy(camera.position); sky.update(camera.position)
      sun.target.position.copy(camera.position); sun.position.copy(sky.sun).multiplyScalar(400).add(camera.position)
      track(camera, cut)
      if (cut) fresh = 3
      quiet.next(); if (fresh > 0 || warming) quiet.wake()
      if (fresh > 0) { fresh--; post.forget() }
      cut = false
      // the shadows far from the camera hardly change from one picture to the next, so they take turns
      n++
      if (n % 12 === 1 || fresh > 1 || warming) for (const c of casting) c.o.castShadow = warming || c.at.distanceTo(camera.position) < c.far
      csm.lights.forEach((l, i) => { const s = (l as THREE.DirectionalLight).shadow; s.autoUpdate = false; if (i) s.camera.layers.enable(3); if (!i || fresh > 0 || n % 4 === (i === 1 ? 0 : 1) || (i === 1 && P.shadow.turns === 2 && n % 4 === 2)) s.needsUpdate = true })
      post.lamps(car.group, traffic.cars, camera, car.light.tail.value, car.bay.open)
      const at = car.group.position, by = traffic.cars.filter((c) => c.g.visible).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))
      LEFT.a.value.copy(FEET[0].a.value); LEFT.b.value.copy(FEET[0].b.value); if (fresh > 0) LEFT.b.value.w = 0
      FEET.forEach((f, i) => { const c = by[i - 1]; if (!i) { const a = car.group.rotation.setFromQuaternion(car.group.quaternion, 'YXZ').y; f.a.value.set(at.x, at.z, Math.sin(a), Math.cos(a)); f.b.value.set(0.92, 2.15, at.y, 1) } else if (c) { f.a.value.set(c.x, c.z, Math.sin(c.yaw), Math.cos(c.yaw)); f.b.value.set(c.wide, c.half, c.g.position.y, 1) } else f.b.value.w = 0 })
      drawTracks(renderer, at.x, at.z)
      const step = t - before
      wetLens(Math.min(0.05, Math.max(0, t - before)), indoors(camera.position) ? 0 : now.rain, still ? 0 : seen.distanceTo(camera.position) / Math.max(0.001, t - before)); seen.copy(camera.position); before = t
      moving += (Math.min(90, spot.distanceTo(at) / Math.max(0.004, step)) - moving) * 0.2; spot.copy(at); birds.update(at.x, at.z, moving); edge.update(at.x, at.y + 0.6, at.z, expose)
      loose.update(camera, renderer.domElement.height, now.rain, now.flakes)
      forest.update(camera, at, 26 + 17 / Math.max(0.06, Math.tan(Math.asin(Math.min(0.99, light.sun.value.y))))); gather(camera); grass.update(camera); flora.update(camera); roadside.update(camera.position); places.update(camera.position, t); ramps.update(camera.position); lights.update(camera.position); summit.update(camera.position, t); village.update(camera.position); shop.update(camera.position); if (warming) for (const g of [places.group, ramps.group, lights.group, summit.group, village.group, shop.group]) { g.visible = true; for (const c of g.children) c.visible = true } gatherGlows(camera.position, now.night, t)
      sortOut(renderer, camera)
      forest.distant.visible = false
      probe.draw(at.x, at.y + 0.75, at.z, at.y, fresh > 0)
      // the lake keeps the view its picture was taken from, so a new one for every second picture is enough
      if (n % (camera.position.y > 60 ? 8 : P.lakeTurn) === 1 || fresh > 0) probe.lake(camera) // from high up it changes slowly
      post.render()
      for (const go of waiting.splice(0)) go()
    },
  }
}
