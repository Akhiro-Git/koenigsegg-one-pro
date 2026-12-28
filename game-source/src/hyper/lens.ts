/** Now and then a raindrop lands on the picture: it sits there for a moment, gathers itself, and runs off. */
import * as THREE from 'three/webgpu'
import { noise, T, type N } from './kit'
const { uniform, vec2, float, Fn, If, smoothstep, mix } = T

const MANY = 4
type Drop = { x: number; y: number; r: number; age: number; stay: number; pace: number; from: number; seed: number }
const spots = Array.from({ length: MANY }, () => ({ a: uniform(new THREE.Vector4(0, 0, 0, 0)), b: uniform(new THREE.Vector4()) })), any = uniform(0)
const drops: (Drop | null)[] = Array(MANY).fill(null)
let wait = 1.5

/** `keen` puts a drop there at once, for tests. */
export function wetLens(dt: number, rain: number, speed: number, keen = false) {
  wait -= dt
  if ((rain > 0.5 && wait < 0 && dt > 0) || keen) {
    const i = drops.findIndex((d) => !d)
    // most of them away from the middle, where the road is
    if (i >= 0) { const side = Math.random() < 0.5 ? -1 : 1, x = 0.5 + side * (0.12 + Math.random() * 0.34), y = 0.08 + Math.random() * 0.5, r = 0.009 + Math.random() ** 2 * 0.014; drops[i] = { x, y, r, age: 0, stay: 0.9 + Math.random() * 1.8, pace: 0, from: y, seed: Math.random() * 40 } }
    wait = 2.2 + Math.random() * 4.5
  }
  let live = 0
  drops.forEach((d, i) => {
    const { a, b } = spots[i]
    if (!d) { a.value.set(0, 0, 0, 0); return }
    d.age += dt
    const run = d.age - d.stay
    if (run > 0) {
      // it stops and starts as it finds its way down, and gets smaller as it leaves water behind
      const go = 0.55 + 0.45 * Math.sin(d.age * 5 + d.seed) + 0.25 * Math.sin(d.age * 13 + d.seed * 2)
      d.pace += (Math.max(0.03, go) * (0.32 + d.r * 14) - d.pace) * Math.min(1, dt * 6)
      d.y += d.pace * dt; d.x += Math.sin(d.y * 24 + d.seed) * 0.012 * d.pace * dt * 8 + (d.x - 0.5) * Math.min(0.5, speed * 0.006) * dt; d.r *= Math.exp(-0.22 * dt)
    }
    if (d.y > 1.06 || rain < 0.5 && !keen && d.age > 6) { drops[i] = null; a.value.set(0, 0, 0, 0); return }
    live = 1
    const born = Math.min(1, d.age * 16), squash = 1 + 0.5 * Math.exp(-d.age * 9)
    a.value.set(d.x, d.y, d.r * born * squash, 1 + Math.min(0.55, d.pace * 0.9)); b.value.set(d.from, d.seed, Math.max(0, run), 0)
  })
  any.value = live
}

/** Where to look for this dot of the picture: a drop shows the whole scene, small and upside down. In z: how much light gets through. */
export const lens = Fn(([q, wide]: N[]) => {
  const to = q.toVar(), dim = float(1).toVar(), soft = float(0).toVar()
  If(any.greaterThan(0.5), () => {
    for (const { a, b } of spots) {
      const d = q.sub(a.xy).mul(vec2(wide, 1)).toVar(), r = a.z.max(1e-5), wob = noise(d.div(r).mul(0.045).add(b.y)).level(0)
      // pointed at the top while it runs
      const e = vec2(d.x.mul(smoothstep(0, -1.6, d.y.div(r)).mul(a.w.sub(1)).mul(1.8).add(1)), d.y.div(d.y.lessThan(0).select(a.w.mul(1.15).sub(0.1), 1))).div(r).add(wob.xy.sub(0.5).mul(0.35)), l = e.length()
      If(l.lessThan(1).and(a.z.greaterThan(0)), () => {
        const k = smoothstep(1, 0.8, l), bend = l.mul(l).mul(5).add(2.6)
        to.assign(mix(q, a.xy.sub(d.div(vec2(wide, 1)).mul(bend.mul(1.6))), k).clamp(0.002, 0.998)); soft.assign(k)
        dim.assign(mix(float(1), smoothstep(1.02, 0.55, l).mul(0.42).add(0.62).add(smoothstep(0.32, 0.05, e.sub(vec2(-0.34, -0.42)).length()).mul(0.35)), k))
      }).Else(() => {
        // the wet way it came, that breaks up into beads
        const up = a.y.sub(q.y), high = a.y.sub(b.x).max(1e-4), w = smoothstep(r.mul(0.5), r.mul(0.12), d.x.add(q.y.mul(24).add(b.y).sin().mul(0.0012)).abs()).mul(up.greaterThan(0).select(1, 0)).mul(up.lessThan(high).select(1, 0)).mul(smoothstep(0.42, 0.02, up)).mul(smoothstep(0.35, 0.6, noise(vec2(b.y, q.y.mul(1.4))).level(0).y.add(smoothstep(0.12, 0, up).mul(0.6))))
        to.addAssign(vec2(d.x.mul(-3), 0.004).mul(w)); dim.mulAssign(w.mul(0.10).add(1)); soft.assign(soft.max(w.mul(0.25)))
      })
    }
  })
  return T.vec4(to, dim, soft)
})
