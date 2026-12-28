/** The road itself, and what stands along it: rails, walls and posts. */
import * as THREE from 'three/webgpu'
import { Crowd } from './crowd'
import { damp, grey, light, noise, picture, snowed, still, T, toView, type N } from './kit'
import { tracks } from './tracks'
import { COUNT, EDGE, HALF, height, hop, LONG, marks, meets, onRoad, PUDDLE, STEP, stretches } from './world'
const { attribute, vec2, vec3, float, texture, positionWorld, normalWorldGeometry, mix, smoothstep, hash, step, abs, fract, floor, select, varying } = T

function tar() {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.9 })
  const way = varying(attribute('aWay', 'vec3')), at = varying(attribute('aAt', 'vec3')), x = at.x, s = at.y, solid = at.z, p = positionWorld.xz, side = abs(x)
  const oldD = picture('tar_d', 'colour'), oldN = picture('tar_n'), oldR = picture('tar_r'), newD = picture('tar2_d', 'colour'), newN = picture('tar2_n')
  const n1 = noise(p.div(47)), n2 = noise(vec2(x.div(3.1), s.div(19))), n3 = noise(p.div(2.3)), uv = vec2(x, s).div(2.7)
  // the surface was renewed in stretches, and mended here and there
  const cell = floor(s.div(17)), r = hash(cell.add(11)), r2 = hash(cell.add(511)), r3 = hash(cell.add(911))
  const px = x.sub(r2.sub(0.5).mul(5)), ps = fract(s.div(17)).sub(0.5).mul(17), w = r3.mul(0.9).add(0.55), l = r2.mul(4.6).add(1.6)
  const wob = n3.w.sub(0.5).mul(0.07), box = abs(px).sub(w).max(abs(ps).sub(l)).add(wob), has = step(0.56, r)
  const patch = smoothstep(0.02, -0.02, box).mul(has), seam = smoothstep(0.05, 0.0, abs(box)).mul(has)
  const fresh = smoothstep(0.42, 0.62, n1.x.add(n2.y.sub(0.5).mul(0.25)))
  const a = texture(oldD, uv), b = texture(newD, uv.mul(1.3))
  let c = mix(vec3(grey(a.rgb)).mul(vec3(1.62, 1.60, 1.57)), vec3(grey(b.rgb)).mul(vec3(0.60, 0.595, 0.585)), fresh.mul(0.6))
  c = c.mul(n1.y.mul(0.34).add(0.84)).mul(n2.z.mul(0.22).add(0.89))
  c = mix(c, vec3(grey(b.rgb)).mul(0.3), patch.mul(0.86))
  c = mix(c, vec3(0.012), seam.mul(0.8))
  // tyres polish two tracks in each lane and leave a dark line of drips between them
  const lane = side.sub(HALF / 2), track = smoothstep(0.42, 0.1, abs(abs(lane).sub(0.74))), drip = smoothstep(0.3, 0, abs(lane))
  c = c.mul(track.mul(-0.13).add(1)).mul(drip.mul(n2.x).mul(-0.24).add(1))
  // cracks along the middle seam, filled with tar in places
  const run = abs(x.sub(0.16).add(n3.x.sub(0.5).mul(0.22)).add(n2.w.sub(0.5).mul(0.2))), crack = smoothstep(0.022, 0.004, run).mul(smoothstep(0.45, 0.6, n1.z))
  c = mix(c, vec3(0.01), crack.mul(0.85))
  // worn paint
  const wear = smoothstep(0.2, 0.52, grey(a.rgb).mul(2.4).add(n3.y.mul(0.5)).add(n2.y.mul(0.3)).sub(0.32))
  const line = (o: N, h: number) => smoothstep(h + 0.008, h - 0.008, abs(o))
  const dash = step(fract(s.div(12)), 0.42), mouth = step(0.5, way.z).mul(step(x, 0)), edge = line(side.sub(HALF - 0.32), 0.06).mul(mix(float(1), step(fract(s.div(3)), 0.45), mouth)), mid = select(solid.greaterThan(0.5), line(side.sub(0.11), 0.055), line(x, 0.06).mul(dash))
  const paint = edge.max(mid).mul(wear.mul(0.82).add(0.08)).mul(patch.mul(0.92).oneMinus())
  c = mix(c, vec3(0.62, 0.61, 0.57).mul(n3.z.mul(0.25).add(0.8)), paint)
  // dust and dead leaves gather at the edges, and the edge itself crumbles
  const dust = smoothstep(HALF - 0.5, HALF + 0.12, side.add(n3.y.sub(0.5).mul(0.5))).mul(mouth.oneMinus())
  c = mix(c, vec3(0.155, 0.125, 0.085).mul(n3.w.add(0.5)), dust.mul(0.75))
  // what the wheels left: rubber on the grains that stand out, and prints of the mud they carried
  const trail = tracks(p), rubber = trail.v.x.mul(smoothstep(0.02, 0.16, grey(a.rgb)).mul(0.35).add(0.68)).clamp(0, 1)
  c = mix(c, vec3(0.0105, 0.0105, 0.011), rubber.mul(0.9))
  c = mix(c, vec3(0.068, 0.047, 0.029).mul(n3.w.add(0.5)), trail.v.z.mul(0.82).mul(light.snow.oneMinus()))
  // a little water is left from the last rain, with a damp rim around it
  const nth = floor(s.div(PUDDLE)), h = (k: number) => hash(nth.toUint().mul(T.uint(8)).add(T.uint(3000 + k))), px2 = x.sub(float(HALF - 0.6).sub(h(2).mul(1.3)).mul(h(3).lessThan(0.5).select(-1, 1))).div(h(4).mul(0.6).add(0.35)), ps2 = s.sub(nth.add(0.25).add(h(1).mul(0.5)).mul(PUDDLE)).div(h(5).mul(2.3).add(0.7))
  const round = px2.mul(px2).add(ps2.mul(ps2)).add(n3.x.sub(0.5).mul(1.0)).add(n3.y.sub(0.5).mul(0.7)).add(grey(a.rgb).sub(0.12).mul(1.2)), there = step(0.6, h(0)).mul(light.snow.oneMinus()), water = smoothstep(1, 0.72, round).mul(there), moist = smoothstep(2.1, 0.9, round).mul(there)
  c = c.mul(moist.mul(0.42).oneMinus()).mul(water.mul(0.35).oneMinus())
  // rain stands in the two tracks and in the dips; snow lies between the tracks, where no wheel has been
  const pool = smoothstep(0.42, 0.68, n1.w.mul(0.45).add(n2.y.mul(0.4)).add(track.mul(0.22))), wetness = light.wet.mul(pool.mul(0.6).add(0.4)).mul(dust.mul(0.7).oneMinus()).max(water).max(moist.mul(0.16))
  c = snowed(damp(c, 0.5), float(1), n3.y.mul(0.5).add(n2.z.mul(0.5)), track.mul(-0.78).add(0.95).mul(smoothstep(0.1, 0.5, n1.y.add(n3.x.mul(0.3)))).mul(smoothstep(0.15, 0.8, trail.v.y).mul(-0.8).add(1)))
  m.colorNode = c
  m.roughnessNode = texture(oldR, uv).r.mul(0.3).add(0.62).sub(track.mul(0.1)).sub(patch.mul(0.08)).sub(paint.mul(0.08)).sub(rubber.mul(0.12)).sub(wetness.mul(0.35)).clamp(0.2, 1)
  const t = mix(texture(oldN, uv), texture(newN, uv.mul(1.3)), patch.max(fresh.mul(0.5))).xy.mul(2).sub(1).mul(smoothstep(60, 6, positionWorld.distance(light.eye)).mul(0.75).add(0.15)).mul(water.mul(0.96).oneMinus())
  const along = way.xy, across = vec3(along.y, 0, along.x.negate()), ahead = vec3(along.x, 0, along.y)
  m.normalNode = toView(normalWorldGeometry.add(across.mul(t.x)).add(ahead.mul(t.y)).add(vec3(trail.slope.x, 0, trail.slope.y).mul(light.snow.mul(-0.8))).normalize())
  m.opacityNode = float(1)
  m.maskNode = side.lessThan(n3.x.sub(0.5).mul(0.34).add(n3.w.sub(0.5).mul(0.2)).add(HALF + 0.12))
  m.mrtNode = T.mrt({ velocity: (still as N).get('velocity'), albedo: T.vec4(T.diffuseColor.rgb, wetness.mul(0.5).oneMinus()) })
  return m
}

export function buildRoad() {
  const g = new THREE.Group(), mat = tar(), OFF = [-HALF - 0.32, -HALF + 0.1, -2.6, -1.3, 0, 1.3, 2.6, HALF - 0.1, HALF + 0.32], M = OFF.length
  // a solid line where the bend is too tight to see ahead
  const tight = marks.map((_, i) => { let v = 0; for (let k = -16; k <= 16; k++) v = Math.max(v, Math.abs(marks[hop(i, k)].bend)); return v > 1 / 115 ? 1 : 0 })
  for (const list of stretches) {
    const pos: number[] = [], at: number[] = [], way: number[] = [], index: number[] = []
    list.forEach((j, i) => {
      const own = Math.max(0, j), m = marks[own], c = own < COUNT ? undefined : onRoad(m.x, m.z), low = c && c.i < COUNT ? 0.022 : own < COUNT || !meets(own, m.x, m.z, 6) ? 0 : 0.022
      OFF.forEach((o, k) => {
        pos.push(m.x + m.dz * o, m.y + o * m.bank + 0.012 - low - (Math.abs(o) > HALF ? 0.05 : 0), m.z - m.dx * o); at.push(o, j < 0 ? LONG : m.s, tight[own]); way.push(m.dx, m.dz, m.mouth ? 1 : 0)
        if (i < list.length - 1 && k < M - 1) { const a = i * M + k, b = a + M; index.push(a, b, a + 1, a + 1, b, b + 1) }
      })
    })
    const q = new THREE.BufferGeometry()
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); q.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); q.setIndex(index); q.computeVertexNormals()
    const o = new THREE.Mesh(q, mat)
    o.receiveShadow = true
    g.add(o)
  }
  g.add(buildEdges())
  return g
}

/** Pulls a cross-section along the road. Points are [outwards, up]. */
function pull(kind: number, shape: [number, number][], solid: boolean) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], M = shape.length
  for (const [side, s] of [['left', 1], ['right', -1]] as const) for (let i = 0; i < marks.length; i++) {
    const m = marks[i], next = marks[hop(i, 1)]
    if (next === m) continue
    if (m[side] !== kind || next[side] !== kind) continue
    for (const [q, u] of [[m, 0], [next, 1]] as const) {
      let v = 0
      shape.forEach(([o, y], k) => { const e = (EDGE + o) * s; if (k) v += Math.hypot(o - shape[k - 1][0], y - shape[k - 1][1]); pos.push(q.x + q.dz * e, q.y + (HALF + 0.3) * s * q.bank + y, q.z - q.dx * e); uv.push(m.s + u * STEP, v) })
    }
    const b = pos.length / 3 - 2 * M
    for (let k = 0; k < M - 1; k++) { const a = b + k, c = a + M; if (s > 0) index.push(a, a + 1, c, a + 1, c + 1, c); else index.push(a, c, a + 1, a + 1, c, c + 1) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index)
  // flat faces for walls, soft ones for the rail
  if (solid) { const f = g.toNonIndexed(); f.computeVertexNormals(); return f }
  g.computeVertexNormals()
  return g
}

function posts(kind: number, every: number, shape: THREE.BufferGeometry, mat: THREE.Material, out: number) {
  const list: THREE.Matrix4[] = []
  for (const [side, s] of [['left', 1], ['right', -1]] as const) for (let i = 0; i < marks.length; i += every) {
    const m = marks[i]
    if (kind >= 0 && m[side] !== kind) continue
    if (kind < 0 && m[side]) continue
    const e = (EDGE + out) * s, x = m.x + m.dz * e, z = m.z - m.dx * e
    if (kind < 0 && meets(i, x, z, 0.8)) continue
    const y = kind < 0 ? height(x, z) : m.y + (HALF + 0.3) * s * m.bank
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(m.dx, m.dz) + (s < 0 ? Math.PI : 0)), new THREE.Vector3(1, 1, 1)))
  }
  return new Crowd(shape, mat, list, kind < 0 ? 700 : 300).mesh
}

function buildEdges() {
  const g = new THREE.Group(), add = (q: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o) }
  const { uv } = T
  const zinc = new THREE.MeshStandardNodeMaterial({ metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide })
  const zn = noise(positionWorld.xz.div(1.7).add(positionWorld.y))
  zinc.colorNode = mix(vec3(0.46, 0.47, 0.48), vec3(0.23, 0.17, 0.12), smoothstep(0.72, 0.9, zn.y.add(zn.w.mul(0.2)))).mul(zn.z.mul(0.3).add(0.8))
  zinc.roughnessNode = zn.x.mul(0.25).add(0.36); zinc.mrtNode = still
  // the rail has two waves
  add(pull(1, [[0.04, 0.44], [-0.02, 0.47], [-0.05, 0.51], [-0.02, 0.56], [0.03, 0.595], [-0.02, 0.63], [-0.05, 0.68], [-0.02, 0.72], [0.04, 0.75]], false), zinc)
  g.add(posts(1, 1, new THREE.BoxGeometry(0.06, 1.15, 0.1).translate(0.12, 0.13, 0), zinc, 0))
  // concrete with a rail on top, beside the water
  const conD = picture('concrete_d', 'colour'), conN = picture('concrete_n'), con = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 }), u = uv(), cn = noise(u.div(vec2(3.1, 1.3))), streak = noise(vec2(u.x.div(0.6), u.y.div(6)))
  con.colorNode = vec3(grey(texture(conD, u.div(1.4)).rgb)).mul(vec3(2.75, 2.66, 2.5)).mul(cn.y.mul(0.4).add(0.75)).mul(smoothstep(0.55, 0.95, streak.w).mul(-0.3).add(1)).mul(smoothstep(0.012, 0.03, abs(fract(u.x.div(6)).sub(0.5)).mul(6)).mul(0.65).add(0.35))
  con.mrtNode = still
  add(pull(2, [[-0.02, -0.4], [0, 0.18], [0.09, 0.3], [0.13, 0.74], [0.15, 0.76], [0.37, 0.76], [0.39, 0.74], [0.42, -0.6]], true), con)
  const pipe = (y: number, r: number) => Array.from({ length: 9 }, (_, i) => [0.26 + Math.sin((i / 8) * 7 - Math.PI) * r, y + Math.cos((i / 8) * 2 * Math.PI) * r] as [number, number]).map((_, i) => [0.26 - Math.sin((i / 8) * 2 * Math.PI) * r, y + Math.cos((i / 8) * 2 * Math.PI) * r] as [number, number])
  add(pull(2, pipe(1.05, 0.035), false), zinc); add(pull(2, pipe(0.9, 0.022), false), zinc)
  g.add(posts(2, 1, new THREE.BoxGeometry(0.05, 0.32, 0.06).translate(0.26, 0.9, 0), zinc, 0))
  // an old wall of stones on the pass
  const wall = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 }), rockD = picture('rock_d', 'colour')
  const warp = noise(u.div(vec2(2.3, 1.9))), vy = u.y.add(warp.z.sub(0.5).mul(0.22)).div(0.21), row = floor(vy), wx = u.x.add(warp.w.sub(0.5).mul(0.35)).div(hash(row.add(5)).mul(0.3).add(0.32)).add(hash(row).mul(3)).add(noise(vec2(u.x.div(3), row.div(7))).x.mul(0.8)), cell = floor(wx), fx = fract(wx).sub(0.5).abs(), fy = fract(vy).sub(0.5).abs(), id = hash(cell.add(row.mul(57)))
  const gap = smoothstep(0.5, 0.42, fx.add(noise(u.div(0.7)).w.sub(0.5).mul(0.06))).mul(smoothstep(0.5, 0.38, fy.add(noise(u.div(0.7)).z.sub(0.5).mul(0.08))))
  wall.colorNode = mix(vec3(0.05, 0.045, 0.038), mix(vec3(0.36, 0.34, 0.30), vec3(0.20, 0.195, 0.185), id).mul(grey(texture(rockD, u.div(1.6).add(id)).rgb).mul(2.6).add(0.4)).mul(warp.x.mul(0.5).add(0.75)), gap)
  wall.mrtNode = still
  add(pull(3, [[0.0, -0.4], [0.03, 0.56], [0.09, 0.62], [0.42, 0.62], [0.48, 0.56], [0.52, -1.2]], true), wall)
  void conN; void step
  // white posts with a black band, every fifty metres
  const white = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 }), y = varying(T.positionGeometry.y)
  white.colorNode = mix(vec3(0.62, 0.62, 0.60), vec3(0.015), step(0.72, y).mul(step(y, 0.92))).mul(smoothstep(0.0, 0.35, y).mul(0.4).add(0.6))
  white.mrtNode = still
  const stick = new THREE.CylinderGeometry(0.055, 0.06, 1.02, 10).scale(1, 1, 0.75).translate(0, 0.48, 0)
  g.add(posts(-1, 25, stick, white, 0.05))
  return g
}
