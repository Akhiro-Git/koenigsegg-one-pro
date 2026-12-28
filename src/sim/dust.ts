import * as THREE from 'three'
import { dice } from '../drive/noise'

const WIDE = 15
/** Specks of dust and pollen that float in the sunlight around the camera. */
export function buildDust(most: number) {
  const r = dice(5), g = new THREE.BufferGeometry(), m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uColour: { value: new THREE.Color() }, uTall: { value: 1080 }, uShow: { value: 0 } },
    vertexShader: /* glsl */ `attribute vec4 aSeed; uniform float uTime, uTall, uShow; uniform vec3 uSun; varying float vA;
      void main() {
        vec3 way = vec3(uTime * 0.22, uTime * 0.035, uTime * 0.13) + vec3(sin(uTime * 0.5 + aSeed.w * 40.0), sin(uTime * 0.37 + aSeed.w * 90.0) * 0.6, cos(uTime * 0.43 + aSeed.w * 70.0)) * 0.5, box = vec3(${WIDE}.0, 7.0, ${WIDE}.0);
        vec3 p = mod(aSeed.xyz * box * 2.0 + way - cameraPosition, box * 2.0) - box; float far = length(p);
        vec4 v = viewMatrix * vec4(p + cameraPosition, 1.0);
        float side = max(0.0, dot(normalize(p), uSun));
        vA = uShow * (0.10 + 0.9 * pow(side, 6.0)) * smoothstep(0.7, 2.0, far) * smoothstep(${WIDE}.0, 6.0, far) * (0.6 + 0.4 * sin(uTime * 2.0 + aSeed.w * 200.0));
        float px = uTall * mix(0.005, 0.012, aSeed.w) / max(0.3, -v.z); gl_PointSize = max(1.6, px); vA *= min(1.0, px * px / 2.56);
        gl_Position = projectionMatrix * v; if (vA < 0.004) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uColour; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uColour * vA * smoothstep(1.0, 0.3, d), 1.0); }',
  }), seeds = new Float32Array(Math.max(1, most) * 4).map(() => r())
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, most) * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
  const o = new THREE.Points(g, m)
  o.frustumCulled = false; o.renderOrder = 7; o.visible = most > 0
  return o
}
