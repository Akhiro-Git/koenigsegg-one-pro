import { useFrame } from '@react-three/fiber'
import { useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import { daylight } from './daylight'
import { dice } from './noise'
import { airUniforms } from './weather'
import { wind } from './wind'

/** Snow, leaves and rain. They fill a box that moves with the camera, and streak past as the car goes faster. */
const KINDS = [
  { air: 'y', count: 2600, box: [44, 20, 44], fall: -1.7, blown: 0.45, size: [0.028, 0.028], blur: 0.014, sway: 0.5 },
  { air: 'x', count: 220, box: [50, 16, 50], fall: -1.1, blown: 0.5, size: [0.075, 0.05], blur: 0.004, sway: 1.1 },
  { air: 'z', count: 3000, box: [36, 18, 36], fall: -13, blown: 0.6, size: [0.0055, 0.0055], blur: 0.026, sway: 0 },
] as const

const VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uBox, uMoved, uVelocity;
  uniform vec2 uSize;
  uniform float uTime, uBlur, uSway, uAmount, uKind;
  varying vec2 vUv;
  varying float vSeed, vFade;
  void main() {
    vUv = uv;
    vSeed = aSeed.w;
    vec3 p = aSeed.xyz * uBox + uMoved + uSway * vec3(sin(uTime * (0.7 + aSeed.w) + aSeed.x * 40.0), 0.3 * sin(uTime * 1.3 + aSeed.y * 40.0), cos(uTime * (0.6 + aSeed.w) + aSeed.z * 40.0));
    p = mod(p - cameraPosition, uBox) - uBox * 0.5; // from the camera
    float far = length(p);
    vFade = smoothstep(uBox.x * 0.5, uBox.x * 0.3, far) * smoothstep(0.8, 2.2, far) * step(aSeed.w, uAmount);
    vec3 run = uVelocity * uBlur, line = normalize(run + vec3(0.0, -0.0001, 0.0)), wide = normalize(cross(line, p));
    vec2 q = position.xy;
    float size = 1.0 + aSeed.y * 0.8;
    vec3 at;
    if (uKind > 0.5 && uKind < 1.5) { // a leaf turns over as it falls
      float a = uTime * (2.0 + aSeed.x * 3.0) + aSeed.z * 30.0, b = uTime * 1.7 + aSeed.y * 20.0;
      vec3 e = vec3(cos(a), 0.0, sin(a)), f = normalize(vec3(-sin(a) * cos(b), sin(b) + 0.2, cos(a) * cos(b)));
      at = p + (e * q.x * uSize.x + f * q.y * uSize.y) * 2.0 * size;
    } else at = p + wide * q.x * uSize.x * 2.0 * size + line * q.y * (uSize.y * 2.0 * size + length(run));
    if (vFade <= 0.0) at = vec3(0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + at, 1.0);
  }`
const FRAGMENT = /* glsl */ `
  uniform float uKind, uNight, uOpen;
  varying vec2 vUv;
  varying float vSeed, vFade;
  void main() {
    vec2 e = abs(vUv - 0.5) * 2.0;
    float a = vFade * uOpen;
    vec3 c = vec3(0.95, 0.97, 1.0);
    if (uKind < 0.5) a *= smoothstep(1.0, 0.3, length(e)) * 0.95;
    else if (uKind < 1.5) { a *= step(e.x + e.y * e.y * 0.7, 0.9); c = mix(vec3(0.72, 0.36, 0.05), vec3(0.50, 0.10, 0.03), fract(vSeed * 91.7)); }
    else { a *= (1.0 - e.x) * (1.0 - e.y) * 0.30; c = vec3(0.78, 0.84, 0.90); }
    if (a < 0.01) discard;
    gl_FragColor = vec4(c * mix(1.0, 0.16, uNight), a);
  }`

/** speed is the player's velocity, and open is 0 inside the tunnel. */
export function Falling({ ride, light, calm }: { ride: RefObject<{ vx: number; vz: number; open: number }>; light: boolean; calm: boolean }) {
  const meshes = useMemo(() => KINDS.map((k, kind) => {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), roll = dice(300 + kind * 9000), n = Math.round(k.count * (light ? 0.45 : 1))
    g.index = quad.index
    g.setAttribute('position', quad.getAttribute('position'))
    g.setAttribute('uv', quad.getAttribute('uv'))
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, roll), 4))
    g.instanceCount = n
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uNight: daylight.uNight, uBox: { value: new THREE.Vector3(...k.box) }, uMoved: { value: new THREE.Vector3() }, uVelocity: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(...k.size) }, uBlur: { value: k.blur }, uSway: { value: k.sway }, uAmount: { value: 0 }, uKind: { value: kind }, uOpen: { value: 1 } },
    }))
    m.frustumCulled = false
    m.renderOrder = 8
    return m
  }), [light])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * (calm ? 0.35 : 1)
    meshes.forEach((m, i) => {
      const k = KINDS[i], u = m.material.uniforms, amount = airUniforms.uAir.value[k.air]
      m.visible = amount > 0.02
      u.uTime.value += dt
      u.uAmount.value = amount
      u.uOpen.value += (ride.current.open - u.uOpen.value) * Math.min(1, dt * 12)
      u.uMoved.value.addScaledVector(u.uVelocity.value.set(wind.x * k.blown, k.fall, wind.z * k.blown), dt)
      for (const a of ['x', 'y', 'z'] as const) u.uMoved.value[a] %= u.uBox.value[a]
      if (!calm) { u.uVelocity.value.x -= ride.current.vx; u.uVelocity.value.z -= ride.current.vz }
    })
  })
  return <group>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>
}
