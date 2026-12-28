import * as THREE from 'three'
import { mood, patch } from './kit'
import type { Size, Vehicle } from './traffic'

type Ref = [number, number]
type Lod = { index: Ref; position: Ref; normal: Ref; part: Ref; count: number }
type Head = { name: string; axles: [number, number][]; wide: number; front: number; back: number; high: number; near: Lod; far: Lod }[]
/** How often each kind is seen, in the order of the file: sedan, sports sedan, coupe, compact, estate, suv, mpv, delivery van, taxi, truck, bus. */
export const SHARE = [4, 2, 1.5, 4, 3, 4, 1.5, 1.6, 2, 0.8, 0.8]
const PAINT = ['#e9e9e6', '#dcdddc', '#0d0e10', '#15171a', '#3b3f44', '#54595e', '#8d9398', '#a5a9ac', '#14233f', '#1d3c63', '#6d1216', '#8f1a17', '#24382c', '#8a7a62', '#5e6f7b', '#b9b2a2'].map((c) => new THREE.Color(c))
const VANS = ['#e6e6e2', '#d9dad8', '#9aa0a4', '#1c3a66', '#e6e6e2'].map((c) => new THREE.Color(c)), TAXI = new THREE.Color('#e2a008'), BUS = [new THREE.Color('#9d1a1d'), new THREE.Color('#144f86')]
/** paint, glass, gloss, black, tyre, rim, lamp, red, amber, plate, grey, white, wheel arch, roof, band, sign: colour, then roughness and metalness. */
const LOOK: [string, number, number][] = [['#fff', 0.27, 0.12], ['#07090b', 0.04, 0.3], ['#050506', 0.16, 0], ['#0b0b0c', 0.62, 0], ['#0d0d0e', 0.92, 0], ['#a6a8ac', 0.3, 0.85], ['#d9dcdf', 0.12, 0.35], ['#7a0806', 0.22, 0], ['#b04a06', 0.3, 0], ['#cfcfca', 0.45, 0], ['#45484a', 0.62, 0.1], ['#d8d9d8', 0.38, 0], ['#040404', 0.9, 0], ['#a9acab', 0.6, 0], ['#dcdcd6', 0.32, 0], ['#e0a81a', 0.4, 0]]

export function colourOf(name: string, tint: number) {
  const of = (l: THREE.Color[]) => l[Math.floor(tint * l.length) % l.length]
  return name === 'taxi' ? TAXI : name === 'solo-bus' ? of(BUS) : name === 'delivery' || name === 'truck' ? of(VANS) : of(PAINT)
}

/** Reads the packed cars and draws many of each kind at once. */
export function buildFleet(file: ArrayBuffer, most: number, near: number) {
  const long = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long))) as Head, base = 4 + long, group = new THREE.Group()
  const look = { uLook: { value: LOOK.map(([c, r, m]) => { const k = new THREE.Color(c); return new THREE.Vector4(k.r, k.g, k.b, r + Math.round(m * 100) * 2) }) } }
  const kinds = head.map((k) => {
    const axle = { value: new THREE.Vector4(k.axles[0][0], k.axles[0][1], k.axles[1][0], k.axles[1][1]) }, half = { value: k.wide }
    // the wheels turn and steer, and every part has its own look, all in one drawing
    const shape = (s: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, { uAxle: axle, uHalf: half }, look, mood)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
          attribute float part; attribute vec4 state; varying float vPart; varying vec4 vState; varying vec3 vRaw; uniform vec4 uAxle; uniform float uHalf;
          vec3 roll(vec3 p, float w, bool place) {
            if (w < 0.5) return p;
            vec2 ax = w < 1.5 ? uAxle.xy : uAxle.zw; float side = sign(place ? p.x : position.x), hub = side * (uHalf - 0.12);
            vec3 o = place ? vec3(hub, ax.y, ax.x) : vec3(0.0); p -= o;
            float c = cos(state.x), s = sin(state.x); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
            if (w < 1.5) { c = cos(state.y); s = sin(state.y); p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); }
            return p + o;
          }`)
        .replace('#include <begin_vertex>', 'float wheel = floor(part / 16.0); vPart = part - wheel * 16.0; vState = state; vec3 transformed = roll(position * 0.00025, wheel, true); vRaw = transformed;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = roll(normal, floor(part / 16.0), false);')
    }
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.3 })
    patch(paint, 'fleet', (s) => {
      shape(s)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying vec4 vState; varying vec3 vRaw; uniform vec4 uLook[16]; uniform float uNight, uWet, uSnow, uHalf;')
        .replace('#include <color_fragment>', `
          int k = int(vPart + 0.5); vec4 lk = uLook[k];
          diffuseColor.rgb = k == 0 ? vColor.rgb : lk.rgb;
          float shine = floor(lk.w * 0.5) * 0.01, rough_ = fract(lk.w * 0.5) * 2.0;
          // dust low on the body, and snow that lies on top
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.14, 0.12), k == 6 || k == 7 ? 0.0 : 0.35 * smoothstep(0.75, 0.15, vRaw.y));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(rough_, 0.08, uWet * 0.4 * step(vPart, 0.5)) + 0.25 * smoothstep(0.7, 0.2, vRaw.y);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = shine;')
        .replace('#include <emissivemap_fragment>', `
          float dusk = max(uNight, max(uWet, uSnow) * 0.7), outer = step(uHalf * 0.72, abs(vRaw.x)), flash = step(0.5, vState.w > 1.5 ? 1.0 : vState.w * sign(vRaw.x));
          if (k == 6) totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * (0.35 + 7.0 * dusk);
          if (k == 7) totalEmissiveRadiance += vec3(1.0, 0.012, 0.006) * (0.06 + 0.34 * dusk + 1.3 * vState.z);
          if ((k == 6 || k == 7 || k == 8) && outer > 0.5) totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.9, 0.52, 0.01), flash);
          if (k == 15) totalEmissiveRadiance += vec3(1.0, 0.65, 0.12) * (0.1 + 2.0 * uNight);`)
    })
    const dark = new THREE.MeshDepthMaterial()
    patch(dark, 'fleet-d', shape)
    const make = (l: Lod, count: number) => {
      const g = new THREE.BufferGeometry(), view = <T,>(T: new (b: ArrayBuffer, o: number, n: number) => T, [o, n]: Ref) => new T(file, base + o, n)
      g.setAttribute('position', new THREE.BufferAttribute(view(Int16Array, l.position), 3)); g.setAttribute('normal', new THREE.BufferAttribute(view(Int8Array, l.normal), 3, true)); g.setAttribute('part', new THREE.BufferAttribute(view(Uint8Array, l.part), 1)); g.setIndex(new THREE.BufferAttribute(view(Uint16Array, l.index), 1))
      const state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)
      state.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('state', state)
      const o = new THREE.InstancedMesh(g, paint, count)
      o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      o.customDepthMaterial = dark; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0
      group.add(o)
      return { o, state }
    }
    return { near: make(k.near, 14), far: make(k.far, most) }
  })
  const size = head.map((k): Size => ({ front: k.front, back: -k.back, wide: k.wide, axles: k.axles, mass: k.front > 5 ? 11000 : k.front > 3 ? 6500 : k.front > 2.6 ? 2300 : 1300 + k.high * 130, big: k.front > 3 }))
  // under every car lies a soft shade, and at night its lamps light the road
  const quad = (w: number, l: number, z: number, y: number) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, y, z)
  const shade = new THREE.InstancedMesh(quad(1, 1, 0, 0.02), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; void main() { vec2 a = smoothstep(1.0, 0.62, abs(vU)); gl_FragColor = vec4(0.0, 0.0, 0.0, a.x * a.y * 0.72); }' }), most * 2)
  const beam = new THREE.InstancedMesh(quad(8, 20, 10.5, 0.035), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: mood, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -10, vertexShader: 'varying vec2 vU; void main() { vU = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; uniform float uNight, uWet; void main() { float f = vU.y, w = 0.26 + 0.62 * f, a = smoothstep(w, w * 0.25, abs(vU.x)) * smoothstep(0.0, 0.1, f) * pow(max(1.0 - f, 0.0), 1.5); gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * a * 0.16 * uNight * (1.0 - 0.5 * uWet), 1.0); }' }), most)
  for (const o of [shade, beam]) { o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(o) }
  shade.renderOrder = 2; beam.renderOrder = 3
  const m = new THREE.Matrix4(), flat = new THREE.Matrix4(), e = new THREE.Euler(), grow = new THREE.Vector3()
  return {
    group, size, names: head.map((k) => k.name),
    /** Puts every vehicle in its place. `parked` ones neither cast beams nor blink. */
    draw(list: Vehicle[], parked: Vehicle[], cam: THREE.Vector3, t: number) {
      const n = kinds.map(() => [0, 0])
      let s = 0, b = 0
      const on = t % 0.9 < 0.48
      beam.visible = mood.uNight.value > 0.02
      for (const [cars, still] of [[list, false], [parked, true]] as const) for (const c of cars) {
        if (!c.live) continue
        const d = Math.hypot(c.x - cam.x, c.z - cam.z)
        if (d > (still ? 230 : 340)) continue
        m.makeRotationFromEuler(e.set(c.pitch, c.yaw, 0, 'YXZ')).setPosition(c.x, c.y, c.z)
        const k = kinds[c.model], i = n[c.model], fine = d < near && i[0] < 14, l = fine ? k.near : k.far, at = fine ? i[0]++ : i[1]++
        if (at >= l.o.instanceMatrix.count) continue
        l.o.setMatrixAt(at, m)
        l.o.setColorAt(at, colourOf(head[c.model].name, c.tint))
        l.state.setXYZW(at, c.spin, c.steer, still ? -0.03 : c.brake, on ? c.blink : 0)
        if (s < shade.instanceMatrix.count) shade.setMatrixAt(s++, flat.copy(m).scale(grow.set(c.size.wide * 2.5, 1, (c.size.front + c.size.back) * 1.12)))
        if (!still && beam.visible && d < 200) { beam.setMatrixAt(b++, flat.copy(m).multiply(nose.makeTranslation(0, 0, c.size.front - 2.2))) }
      }
      kinds.forEach((k, i) => { for (const [l, c] of [[k.near, n[i][0]], [k.far, Math.min(n[i][1], most)]] as const) { l.o.count = c; l.o.visible = c > 0; if (c) { l.o.instanceMatrix.needsUpdate = l.o.instanceColor!.needsUpdate = l.state.needsUpdate = true } } })
      shade.count = s; beam.count = b
      shade.instanceMatrix.needsUpdate = beam.instanceMatrix.needsUpdate = true
    },
  }
}
const nose = new THREE.Matrix4()
export type Fleet = ReturnType<typeof buildFleet>
/** A car that stands at the kerb. */
export const parkedCar = (fleet: Fleet, x: number, z: number, yaw: number, dice: () => number): Vehicle => {
  const model = [0, 1, 2, 3, 3, 4, 5, 5, 6, 7][Math.floor(dice() * 10)]
  return { id: -1, model, size: fleet.size[model], tint: dice(), x, z, y: 0, yaw: yaw + (dice() - 0.5) * 0.03, pitch: 0, live: true, spin: dice() * 6, steer: (dice() - 0.5) * 0.3, brake: 0, blink: 0, s: 0, v: 0, go: false, since: 0, temper: 1, stuck: 0, honk: false, loose: false, vx: 0, vz: 0, w: 0, rest: 0, pick: 0 } as unknown as Vehicle
}
