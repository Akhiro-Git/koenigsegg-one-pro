import * as THREE from 'three'
import type { Body } from './body'
import { daylight } from './daylight'
import type { Motion } from './physics'
import { groundAt } from './track'
import { swell, windUniform } from './wind'
import { now } from './weather'

/** What the wheels leave behind: tracks in snow, sand and soil, and whatever they throw up. */

const LONG = 900, APART = 0.5 // pieces of track for each side, and metres between them
const BITS = 1400
type Mark = [r: number, g: number, b: number, a: number]

export function makeTrail(light: boolean) {
  const tracks = [0, 1].map(() => {
    const g = new THREE.BufferGeometry(), idx: number[] = []
    for (let i = 0; i < LONG; i++) { const a = i * 2, b = ((i + 1) % LONG) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1) }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aInk', new THREE.BufferAttribute(new Float32Array(LONG * 8), 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aWay', new THREE.BufferAttribute(new Float32Array(LONG * 4), 2).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(idx)
    return { g, head: 0, x: 0, z: 0, run: 0 }
  })
  const ink = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, side: THREE.DoubleSide, uniforms: { uNight: daylight.uNight },
    vertexShader: 'attribute vec4 aInk; attribute vec2 aWay; varying vec4 vInk; varying vec2 vWay; varying float vFar; void main() { vInk = aInk; vWay = aWay; vec4 p = modelViewMatrix * vec4(position, 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec4 vInk; varying vec2 vWay; varying float vFar; uniform float uNight;
      void main() {
        float tread = 0.78 + 0.22 * smoothstep(0.2, 0.5, abs(fract(vWay.y * 7.0 + abs(vWay.x) * 0.8) - 0.5)) * smoothstep(30.0, 8.0, vFar);
        float a = vInk.a * smoothstep(1.0, 0.72, abs(vWay.x)) * tread * smoothstep(420.0, 160.0, vFar);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vInk.rgb * mix(1.0, 0.045, uNight), a);
      }`,
  })
  const count = light ? 600 : BITS, g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1)
  g.index = quad.index
  g.setAttribute('position', quad.getAttribute('position'))
  const attr = (name: string, size: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
  const from = attr('aFrom', 4), move = attr('aMove', 4), tint = attr('aTint', 4) // place and birth, speed and life, colour and size
  for (let i = 0; i < count; i++) from.setW(i, -99)
  g.instanceCount = count
  const dust = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uNight: daylight.uNight, uNow: { value: 0 }, ...windUniform },
    vertexShader: `attribute vec4 aFrom, aMove, aTint; uniform float uNow; uniform vec3 uWind; varying vec2 vAt; varying vec4 vTint;
      void main() {
        float age = uNow - aFrom.w, t = age / aMove.w;
        float light = step(0.5, aTint.w); // big puffs hang in the air, small bits fall
        vec3 p = aFrom.xyz + aMove.xyz * mix(age, (1.0 - exp(-2.4 * age)) / 2.4, light) - vec3(0.0, 4.9 * age * age * mix(1.0, 0.02, light), 0.0) + vec3(uWind.x, 0.0, uWind.y) * age * 0.35 * light;
        vAt = position.xy * 2.0;
        vTint = vec4(aTint.rgb, step(0.0, t) * step(t, 1.0) * (1.0 - t) * min(1.0, t * 12.0) * mix(0.9, 0.2, light));
        p.y += light * aTint.w * (0.35 + t); // puffs stay above the ground instead of being cut by it
        vec4 v = viewMatrix * vec4(p, 1.0);
        v.xy += position.xy * aTint.w * mix(1.0, 1.0 + t * 2.2, light);
        gl_Position = t > 1.0 || t < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
      }`,
    fragmentShader: `varying vec2 vAt; varying vec4 vTint; uniform float uNight;
      void main() {
        float a = vTint.a * pow(max(0.0, 1.0 - dot(vAt, vAt)), 1.4);
        if (a < 0.004) discard;
        gl_FragColor = vec4(vTint.rgb * mix(1.0, 0.05, uNight), a);
      }`,
  })
  const spray = new THREE.Mesh(g, dust), meshes = tracks.map((t) => new THREE.Mesh(t.g, ink))
  ;[spray, ...meshes].forEach((m) => { m.frustumCulled = false })
  spray.renderOrder = 7
  meshes.forEach((m) => { m.renderOrder = 1 })
  let next = 0, clock = 0, owed = 0

  const puff = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, gr: number, b: number, size: number) => {
    from.setXYZW(next, x, y, z, clock)
    move.setXYZW(next, vx, vy, vz, life)
    tint.setXYZW(next, r, gr, b, size)
    next = (next + 1) % count
  }
  const some = (v: number) => (Math.random() - 0.5) * 2 * v
  return {
    meshes: [spray, ...meshes],
    /** A sheet of water, when the car goes in. */
    splash(m: Motion, y: number, force: number) {
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw)
      for (let i = 0; i < 130 * force; i++) {
        const side = Math.random() < 0.5 ? -1 : 1, on = 2.2 - Math.random() * 3
        puff(m.x + s * on + c * side * 0.9, y + 0.1, m.z + c * on - s * side * 0.9, m.vx * 0.55 + c * side * (2 + Math.random() * 5) * force, (2 + Math.random() * 6) * force, m.vz * 0.55 - s * side * (2 + Math.random() * 5) * force, 0.6 + Math.random() * 0.8, 0.82, 0.9, 0.94, i % 4 ? 0.07 + Math.random() * 0.14 : 0.8)
      }
      from.needsUpdate = move.needsUpdate = tint.needsUpdate = true
    },
    step(m: Motion, b: Body, gas: number, braking: boolean, dt: number) {
      clock += dt
      dust.uniforms.uNow.value = clock
      const g0 = b.ground, on = g0.surface, pace = Math.hypot(m.vx, m.vz), sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), slide = Math.min(1, Math.abs(m.slip) / 5), frozen = now.snow > 0.6
      const snowy = now.snow * (g0.under ? 0 : 1), wetSand = on === 'sand' && g0.y < 0.7
      const touching = !b.air && g0.depth < 0.5
      // what kind of mark this ground takes
      let ink: Mark = [0, 0, 0, 0]
      if (on === 'road') ink = snowy > 0.3 ? [0.36, 0.39, 0.44, 0.4 * snowy] : [0.02, 0.02, 0.02, slide > 0.35 || (braking && pace > 14) ? 0.5 * (1 - now.rain * 0.7) : 0]
      else if (on === 'ice') ink = [0.9, 0.95, 1, 0.35]
      else if (on === 'sand') ink = snowy > 0.3 ? [0.52, 0.56, 0.62, 0.7] : wetSand ? [0.2, 0.15, 0.09, 0.6] : [0.42, 0.31, 0.18, 0.55]
      else if (on !== 'water') ink = snowy > 0.3 ? [0.50, 0.55, 0.63, 0.8 * snowy] : [0.12, 0.085, 0.045, 0.3 + 0.3 * now.rain + 0.25 * slide]
      if (!touching) ink[3] = 0
      tracks.forEach((t, k) => {
        const side = k ? 0.84 : -0.84, x = m.x + cos * side - sin * 1.3, z = m.z - sin * side - cos * 1.3, gone = Math.hypot(x - t.x, z - t.z)
        if (gone < APART) return
        const jumped = gone > 12, pos = t.g.getAttribute('position') as THREE.BufferAttribute, paint = t.g.getAttribute('aInk') as THREE.BufferAttribute, way = t.g.getAttribute('aWay') as THREE.BufferAttribute
        const wx = -(z - t.z) / gone, wz = (x - t.x) / gone
        t.run += Math.min(gone, 12)
        for (const e of [0, 1]) {
          const px = x + wx * (e ? 0.17 : -0.17), pz = z + wz * (e ? 0.17 : -0.17), i = t.head * 2 + e
          pos.setXYZ(i, px, groundAt(px, pz, b.y + 0.5, frozen).y + 0.025, pz)
          paint.setXYZW(i, ink[0], ink[1], ink[2], jumped ? 0 : ink[3])
          way.setXY(i, e ? 1 : -1, t.run)
          // a gap between the newest and the oldest piece
          paint.setW(((t.head + 1) % LONG) * 2 + e, 0)
          paint.setW(((t.head + 2) % LONG) * 2 + e, 0)
          pos.setXYZ(((t.head + 1) % LONG) * 2 + e, px, pos.getY(i), pz)
        }
        t.head = (t.head + 1) % LONG
        t.x = x
        t.z = z
        for (const a of [pos, paint, way]) a.needsUpdate = true
      })

      // snow, sand, dust or water thrown up behind the wheels
      const effort = Math.min(1, pace / 22) * (0.35 + 0.65 * Math.max(gas, slide)) + (gas && pace < 9 && on !== 'road' ? 0.35 : 0)
      let rate = 0
      if (g0.depth > 0.08) rate = Math.min(1, pace / 10) * 160
      else if (b.air) rate = 0
      else if (on === 'road') rate = Math.min(1, pace / 40) * (snowy * 70 + now.rain * (g0.under ? 0 : 110)) + (slide > 0.45 && !now.rain ? 40 * slide : 0)
      else rate = effort * (on === 'ice' ? 25 : 120)
      owed = Math.min(40, owed + rate * dt * (light ? 0.45 : 1))
      const water = g0.y + g0.depth + (g0.coast.off < -20 ? swell() : 0)
      while (owed >= 1) {
        owed--
        const side = Math.random() < 0.5 ? -0.84 : 0.84, rear = Math.random() < 0.75 ? -1.45 : 1.2, soft = Math.random() < 0.45
        const x = m.x + cos * side + sin * rear, z = m.z - sin * side + cos * rear, back = 0.25 + Math.random() * 0.25, h = 1 + Math.random() * 1.6 + pace * 0.03
        const vx = m.vx * back + some(1.2) + cos * side * 1.2, vz = m.vz * back + some(1.2) - sin * side * 1.2
        if (g0.depth > 0.08) puff(x, water + 0.05, z, vx + cos * side * pace * 0.25, h * 1.5 + pace * 0.12, vz - sin * side * pace * 0.25, 0.5 + Math.random() * 0.5, 0.82, 0.9, 0.94, soft ? 0.6 : 0.06 + Math.random() * 0.1)
        else if (snowy > 0.3) puff(x, b.y + 0.12, z, vx, h, vz, soft ? 1.1 : 0.7, 0.9, 0.94, 1, soft ? 0.65 + pace * 0.012 : 0.04 + Math.random() * 0.06)
        else if (on === 'road') { const k = now.rain > 0.3 ? 0.5 : 0.8; puff(x, b.y + 0.12, z, vx * 1.4, h * 0.7, vz * 1.4, 0.6, k * 0.95, k, k * 1.05, now.rain > 0.3 && !soft ? 0.03 + Math.random() * 0.04 : 0.5 + pace * 0.008) }
        else {
          const wet = now.rain > 0.4 || wetSand, c = on === 'sand' ? (wetSand ? [0.36, 0.28, 0.18] : [0.80, 0.68, 0.48]) : on === 'dirt' ? [0.50, 0.33, 0.20] : [0.42, 0.33, 0.20]
          if (wet && soft) continue
          const k = wet ? 0.5 : 1
          puff(x, b.y + 0.12, z, vx, h, vz, soft ? 1.3 : 0.7, c[0] * k, c[1] * k, c[2] * k, soft ? 0.7 + pace * 0.02 : 0.03 + Math.random() * 0.05)
        }
      }
      from.needsUpdate = move.needsUpdate = tint.needsUpdate = true
    },
  }
}
export type Trail = ReturnType<typeof makeTrail>
export function TrailView({ trail }: { trail: Trail }) {
  return <>{trail.meshes.map((m, i) => <primitive key={i} object={m} />)}</>
}
