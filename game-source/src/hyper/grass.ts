/** Grass that grows around the camera in three rings: fine blades close by, coarser tufts further out. */
import * as THREE from 'three/webgpu'
import { coverOn, landOn } from './earth'
import { light, noise, still, T, toView, type N } from './kit'
import { P } from './phone'
import { inView, thin } from './thin'
import { trodden } from './tracks'
import { dice, HALF, NET } from './world'
const { attribute, vec2, vec3, float, mix, smoothstep, varying, uint, hash, sin, cos, uniform, step } = T
// beyond the end of the map nobody knows how high the land is, so nothing grows there
const MIDDLE = vec2(NET.x0 + ((NET.nx - 1) * NET.step) / 2, NET.z0 + ((NET.nz - 1) * NET.step) / 2), HALFWAY = vec2(((NET.nx - 1) * NET.step) / 2 - 3, ((NET.nz - 1) * NET.step) / 2 - 3)

const RINGS = P.grass

function tuft(o: (typeof RINGS)[number], seed: number) {
  const r = dice(seed), pos: number[] = [], mid: number[] = [], index: number[] = []
  for (let b = 0; b < o.blades; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * o.cell * 0.72, bx = Math.cos(a) * d, bz = Math.sin(a) * d, turn = r() * 6.283, lean = 0.12 + r() * 0.5, tall = 0.55 + r() * 0.6, tone = r(), way = r() * 6.283
    const J = o.joints, base = pos.length / 3
    for (let j = 0; j <= J; j++) {
      const t = j / (J + 1), w = o.wide * (1 - t * 0.45), cx = bx + Math.cos(way) * lean * t * t * tall * 0.5, cz = bz + Math.sin(way) * lean * t * t * tall * 0.5
      for (const s of [-1, 1]) { pos.push(cx + Math.cos(turn) * w * s, t * tall, cz + Math.sin(turn) * w * s); mid.push(t, tone, way) }
      if (j) { const k = base + j * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k) }
    }
    pos.push(bx + Math.cos(way) * lean * tall * 0.5, tall, bz + Math.sin(way) * lean * tall * 0.5); mid.push(1, tone, way)
    const k = base + J * 2; index.push(k, k + 1, k + 2)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBlade', new THREE.Float32BufferAttribute(mid, 3)); g.setIndex(index)
  return g
}

export function buildGrass() {
  const group = new THREE.Group(), centre = uniform(new THREE.Vector2()), eye = uniform(new THREE.Vector2())
  RINGS.forEach((o, k) => {
    const g = tuft(o, 31 + k), m = new THREE.MeshSSSNodeMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide })
    const grown = (i: N) => {
      const cell = vec2(float(i.mod(uint(o.n))), float(i.div(uint(o.n)))).sub(o.n / 2).add(centre.div(o.cell).floor())
      const id = cell.x.add(4000).toUint().add(cell.y.add(4000).toUint().mul(uint(7919))).mul(uint(3)), h1 = hash(id), h2 = hash(id.add(uint(1))), h3 = hash(id.add(uint(2)))
      const p = cell.add(vec2(h1, h2)).mul(o.cell), land = landOn(p), cover = coverOn(p).level(0), n = noise(p.div(23)).level(0), n2 = noise(p.div(5.3)).level(0)
      const d = p.distance(eye), road = land.y.sub(HALF)
      // none on the road, short beside it, thin under the trees and on the shore
      const grow = step(p.sub(MIDDLE).abs().sub(HALFWAY).x.max(p.sub(MIDDLE).abs().sub(HALFWAY).y), 0).mul(smoothstep(0.02, 0.5, road.add(n2.y.sub(0.5).mul(0.5))).mul(smoothstep(0.75, 1.45, land.x.add(n2.x.sub(0.5).mul(0.5)))).mul(cover.y.mul(0.72).oneMinus()).mul(smoothstep(0.75, 0.4, cover.z.add(h3.sub(0.5).mul(0.3)))))
      const ring = smoothstep(o.from - (o.from ? 2.5 : 1), o.from, d).mul(smoothstep(o.to, o.to * 0.8, d)).mul(k === 0 ? 1 : 1)
      const damp = smoothstep(0.3, 0.75, cover.x.add(n2.z.sub(0.5).mul(0.5)))
      const tall = mix(mix(0.50, 0.37, damp), 0.13, smoothstep(2.6, 0.4, road)).mul(n.y.mul(0.9).add(0.4)).mul(smoothstep(0.28, 0.72, n2.y).mul(0.85).add(0.3)).mul(h3.mul(h3).mul(0.95).add(0.55)).mul(grow).mul(ring)
      return { h1, h2, h3, p, land, n, damp, tall }
    }
    const { h1, h2, h3, p, land, n, damp, tall } = grown(thin(g, o.n * o.n, (i) => { const q = grown(i); return q.tall.greaterThan(0.02).and(inView(q.p.x, q.land.x.add(0.4), q.p.y, o.cell + 0.6)) }))
    const b = attribute('aBlade', 'vec3'), v = T.positionGeometry, a = h2.mul(6.283), cs = cos(a), sn = sin(a)
    const gust = noise(p.div(61).sub(light.time.mul(vec2(0.085, 0.045)))).level(0).x.mul(0.6).add(noise(p.div(19).sub(light.time.mul(vec2(0.21, 0.11)))).level(0).y.mul(0.4)).sub(0.28).max(0).mul(1.5).toVar(), bend = sin(light.time.mul(2.3).add(p.x.mul(0.6)).add(h1.mul(4))).mul(0.12).add(gust.mul(0.85)).mul(light.wind).mul(b.x.mul(b.x)).mul(tall)
    // where the car went, the blades lie flat, most of them the same way
    const trod = trodden(p).toVar(), lie = trod.w.mul(h3.mul(0.24).add(0.84)).clamp(0, 1).toVar(), down = lie.mul(lie.mul(0.35).add(0.60)).oneMinus(), way = trod.z.sub(0.02).div(0.96).mul(Math.PI * 2).add(h1.sub(0.5).mul(1.1)).toVar(), flat = vec2(sin(way), cos(way)).mul(lie), fall = flat.mul(v.y.mul(tall).mul(0.85))
    const x = v.x.mul(cs).add(v.z.mul(sn)), z = v.z.mul(cs).sub(v.x.mul(sn)), live = tall.greaterThan(0.02).select(1.0, 0.0)
    m.positionNode = vec3(p.x.add(x.mul(live)).add(bend.mul(down)).add(fall.x), land.x.add(v.y.mul(tall).mul(down)).add(lie.mul(0.012)).sub(live.oneMinus().mul(3)), p.y.add(z.mul(live)).add(bend.mul(0.5).mul(down)).add(fall.y))
    const t = varying(b.x), tone = varying(b.y), wet = varying(damp), patch = varying(n.z), sheen = varying(gust.mul(light.wind)), rnd = varying(h1), pressed = varying(lie), lean = varying(flat)
    const gold = mix(vec3(0.40, 0.245, 0.085), vec3(0.62, 0.455, 0.215), tone.mul(0.6).add(rnd.mul(0.4))).mul(patch.mul(0.7).add(0.62)), green = mix(vec3(0.075, 0.105, 0.02), vec3(0.19, 0.20, 0.05), tone)
    const c0 = mix(gold, mix(green, gold, smoothstep(0.86, 0.95, tone)), wet), c = c0.mul(sheen.mul(t).mul(0.42).add(0.88))
    m.colorNode = mix(c.mul(t.mul(0.75).add(0.28)).mul(pressed.mul(pressed).mul(-0.5).add(1)), vec3(0.70, 0.74, 0.80), light.snow.mul(smoothstep(0.15, 0.9, t.add(rnd.mul(0.4)))).mul(0.9))
    const w = varying(vec3(cos(b.z.add(a)), 0, sin(b.z.add(a))))
    m.normalNode = toView(vec3(0, 1, 0).add(w.mul(0.42)).add(vec3(lean.x, 0, lean.y).mul(0.75)).normalize())
    m.thicknessColorNode = c.mul(t.mul(0.8).add(0.1))
    m.thicknessDistortionNode = float(0.2); m.thicknessAmbientNode = float(0.12); m.thicknessAttenuationNode = float(0.3); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(1.4)
    m.mrtNode = still
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false; mesh.receiveShadow = true
    mesh.userData.ahead = (o.n * o.cell) / 2 - o.to * 0.98
    group.add(mesh)
  })
  return {
    group,
    update(cam: THREE.PerspectiveCamera) { eye.value.set(cam.position.x, cam.position.z); centre.value.copy(eye.value) },
  }
}
