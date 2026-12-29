/** The other cars: real models with painted bodies, glass and turning wheels, driving round the loop both ways. */
import * as THREE from 'three/webgpu'
import type { CarState } from '../sim/chassis'
import { CENTRE } from '../sim/chassis'
import { T, type N } from './kit'
import { P, shapes as fetchShapes } from './phone'
import { around, polished } from './probe'
import { COUNT, dice, HALF, LONG, marks, road, STEP } from './world'
const { attribute, varying, vec3, mix, smoothstep, abs, dot, normalView, positionViewDirection } = T

/** What the two cars in a collision weigh, and how hard they are to turn: ours, then theirs. */
const MASS = 1440, SPIN = 1950, WEIGHT = 1750, TURN = 2600
type Ref = [number, number]
type Piece = { p: Ref; n: Ref; c: Ref; m: Ref; i: Ref }
type Model = { size: number[]; wheels: number[][]; lods: { body: Piece; glass: Piece; wheel: Piece }[] }
const PAINTS = { red: '#7d0a10', white: '#d9dad6', silver: '#9a9ea3', grey: '#4b4f54', black: '#101114', blue: '#14305c', green: '#1d3a2c', yellow: '#d79a10', sand: '#8d8472', orange: '#b8400c', sky: '#5f86a3', plum: '#3b1245' }
/** Which cars are about, in which colour, and how bright their wheels are. The Range Rover and the e-tron have black ones of their own. */
const FLEET: [string, keyof typeof PAINTS, number][] = [
  ['porsche', 'yellow', 1], ['chall', 'plum', 1], ['supra', 'white', 0.5], ['etron', 'grey', 1], ['amg', 'red', 0.12], ['rover', 'black', 1],
  ['chall', 'orange', 1], ['porsche', 'green', 1.6], ['etron', 'white', 1], ['supra', 'red', 0.8], ['amg', 'grey', 1], ['porsche', 'silver', 0.35],
  ['chall', 'black', 1], ['rover', 'sand', 1], ['supra', 'blue', 0.6], ['amg', 'white', 0.12], ['etron', 'blue', 1], ['porsche', 'red', 0.35],
]
/** How much longer the horn is heard. */
export const ears = { horn: 0 }
let glowing = 0.8
const LANE = 1.92

export async function buildTraffic() {
  const raw = await fetchShapes('cars'), n = new Uint32Array(raw, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))) as Record<string, Model>, from = 4 + n
  const geo = (q: Piece) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw, from + q.p[0], q.p[1]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw, from + q.n[0], q.n[1]), 4, true))
    g.setAttribute('aTone', new THREE.BufferAttribute(new Uint8Array(raw, from + q.c[0], q.c[1]), 4, true)); g.setAttribute('aKind', new THREE.BufferAttribute(new Uint8Array(raw, from + q.m[0], q.m[1]), 4, true))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(raw, from + q.i[0], q.i[1]), 1)); g.computeBoundingSphere()
    return g
  }
  const own = (key: string, v: N) => T.each(v).onObjectUpdate(({ object }: N, self: N) => { const x = object.userData[key]; if (typeof x === 'number') self.value = x; else if (x) self.value.copy(x) })
  const paint = own('paint', new THREE.Color()), brake = own('brake', 0), lamps = own('lamps', 1), rim = own('rim', 1)
  const tone = varying(attribute('aTone', 'vec4')), kind = varying(attribute('aKind', 'vec4')), type = kind.z.mul(255 / 50), is = (k: number) => smoothstep(0.5, 0.3, abs(type.sub(k)))
  const body = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }), p1 = is(1), base = tone.rgb.mul(tone.rgb)
  body.colorNode = mix(base.mul(mix(1, rim, kind.x)), paint, p1).mul(tone.a.mul(0.6).add(0.4)); body.aoNode = tone.a
  body.metalnessNode = mix(kind.x, 0.25, p1); body.roughnessNode = mix(kind.y.max(0.14), 0.42, p1)
  body.clearcoatNode = p1; body.clearcoatRoughness = 0.03
  body.emissiveNode = vec3(1, 0.93, 0.82).mul(is(3)).mul(lamps).add(vec3(1, 0.02, 0.012).mul(is(4)).mul(brake.add(lamps.mul(0.18))))
  const glass = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: 0.04, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  glass.colorNode = vec3(0.008, 0.012, 0.012); glass.opacityNode = dot(normalView, positionViewDirection).abs().oneMinus().pow(4).mul(0.4).add(0.6)
  body.envNode = around(tone.a.mul(tone.a).mul(0.9).add(0.1)); glass.envNode = around(undefined, 1); body.mrtNode = glass.mrtNode = polished
  const shapes = Object.fromEntries(Object.entries(head).map(([k, m]) => [k, { ...m, parts: m.lods.map((l) => ({ body: geo(l.body), glass: geo(l.glass), wheel: geo(l.wheel) })) }]))
  // from further away a car is one solid piece: the glass is dark paint and the wheels stand still
  for (const m of Object.values(shapes)) {
    const last = m.parts[2], pos: number[] = [], nor: number[] = [], tone: number[] = [], kind: number[] = [], index: number[] = []
    const put = (g: THREE.BufferGeometry, at: THREE.Matrix4, dark: boolean) => {
      const p = g.getAttribute('position'), n = g.getAttribute('normal'), t = g.getAttribute('aTone'), k = g.getAttribute('aKind'), v = new THREE.Vector3(), from = pos.length / 3
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(at); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).transformDirection(at); nor.push(v.x, v.y, v.z)
        if (dark) { tone.push(0.1, 0.11, 0.11, 1); kind.push(0, 0.14, 0, 1) } else { tone.push(t.getX(i), t.getY(i), t.getZ(i), t.getW(i)); kind.push(k.getX(i), k.getY(i), k.getZ(i), k.getW(i)) }
      }
      for (let i = 0; i < g.index!.count; i++) index.push(from + g.index!.getX(i))
    }
    put(last.body, new THREE.Matrix4(), false); put(last.glass, new THREE.Matrix4(), true)
    m.wheels.forEach(([x, y, z, rad, was], k) => put(last.wheel, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k > 1 ? Math.PI : 0), new THREE.Vector3().setScalar(rad / was)), false))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 4)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 4)); g.setIndex(index); g.computeBoundingSphere()
    last.body = g
  }
  const group = new THREE.Group(), r = dice(5)
  const cars = FLEET.map(([name, colour, shine], i) => {
    const m = shapes[name], g = new THREE.Group(), data = { paint: new THREE.Color(PAINTS[colour]), brake: 0, lamps: 1, rim: 1 }, hub = new THREE.Group()
    const mesh = (q: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) => { const o = new THREE.Mesh(q, mat); o.userData = data; o.castShadow = shadow; o.receiveShadow = true; return o }
    const shell = mesh(m.parts[0].body, body, true), pane = mesh(m.parts[0].glass, glass, false)
    pane.renderOrder = 5
    const wheels = m.wheels.map(([x, y, z, rad, was], k) => { const steer = new THREE.Group(), w = mesh(m.parts[0].wheel, body, true); w.userData = Object.assign(Object.create(data), { rim: shine }); steer.position.set(x, y, z); if (k > 1) w.rotation.y = Math.PI; const spin = new THREE.Group(); spin.add(w); spin.scale.setScalar(rad / was); steer.add(spin); hub.add(steer); return { steer, spin, front: z > 0, rad, w } })
    g.add(shell, pane, hub); group.add(g)
    const way = i % 2 ? 1 : -1
    return { name, m, g, shell, pane, wheels, data, way, s: ((i + r() * 0.5) / FLEET.length) * LONG, v: 15, turn: 0, half: m.size[2] / 2, wide: m.size[0] / 2 - 0.12, shove: 0, slide: 0, yawed: 0, twist: 0, aside: 0, swerve: 0, mind: 0, wary: 0, last: 0, flash: 0, lod: 0, hit: 0, keen: 0.86 + r() * 0.2, x: 0, z: 0, yaw: 0 }
  })
  const samples = ([['body', body], ['glass', glass]] as const).map(([k, m]) => { const o = new THREE.Mesh(cars[0].m.parts[1][k], m); o.userData = cars[0].data; o.receiveShadow = true; o.visible = false; if (m === glass) o.renderOrder = 5; o.name = 'Sample'; group.add(o); return o })
  const wrap = (d: number) => ((d % LONG) + LONG * 1.5) % LONG - LONG / 2, at = (s: number) => { const u = (((s % LONG) + LONG) % LONG) / STEP, i = Math.floor(u) % COUNT, a = marks[i], b = marks[(i + 1) % COUNT], f = u - Math.floor(u); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, dx: a.dx + (b.dx - a.dx) * f, dz: a.dz + (b.dz - a.dz) * f, bank: a.bank + (b.bank - a.bank) * f, bend: a.bend, rise: (b.y - a.y) / STEP } }
  const m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3()
  return {
    group, cars,
    /** Paint and glass as they are from close by, for the graphics card to get to know while the page loads. They stay there unseen: what nobody uses is forgotten, and
     *  the picture would stand still whenever another car comes near. */
    sample(on: boolean) { for (const o of samples) o.visible = on },
    /** Drives everyone on by one step. Gives back how hard somebody was hit. */
    update(me: { s: number; off: number; along: number; across: number } | undefined, car: CarState | undefined, dt: number, eye: THREE.Vector3) {
      let bump = 0
      ears.horn = Math.max(0, ears.horn - dt); if (!cars.some((c) => c.flash > 0)) glowing = cars[0].data.lamps
      for (const c of cars) {
        // as fast as the next bends allow, and never into the one in front
        let want = 25 * c.keen
        want *= 1 - 0.35 * road.snow
        for (let d = 0; d <= 60; d += 12) want = Math.min(want, Math.sqrt(2.6 / Math.max(0.004, Math.abs(at(c.s + c.way * d).bend))) + d * 0.09)
        let gap = 200, their = 0
        for (const o of cars) if (o !== c && o.way === c.way) { const d = wrap(o.s - c.s) * c.way; if (d > 0 && d < gap) { gap = d - o.half - c.half; their = o.v } }
        if (me && Math.abs(me.off + LANE * c.way) < 2.2) { const d = wrap(me.s - c.s) * c.way - 2.3 - c.half; if (d > -1 && d < gap) { gap = Math.max(0.1, d); their = Math.max(0, me.along * c.way) } }
        const safe = 3 + c.v * 1.1 + (c.v * (c.v - their)) / (2 * Math.sqrt(1.6 * 2.6)), a = 1.6 * (1 - (c.v / want) ** 4 - (gap < 199 ? (Math.max(3, safe) / Math.max(0.5, gap)) ** 2 : 0))
        const pull = Math.max(-8, Math.min(1.6, a))
        c.hit = Math.max(0, c.hit - dt)
        c.v = c.hit ? Math.sign(c.v) * Math.max(0, Math.abs(c.v) - 6.5 * dt) : Math.max(0, c.v + pull * dt); c.s += c.v * c.way * dt
        c.s = ((c.s % LONG) + LONG) % LONG
        c.data.brake += ((pull < -0.9 || c.hit ? 2.4 : 0) - c.data.brake) * Math.min(1, 12 * dt)
        c.slide *= Math.exp(-3 * dt); c.twist *= Math.exp(-3.5 * dt); c.shove = Math.max(-3.4, Math.min(3.4, c.shove + c.slide * dt)); c.yawed = Math.max(-0.7, Math.min(0.7, c.yawed + c.twist * dt))
        if (!c.hit) { c.shove *= Math.exp(-0.6 * dt); c.yawed *= Math.exp(-0.8 * dt) }
        // someone comes at them fast: they steer towards their edge of the road, or a little to the middle when it wants past on that side
        let aim = 0
        if (me && !c.hit) {
          const d = wrap(me.s - c.s) * c.way, close = (c.v - me.along * c.way) * Math.sign(d), left = close > 0 ? Math.max(0, Math.abs(d) - c.half - 2.3) / close : 99, mine = (me.off + me.across * Math.min(left, 1.2)) * -c.way
          if (close > (d > 0 ? 17 : 7) && left < 1.7 + 0.9 * c.keen && Math.abs(mine - LANE) < 2.9) {
            // they make up their mind once, or they would dither in front of it: out to the verge, or over the middle when there is no room there
            const m = marks[Math.floor(c.s / STEP) % COUNT], edge = HALF - LANE - c.wide + ((c.way > 0 ? m.right : m.left) ? 0.35 : 0.75)
            if (!c.mind) c.mind = mine > LANE + (d > 0 ? edge - 2.1 : 0.7) && !cars.some((o) => o.way !== c.way && Math.abs(wrap(o.s - c.s)) < 70) ? -1 : 1
            aim = c.mind > 0 ? edge : Math.max(-3.4, Math.min(-0.7, mine - 2.35 - LANE)); c.last = aim
            c.wary = 0.5
          }
        }
        // the horn: those in front pull over, those who come the other way flash their lamps
        if (me && !c.hit && ears.horn > 0 && !aim) {
          const d = wrap(me.s - c.s) * c.way, same = me.along * c.way > 1
          if (same && d < 0 && d > -70) { const m = marks[Math.floor(c.s / STEP) % COUNT]; aim = c.last = HALF - LANE - c.wide + ((c.way > 0 ? m.right : m.left) ? 0.35 : 0.75); c.mind = 1; c.wary = 2.2 }
          else if (!same && d > 0 && d < 90) c.flash = 0.7
        }
        if (c.flash > 0) { c.flash -= dt; c.data.lamps = glowing * (Math.sin(c.flash * 27) > 0 ? 2.6 : 0.5); if (c.flash <= 0) c.data.lamps = glowing }
        if ((c.wary -= dt) > 0) aim = c.last; else c.mind = 0
        { const push = (aim - c.aside) * 9 - c.swerve * 5.2; c.swerve = Math.max(-3.2, Math.min(3.2, c.swerve + push * dt)); c.aside += c.swerve * dt }
        const p = at(c.s), off = Math.max(-HALF - 0.6, Math.min(HALF + 0.6, -(LANE + c.aside) * c.way + c.shove)), l = Math.hypot(p.dx, p.dz), dx = (p.dx / l) * c.way, dz = (p.dz / l) * c.way
        c.x = p.x + (p.dz / l) * off; c.z = p.z - (p.dx / l) * off; c.yaw = Math.atan2(dx, dz) + c.yawed - Math.atan2(c.swerve, Math.max(6, c.v)) * 1
        Z.set(Math.sin(c.yaw), p.rise * c.way, Math.cos(c.yaw)).normalize(); X.set(p.dz * c.way, p.bank * c.way, -p.dx * c.way).normalize(); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z)
        c.g.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); c.g.position.set(c.x, p.y + off * p.bank + 0.012, c.z)
        const steer = Math.atan(p.bend * c.way * 2.75) - Math.max(-0.2, Math.min(0.2, (aim - c.aside) * 0.14 - c.swerve * 0.05))
        c.turn += Math.min(0.26, (c.v * dt) / c.wheels[0].rad) // never so far in one picture that the spokes seem to turn backwards
        for (const w of c.wheels) { w.spin.rotation.x = c.turn; if (w.front) w.steer.rotation.y = steer }
        const d = Math.hypot(c.x - eye.x, c.z - eye.z), lod = d < P.cars[0] ? 0 : d < P.cars[1] ? 1 : 2
        // far away only the body is drawn, and only near cars throw a shadow
        c.g.visible = d < 800 && d > 2.4; c.shell.castShadow = d < 110; c.pane.visible = lod < 2
        for (const w of c.wheels) { w.w.visible = lod < 2; w.w.castShadow = d < 22 }
        if (lod !== c.lod) { c.lod = lod; const q = c.m.parts[lod]; c.shell.geometry = q.body; c.pane.geometry = q.glass; for (const w of c.wheels) w.w.geometry = q.wheel }
        if (!car || (c.x - car.p[0]) ** 2 + (c.z - car.p[2]) ** 2 > 40) continue
        // two boxes on the ground: push them apart along the shortest way out
        const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw), ox = car.p[0] - CENTRE.z * sn, oz = car.p[2] - CENTRE.z * cs, tx = Math.sin(c.yaw), tz = Math.cos(c.yaw)
        let deep = 9, nx = 0, nz = 0
        for (const [ax, az] of [[sn, cs], [cs, -sn], [tx, tz], [tz, -tx]]) {
          const mine = 2.2 * Math.abs(ax * sn + az * cs) + 1.0 * Math.abs(ax * cs - az * sn), his = c.half * Math.abs(ax * tx + az * tz) + c.wide * Math.abs(ax * tz - az * tx), gone = (ox - c.x) * ax + (oz - c.z) * az, o = mine + his - Math.abs(gone)
          if (o < deep) { deep = o; const k = gone < 0 ? -1 : 1; nx = ax * k; nz = az * k }
        }
        if (deep <= 0) continue
        // where they touch, seen from the middle of each, and how fast they close in
        const lx = Math.max(-2, Math.min(2, (c.x - ox) * 0.5)), lz = Math.max(-2, Math.min(2, (c.z - oz) * 0.5)), rx = ox + lx - c.x, rz = oz + lz - c.z, L = Math.hypot(p.dx, p.dz), sx = p.dz / L, sz = -p.dx / L
        const vx = car.v[0] - tx * c.v - sx * c.slide, vz = car.v[2] - tz * c.v - sz * c.slide, into = -(vx * nx + vz * nz)
        // each gives way by half, so nobody is thrown clear
        const along = nx * tx + nz * tz, side = nx * sx + nz * sz
        car.p[0] += nx * deep * 0.5; car.p[2] += nz * deep * 0.5; c.s -= along * c.way * deep * 0.5; c.shove -= side * deep * 0.5
        if (into <= 0) continue
        // no spring at all: both go on at the speed they share, and rub along each other
        const arm = lz * nx - lx * nz, his = rz * nx - rx * nz, j = into / (1 / MASS + 1 / WEIGHT + (0.3 * arm * arm) / SPIN + (0.3 * his * his) / TURN)
        const slip = vx * -nz + vz * nx, rub = Math.max(-0.25 * j, Math.min(0.25 * j, -slip / (1 / MASS + 1 / WEIGHT))), jx = nx * j - nz * rub, jz = nz * j + nx * rub
        car.v[0] += jx / MASS; car.v[2] += jz / MASS; car.v[1] = Math.min(car.v[1], 0.2)
        car.w[0] *= 0.6; car.w[2] *= 0.6; car.w[1] = Math.max(-1.1, Math.min(1.1, car.w[1] + (0.3 * arm * j) / SPIN))
        c.v -= (jx * tx + jz * tz) / WEIGHT; c.slide -= (jx * sx + jz * sz) / WEIGHT; c.twist = Math.max(-1.3, Math.min(1.3, c.twist - (0.3 * his * j) / TURN))
        if (into > 0.3) { c.hit = 1.6; bump = Math.max(bump, Math.min(1, into / 14)) }
      }
      return bump
    },
  }
}
