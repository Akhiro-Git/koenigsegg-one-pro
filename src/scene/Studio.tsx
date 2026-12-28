import { Environment, useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'

/** The lights the paint reflects. Never seen directly. */
const SKY = /* glsl */ `
  varying vec3 vDir;
  float edge(float a, float b, float x) { return smoothstep(a, b, x); }
  void main() {
    vec3 d = normalize(vDir);
    float up = d.y, az = atan(d.x, d.z);
    // painted walls and floor of a photo studio
    float room = mix(0.36, 0.10, edge(0.0, 0.6, up));
    room = mix(mix(0.26, 0.12, edge(0.0, -0.9, up)), room, edge(-0.01, 0.03, up));
    vec3 c = vec3(room);
    // one very large, softly graded ceiling light, longer than the car
    vec2 q = d.xz / max(up, 0.001);
    float ceiling = edge(0.95, 0.82, abs(q.x)) * edge(3.4, 2.6, abs(q.y)) * step(0.0, up);
    c += ceiling * mix(0.6, 1.0, edge(0.9, 0.0, abs(q.x))) * 6.5;
    // tall side walls of light with dark gaps between, to shape the paint
    float side = pow(abs(sin(az)), 2.2);
    c += mix(0.35, 1.0, edge(0.16, 0.42, up)) * edge(0.155, 0.175, up) * edge(0.50, 0.44, up) * edge(0.48, 0.56, side) * 5.0;
    c += edge(0.86, 0.97, abs(cos(az))) * edge(0.18, 0.21, up) * edge(0.44, 0.36, up) * 4.5;
    gl_FragColor = vec4(c * vec3(1.0, 0.995, 0.985), 1.0);
  }`

const FLOOR = /* glsl */ `
  varying vec2 vPos;
  uniform vec3 uFloor, uWall;
  uniform float uShade;
  uniform sampler2D uShadow;
  void main() {
    // light pools under the car and fades into the wall with no visible line
    vec3 c = mix(uFloor, uWall, smoothstep(1.0, 34.0, length(vPos * vec2(1.0, 0.8))));
    vec2 uv = vec2(vPos.x / 6.0, vPos.y / 9.0) + 0.5;
    vec2 e = smoothstep(vec2(0.0), vec2(0.12), uv) * smoothstep(vec2(1.0), vec2(0.88), uv);
    float s = mix(1.0, texture2D(uShadow, uv).r, e.x * e.y * uShade);
    gl_FragColor = vec4(c * mix(0.03, 1.0, pow(s, 1.25)), 1.0);
  }`

const col = (v: string, k = 1) => new THREE.Color(v).multiplyScalar(k)
const LIGHT = { wall: col('#e0e1e2'), floor: col('#ebebeb', 1.25) }
const DARK = { wall: col('#101011'), floor: col('#444445', 1.1) }
const NIGHT = col('#050506')
const room = { uFloor: { value: new THREE.Color() }, uWall: { value: new THREE.Color() }, uShade: { value: 1 }, uShadow: { value: null as THREE.Texture | null } }

/** dark: 0 is the light studio, 1 the dark one. power: 0 switches the dark studio off completely. */
export function setRoom(scene: THREE.Scene, dark: number, power: number, shade: number) {
  room.uWall.value.copy(LIGHT.wall).lerp(DARK.wall, dark).lerp(NIGHT, 1 - power)
  room.uFloor.value.copy(LIGHT.floor).lerp(DARK.floor, dark).lerp(NIGHT, 1 - power)
  room.uShade.value = shade
  ;(scene.background as THREE.Color | null)?.copy(room.uWall.value)
  scene.environmentIntensity = (1 - dark * 0.35) * power
}

export function Studio({ mobile }: { mobile: boolean }) {
  room.uShadow.value = useTexture('./img/floor.png')
  const [sky, floor] = useMemo(() => [
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fragmentShader: SKY,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    }),
    new THREE.ShaderMaterial({
      fragmentShader: FLOOR, uniforms: room,
      vertexShader: 'varying vec2 vPos; void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    }),
  ], [])
  return (
    <>
      <color attach="background" args={['#e0e1e2']} />
      <Environment resolution={mobile ? 512 : 1024} frames={1}>
        <mesh material={sky} frustumCulled={false}><sphereGeometry args={[50, 64, 48]} /></mesh>
      </Environment>
      <mesh rotation-x={-Math.PI / 2} material={floor}><circleGeometry args={[60, 96]} /></mesh>
    </>
  )
}
