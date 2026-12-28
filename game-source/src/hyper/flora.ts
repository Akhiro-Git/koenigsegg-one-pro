/** Wildflowers in the grass, and leaves that have fallen from the trees. Both grow around the camera, like the grass. */
import * as THREE from 'three/webgpu'
import { coverOn, landOn } from './earth'
import { light, noise, still, T, toView, type N } from './kit'
import { P } from './phone'
import { inView, thin } from './thin'
import { trodden } from './tracks'
import { dice, HALF } from './world'
const { attribute, vec2, vec3, float, mix, smoothstep, varying, uint, hash, sin, cos, uniform, abs, step, select } = T

const eye = uniform(new THREE.Vector2())
/** One place of the grid that moves with the camera, with its own random numbers. */
const place = (i: N, cell: number, n: number, salt: number) => {
  const c = vec2(float(i.mod(uint(n))), float(i.div(uint(n)))).sub(n / 2).add(eye.div(cell).floor()), id = c.x.add(4000).toUint().add(c.y.add(4000).toUint().mul(uint(7919))).add(uint(salt)), h = [0, 1, 2, 3].map((k) => hash(id.mul(uint(4)).add(uint(k)))) as N[]
  return { p: c.add(vec2(h[0], h[1])).mul(cell), h }
}
const gust = (p: N) => noise(p.div(61).sub(light.time.mul(vec2(0.085, 0.045)))).level(0).x.mul(0.6).add(noise(p.div(19).sub(light.time.mul(vec2(0.21, 0.11)))).level(0).y.mul(0.4)).sub(0.28).max(0).mul(1.5)

// ---- flowers: three stems in a clump. A point knows its stem, whether it is stalk, petal or heart, and where on the petal it is
function clump(petals: number, stems: number, seed: number) {
  const r = dice(seed), pos: number[] = [], part: number[] = [], stem: number[] = [], index: number[] = []
  for (let s = 0; s < stems; s++) {
    const a = r() * 6.283, d = 0.05 + r() * 0.24, root = [Math.cos(a) * d, Math.sin(a) * d, 0.62 + r() * 0.5, r()], put = (x: number, y: number, z: number, k: number) => { pos.push(x, y, z); part.push(k); stem.push(...root); return pos.length / 3 - 1 }
    // stalk: two thin strips that cross
    for (const [cx, cz] of [[1, 0], [0, 1]]) { let last = -1; for (let j = 0; j <= 3; j++) { const u = put(-cx, j / 3, -cz, 0); put(cx, j / 3, cz, 0); if (last >= 0) index.push(last, last + 1, u, last + 1, u + 1, u); last = u } }
    // petals: x is the angle, y how far out, z the side
    for (let k = 0; k < petals; k++) {
      const w = (k + (r() - 0.5) * 0.25) / petals, m = [[0.12, 0.35], [0.55, 1], [0.86, 0.72]].map(([t, side]) => [put(w, t, -side, 1), put(w, t, side, 1)]), tip = put(w, 1, 0, 1)
      for (let j = 0; j < 2; j++) index.push(m[j][0], m[j][1], m[j + 1][0], m[j][1], m[j + 1][1], m[j + 1][0])
      index.push(m[2][0], m[2][1], tip)
    }
    const top = put(0, 0, 0, 2), ring = Array.from({ length: 7 }, (_, k) => put(k / 7, 1, 0, 2))
    ring.forEach((q, k) => index.push(top, q, ring[(k + 1) % 7]))
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setAttribute('aStem', new THREE.Float32BufferAttribute(stem, 4)); g.setIndex(index)
  return g
}
/** Petal colour, heart colour, and how long, wide and raised the petals are, how high the flower stands and how big its heart is. */
const KINDS: { c: number[]; heart: number[]; long: number; wide: number; up: number; high: number; mid: number }[] = [
  { c: [0.78, 0.77, 0.72], heart: [0.62, 0.36, 0.01], long: 0.027, wide: 0.0062, up: 0.05, high: 0.50, mid: 0.0095 }, // ox-eye daisy
  { c: [0.50, 0.040, 0.016], heart: [0.02, 0.016, 0.012], long: 0.036, wide: 0.0200, up: 0.75, high: 0.46, mid: 0.0070 }, // poppy
  { c: [0.075, 0.11, 0.44], heart: [0.12, 0.05, 0.36], long: 0.024, wide: 0.0060, up: 0.65, high: 0.48, mid: 0.0085 }, // cornflower
  { c: [0.80, 0.50, 0.012], heart: [0.62, 0.33, 0.008], long: 0.020, wide: 0.0058, up: 0.18, high: 0.36, mid: 0.0060 }, // hawkbit
  { c: [0.33, 0.13, 0.46], heart: [0.30, 0.14, 0.36], long: 0.016, wide: 0.0075, up: 0.45, high: 0.55, mid: 0.0130 }, // scabious
]
function buildFlowers(group: THREE.Group) {
  for (const o of P.flowers) {
    const g = clump(o.petals, o.stems, o.seed), m = new THREE.MeshSSSNodeMaterial({ roughness: 0.65, metalness: 0, side: THREE.DoubleSide })
    const grown = (i: N) => {
      const { p, h } = place(i, o.cell, o.n, 0), land = landOn(p), cover = coverOn(p).level(0), far = p.distance(eye), side = land.y.sub(HALF), n1 = noise(p.div(41)).level(0), n2 = noise(p.div(11.3)).level(0), n3 = noise(p.div(67).add(0.37)).level(0)
      // they stand in drifts, most of them on the verge and in the damp meadows, and hardly any under trees
      const drift = smoothstep(0.50, 0.68, n1.y.mul(0.55).add(n2.x.mul(0.45)).add(smoothstep(7, 1.5, side).mul(0.09)).add(cover.x.mul(0.06))), many = drift.mul(smoothstep(0.9, 1.7, side)).mul(smoothstep(30, 12, side).mul(0.7).add(0.15)).mul(cover.y.mul(0.9).oneMinus()).mul(cover.w.mul(0.75).oneMinus()).mul(smoothstep(0.45, 0.2, cover.z)).mul(smoothstep(0.9, 1.6, land.x))
      const ring = smoothstep(o.from - (o.from ? 4 : 1), o.from, far).mul(smoothstep(o.to, o.to * 0.8, far)), here = step(h[2], many.mul(0.6)).mul(ring).mul(light.snow.oneMinus()).toVar()
      return { p, h, land, n3, here }
    }
    const { p, h, land, n3, here } = grown(thin(g, o.n * o.n, (i) => { const q = grown(i); return q.here.greaterThan(0.01).and(inView(q.p.x, q.land.x.add(0.4), q.p.y, 1)) }))
    // one or two kinds in each drift
    const pick = n3.x.mul(1.9).sub(0.45).add(h[3].sub(0.5).mul(0.34)).clamp(0, 0.999).mul(KINDS.length).floor(), of = (f: (k: (typeof KINDS)[number]) => N) => KINDS.slice(1).reduce((all: N, k, i) => select(pick.greaterThan(i + 0.5), f(k), all), f(KINDS[0])) as N
    const s1 = of((k) => T.vec4(k.long, k.wide, k.up, k.high)).toVar(), heart = of((k) => float(k.mid)), size = float(o.big).mul(h[3].mul(0.35).add(0.85))
    const v = T.positionGeometry, part = attribute('aPart', 'float'), S = attribute('aStem', 'vec4'), a = h[1].mul(6.283), cs = cos(a), sn = sin(a), turn = (q: N) => vec3(q.x.mul(cs).add(q.z.mul(sn)), q.y, q.z.mul(cs).sub(q.x.mul(sn)))
    const trod = trodden(p), lie = trod.w.clamp(0, 1), high = s1.w.mul(S.z).mul(lie.mul(-0.85).add(1)).toVar(), t = select(part.lessThan(0.5), v.y, 1)
    const blow = sin(light.time.mul(2.1).add(p.x.mul(0.6)).add(S.w.mul(9))).mul(0.10).add(gust(p).mul(0.42)).mul(light.wind).mul(t.mul(t)).mul(high), lean = vec3(S.w.sub(0.5).mul(0.24), 0, S.x.mul(0.5)).mul(t.mul(t)).mul(high)
    // the flower nods a little to one side
    const w = v.x.mul(6.283), out = v.y, dir = vec3(cos(w), 0, sin(w)), across = vec3(sin(w).negate(), 0, cos(w)), nod = vec3(S.w.sub(0.5).mul(0.9), 1, S.z.sub(0.85).mul(1.4)).normalize()
    const petal = dir.mul(out.mul(s1.x)).add(across.mul(v.z.mul(s1.y))).add(vec3(0, 1, 0).mul(out.mul(out).mul(s1.x).mul(s1.z).sub(v.z.abs().mul(-0.0015)))), dome = dir.mul(out.mul(heart)).add(vec3(0, out.oneMinus().mul(heart).mul(0.75).add(0.001), 0)), head = select(part.greaterThan(1.5), dome, petal).mul(size)
    const tilted = vec3(head.x, head.y, head.z).add(nod.sub(vec3(0, 1, 0)).mul(head.y)).sub(vec3(0, head.x.mul(nod.x).add(head.z.mul(nod.z)), 0))
    const stalk = vec3(v.x, 0, v.z).mul(mix(0.0026, 0.0014, v.y)).mul(o.big), root = vec3(S.x, 0, S.y)
    const q = turn(root.add(lean).add(select(part.lessThan(0.5), stalk, tilted))).mul(here)
    m.positionNode = vec3(p.x.add(q.x).add(blow), land.x.add(q.y).add(high.mul(t).mul(here)).sub(here.oneMinus().mul(3)), p.y.add(q.z).add(blow.mul(0.5)))
    const c = varying(of((k) => vec3(...k.c))), mid = varying(of((k) => vec3(...k.heart))), f = varying(part), u = varying(v.y), tone = varying(S.w)
    const bloom = c.mul(tone.mul(0.35).add(0.75)).mul(u.mul(0.4).add(0.65)), green = mix(vec3(0.06, 0.09, 0.02), vec3(0.16, 0.19, 0.045), u)
    const col = select(f.greaterThan(1.5), mid.mul(u.mul(0.5).add(0.6)), select(f.greaterThan(0.5), bloom, green))
    m.colorNode = col
    m.normalNode = toView(varying(turn(select(part.greaterThan(0.5), nod.add(dir.mul(select(part.greaterThan(1.5), out.mul(0.8), out.mul(s1.z).mul(-0.6)))), vec3(v.x, 0.9, v.z)))).normalize())
    m.thicknessColorNode = col.mul(0.8); m.thicknessDistortionNode = float(0.25); m.thicknessAmbientNode = float(0.15); m.thicknessAttenuationNode = float(0.4); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(1.6)
    m.mrtNode = still
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh)
  }
}

// ---- fallen leaves: a small sheet that has dried and curled
function buildLeaves(group: THREE.Group) {
  const pos: number[] = [], index: number[] = []
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { pos.push(i - 1, 0, j - 1); if (i < 2 && j < 2) { const k = j * 3 + i; index.push(k, k + 3, k + 1, k + 1, k + 3, k + 4) } }
  for (const o of P.leaves) {
    const g = new THREE.InstancedBufferGeometry(), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide })
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index)
    const grown = (i: N) => {
      const { p, h } = place(i, o.cell, o.n, 900), land = landOn(p), cover = coverOn(p).level(0), far = p.distance(eye), side = land.y, n1 = noise(p.div(7.7)).level(0), n2 = noise(p.div(2.1)).level(0)
      // under the crowns; on the tar the wheels have swept them to the edges and to the middle
      const crown = smoothstep(0.04, 0.4, cover.w.max(cover.y.mul(0.8))), swept = smoothstep(0.55, 0.15, abs(abs(side.sub(HALF / 2)).sub(0.74))), tar = smoothstep(HALF + 0.1, HALF - 0.1, side), rim = smoothstep(HALF - 1.1, HALF - 0.1, side).mul(tar)
      const many = crown.mul(smoothstep(0.3, 0.75, n1.y.mul(0.6).add(n2.w.mul(0.5)))).mul(mix(0.95, float(0.30).add(rim.mul(0.7)).mul(swept.mul(-0.8).add(1)), tar)).mul(smoothstep(0.7, 1.3, land.x))
      const here = step(h[2], many).mul(smoothstep(o.from - (o.from ? 3 : 1), o.from, far)).mul(smoothstep(o.to, o.to * 0.82, far)).mul(light.snow.oneMinus()).toVar()
      return { p, h, land, tar, here }
    }
    const { p, h, land, tar, here } = grown(thin(g, o.n * o.n, (i) => { const q = grown(i); return q.here.greaterThan(0.01).and(inView(q.p.x, q.land.x, q.p.y, 0.3)) }))
    const v = T.positionGeometry, a = h[1].mul(41), cs = cos(a), sn = sin(a), size = h[3].mul(0.026).add(0.030).mul(o.big).mul(here), curl = h[0].mul(0.55).add(0.08).mul(light.wet.mul(-0.7).add(1)), tip = vec2(h[3].sub(0.5), h[2].mul(9).fract().sub(0.5)).mul(0.5).mul(tar.mul(-0.6).add(1))
    const lx = v.x.mul(0.78), y = lx.mul(lx).mul(curl).add(v.z.mul(v.z).mul(curl).mul(0.5)).add(lx.mul(tip.x)).add(v.z.mul(tip.y)).add(0.22)
    m.positionNode = vec3(p.x.add(lx.mul(cs).add(v.z.mul(sn)).mul(size)), land.x.add(tar.mul(0.012)).add(y.mul(size)).add(tar.oneMinus().mul(h[3]).mul(0.05)).sub(here.greaterThan(0.01).select(0, 3)), p.y.add(v.z.mul(cs).sub(lx.mul(sn)).mul(size)))
    const e = varying(vec2(v.x, v.z)), tone = varying(h[3]), hue = varying(h[2].mul(7).fract()), r = e.length(), ang = T.atan(e.x, e.y)
    // two outlines: a pointed oval, and a hand with five fingers
    const oval = abs(e.x).add(e.y.mul(e.y).mul(0.72)).lessThan(0.72), hand = r.lessThan(cos(ang.mul(5)).mul(0.24).add(0.66).add(cos(ang).mul(0.12)))
    if (o !== P.leaves[2]) m.maskNode = select(hue.greaterThan(0.45), hand, oval)
    const vein = smoothstep(0.05, 0.015, abs(e.x)).mul(0.25), c = mix(mix(vec3(0.50, 0.29, 0.035), vec3(0.44, 0.13, 0.018), smoothstep(0.35, 0.6, hue)), mix(vec3(0.23, 0.105, 0.035), vec3(0.36, 0.30, 0.055), step(0.86, hue)), smoothstep(0.62, 0.85, hue)).mul(tone.mul(0.6).add(0.6)).mul(vein.add(1)).mul(smoothstep(0.2, 1, r).mul(-0.25).add(1))
    m.colorNode = c.mul(light.wet.mul(-0.4).add(1)); m.roughnessNode = light.wet.mul(-0.4).add(0.75)
    m.normalNode = toView(varying(vec3(lx.mul(curl).mul(-2).sub(tip.x), 1, v.z.mul(curl).negate().sub(tip.y))).normalize())
    m.mrtNode = still
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh)
  }
}

export function buildFlora() {
  const group = new THREE.Group()
  buildFlowers(group); buildLeaves(group)
  return { group, update(cam: THREE.PerspectiveCamera) { eye.value.set(cam.position.x, cam.position.z) } }
}
