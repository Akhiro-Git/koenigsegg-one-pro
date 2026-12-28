import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { look } from './look'
import { ramp, stateAt, story } from './timeline'

/** The baked air around the car: cells across (half the car), up and along. Made by renders/smoke.py. */
const [W, H, L] = [48, 44, 208]

/** Loads the baked air. Every value is stored as the step from its neighbour along the car. */
async function loadAir() {
  const file = await fetch('./img/air.bin')
  if (!file.ok || !file.body) throw new Error('The airflow map is missing')
  const steps = new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const layer = W * H, size = layer * L, data = new Uint8Array(size * 4)
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < size; i++) data[i * 4 + c] = steps[c * size + i] + (i < layer ? 0 : data[(i - layer) * 4 + c])
  }
  return volume(data, W, H, L)
}
function volume(data: Uint8Array<ArrayBuffer>, w: number, h: number, d: number) {
  const t = new THREE.Data3DTexture(data, w, h, d)
  t.format = THREE.RGBAFormat
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** A block of noise that repeats without a seam: soft clouds in red, thin wisps in green, and two more clouds to stir with. */
function makeNoise(n = 64) {
  const data = new Uint8Array(n ** 3 * 4)
  let seed = 7
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const clouds = (cells: number) => {
    const grid = Float32Array.from({ length: cells ** 3 }, random), out = new Float32Array(n ** 3)
    const at = Array.from({ length: n }, (_, i) => { const f = (i / n) * cells, a = Math.floor(f), k = f - a; return [a, (a + 1) % cells, k * k * k * (k * (k * 6 - 15) + 10)] as const })
    let i = 0
    for (const [z0, z1, kz] of at) for (const [y0, y1, ky] of at) for (const [x0, x1, kx] of at) {
      const row = (y: number, z: number) => { const r = (z * cells + y) * cells; return grid[r + x0] + (grid[r + x1] - grid[r + x0]) * kx }
      const a = row(y0, z0) + (row(y1, z0) - row(y0, z0)) * ky, b = row(y0, z1) + (row(y1, z1) - row(y0, z1)) * ky
      out[i++] = a + (b - a) * kz
    }
    return out
  }
  const [a, b, c, d, e] = [5, 10, 21, 6, 7].map(clouds)
  for (let i = 0; i < n ** 3; i++) {
    const wisp = 1 - Math.abs(2 * b[i] - 1) * 0.65 - Math.abs(2 * c[i] - 1) * 0.35
    data.set([a[i] * 0.56 + b[i] * 0.29 + c[i] * 0.15, wisp, d[i], e[i]].map((v) => v * 255), i * 4)
  }
  const t = volume(data, n, n, n)
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  return t
}

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const MARCH = /* glsl */ `
  precision highp sampler3D;
  varying vec2 vUv;
  uniform sampler3D uAir, uNoise;
  uniform sampler2D uDepth;
  uniform mat4 uToView, uToWorld;
  uniform vec2 uSize;
  uniform float uRun, uFront, uWind, uHead, uTail;

  float smoke(vec3 p, bool fine) {
    vec4 air = texture(uAir, vec3(abs(p.x) / 2.4, p.y / 2.2, (p.z + 5.0) / 10.4));
    vec2 from = vec2(max(abs(p.x) + air.r * 2.4 - 1.2, 0.0) * sign(p.x), p.y + air.g * 2.4 - 1.2); // where this air came in
    float way = 5.4 - p.z + air.b * 5.0 - 1.0, stir = air.a; // how far it has travelled
    float bank = exp(-pow(from.x / 0.76, 2.0)) * smoothstep(1.62, 0.70, from.y);
    bank *= smoothstep(5.35, 3.6, p.z) * smoothstep(-5.0, -2.9, p.z);
    if (bank < 0.004) return 0.0;
    float loose = 0.10 + 0.05 * smoothstep(1.0, 8.0, way) + stir * 0.85;
    vec3 roll = texture(uNoise, vec3(p.xy * 0.52, p.z * 0.40 + uRun * 0.17)).rba - 0.5;
    // the pattern is drawn out along the car, less so in the stirred air behind it. All of it moves on by the same steps, so it never tears apart
    vec3 q = (vec3(from, way - 12.0) + roll * loose) * vec3(0.50, 0.62, mix(0.17, 0.42, stir)) - vec3(0.0, 0.0, (uRun - 12.0) * 0.17);
    float n = texture(uNoise, q).r;
    float wisp = fine ? texture(uNoise, q * vec3(2.3, 2.3, 1.9) + 0.37 + roll * stir * 0.2).g : 0.62;
    // the edges of the bank are eaten away by the same noise, so it ends in billows rather than in a line
    float d = smoothstep(0.465, 0.79, n * 0.70 + wisp * 0.30 - (1.0 - bank) * 0.34);
    return d * sqrt(bank) * mix(1.0, 0.8, stir) * smoothstep(0.0, 1.5, uFront - way + n * 1.6);
  }

  void main() {
    vec4 h = uToView * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 eye = uToWorld[3].xyz, ray = normalize(mat3(uToWorld) * (h.xyz / h.w));
    // stop at the car, or at the floor
    float z = texture2D(uDepth, vUv).r, wall = 1e3;
    if (z < 1.0) { vec4 v = uToView * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); wall = length(v.xyz / v.w); }
    vec3 a = (vec3(-1.6, 0.0, -5.0) - eye) / ray, b = (vec3(1.6, 1.95, 5.35) - eye) / ray, lo = min(a, b), hi = max(a, b);
    float near = max(max(lo.x, lo.y), max(lo.z, 0.0)), far = min(min(hi.x, hi.y), min(hi.z, wall));
    gl_FragColor = vec4(0.0);
    if (far <= near) return;
    float gap = max((far - near) / float(STEPS), 0.03);
    float s = near + gap * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 light = vec3(0.0);
    float clear = 1.0;
    for (int i = 0; i < STEPS; i++) {
      if (s > far || clear < 0.02) break;
      vec3 p = eye + ray * s;
      float d = smoke(p, true);
      if (d > 0.004) {
        float above = smoke(p + vec3(0.03, 0.16, 0.05), false) + smoke(p + vec3(0.06, 0.40, 0.10), false);
        vec3 c = vec3(0.80, 0.86, 0.93) * (0.055 + 0.80 * exp(-above * 2.3));
        // the headlights shine into it, and the tail lights colour it
        vec3 e = vec3(abs(p.x) - 0.76, p.y - 0.57, p.z - 1.95);
        c += vec3(0.92, 0.96, 1.0) * uHead * smoothstep(0.30, 0.02, length(e.xy) / (e.z + 0.25)) * smoothstep(0.0, 0.2, e.z) * 1.5 / (0.6 + e.z * e.z);
        vec3 r = vec3(max(abs(p.x) - 0.7, 0.0), p.y - 0.70, p.z + 2.2);
        c += vec3(1.0, 0.05, 0.03) * min(uTail, 8.0) * 0.10 * smoothstep(0.35, -0.2, r.z) / (0.12 + dot(r, r) * 2.2);
        float thin = exp(-d * gap * uWind);
        light += clear * (1.0 - thin) * c;
        clear *= thin;
      }
      s += gap;
    }
    gl_FragColor = vec4(light, 1.0 - clear);
  }`
/** Lays the smoke, which is worked out at a lower resolution, over the picture without letting it bleed across the car's edges. */
const LAY = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uSmoke, uDepth;
  uniform vec2 uSize, uClip;
  uniform float uAmount;
  float away(vec2 uv) { float z = texture2D(uDepth, uv).r * 2.0 - 1.0; return z > 0.99999 ? 60.0 : 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)); }
  void main() {
    vec2 at = vUv * uSize - 0.5, base = floor(at), f = at - base;
    float here = away(vUv), sum = 0.0;
    vec4 c = vec4(0.0);
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
      vec2 o = vec2(x, y), uv = (base + o + 0.5) / uSize, far = (o - f) / 1.15;
      float w = exp(-dot(far, far)) / (0.02 + abs(away(uv) - here));
      c += texture2D(uSmoke, uv) * w;
      sum += w;
    }
    gl_FragColor = c / sum * uAmount;
  }`

/** The wind tunnel: real smoke, moving through a 3D volume that carries it around the car and lets it tumble behind. */
export function Smoke({ calm, mobile }: { calm: boolean; mobile: boolean }) {
  const { gl, scene, camera, size, viewport, invalidate } = useThree()
  const kit = useMemo(() => {
    const depth = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
    const smoke = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    const clip = { value: new THREE.Vector2() }, small = { value: new THREE.Vector2() }
    const march = new THREE.ShaderMaterial({
      vertexShader: FULL, fragmentShader: MARCH, depthTest: false, depthWrite: false, defines: { STEPS: mobile ? 26 : 48 },
      uniforms: { uAir: { value: null }, uNoise: { value: null }, uDepth: { value: depth.depthTexture }, uToView: { value: new THREE.Matrix4() }, uToWorld: { value: new THREE.Matrix4() }, uSize: small, uRun: { value: 0 }, uFront: { value: 0 }, uWind: { value: 0 }, uHead: look.uHead, uTail: look.uTail },
    })
    const lay = new THREE.ShaderMaterial({
      vertexShader: FULL, fragmentShader: LAY, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uSmoke: { value: smoke.texture }, uDepth: { value: depth.depthTexture }, uSize: small, uClip: clip, uAmount: { value: 0 } },
    })
    const sheet = new THREE.PlaneGeometry(2, 2)
    const page = new THREE.Mesh(sheet, march), top = new THREE.Mesh(sheet, lay)
    page.frustumCulled = top.frustumCulled = false
    top.renderOrder = 5
    top.visible = false
    return { depth, smoke, march, lay, sheet, clip, small, top, passes: new THREE.Scene().add(page), shell: new THREE.Scene(), plain: new THREE.MeshBasicMaterial({ colorWrite: false }), warm: false }
  }, [mobile])

  useEffect(() => {
    let gone = false
    loadAir().then((air) => {
      if (gone) return air.dispose()
      kit.march.uniforms.uAir.value = air
      kit.march.uniforms.uNoise.value = makeNoise()
      invalidate()
    }, (e) => console.error(e))
    return () => {
      gone = true
      for (const k of ['uAir', 'uNoise']) kit.march.uniforms[k].value?.dispose()
      for (const o of [kit.depth, kit.smoke, kit.march, kit.lay, kit.sheet, kit.plain]) o.dispose()
    }
  }, [kit, invalidate])

  useFrame((_, dt) => {
    const { air, wind } = stateAt(story.p), u = kit.march.uniforms
    const ready = !!u.uAir.value
    kit.top.visible = ready && (air > 0.01 || !kit.warm) // drawn once, unseen, so the scene starts without a hitch
    if (!kit.top.visible) return
    const car = scene.getObjectByName('car')
    if (!car) return
    kit.warm = true
    if (!kit.shell.children.length) {
      car.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        const copy = new THREE.Mesh(o.geometry, kit.plain)
        copy.matrixAutoUpdate = false
        copy.matrix.copy(o.matrixWorld)
        kit.shell.add(copy)
      })
    }
    const cam = camera as THREE.PerspectiveCamera
    cam.updateMatrixWorld()
    kit.clip.value.set(cam.near, cam.far)
    u.uToView.value.copy(cam.projectionMatrixInverse)
    u.uToWorld.value.copy(cam.matrixWorld)
    if (!calm) u.uRun.value = (u.uRun.value + Math.min(dt, 0.05) * (1.3 + wind * 3.4)) % 4000
    u.uFront.value = calm ? 40 : THREE.MathUtils.lerp(-1.6, 17, ramp(story.p, 5.07, 5.36))
    u.uWind.value = 4.2
    kit.lay.uniforms.uAmount.value = air

    const w = Math.round(size.width * viewport.dpr), h = Math.round(size.height * viewport.dpr)
    const k = Math.min(1, (mobile ? 340 : 560) / Math.min(w, h))
    kit.depth.setSize(w, h)
    kit.smoke.setSize(Math.round(w * k), Math.round(h * k))
    kit.small.value.set(kit.smoke.width, kit.smoke.height)
    const target = gl.getRenderTarget(), clears = gl.autoClear
    gl.autoClear = true
    gl.setRenderTarget(kit.depth)
    gl.render(kit.shell, cam)
    gl.setRenderTarget(kit.smoke)
    gl.render(kit.passes, cam)
    gl.setRenderTarget(target)
    gl.autoClear = clears
  })
  return <primitive object={kit.top} />
}
