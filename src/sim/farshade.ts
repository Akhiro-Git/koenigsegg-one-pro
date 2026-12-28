import * as THREE from 'three'
import { lit } from './glow'
import { patch } from './kit'

const REACH = 640, SIZE = 2048, uni = { tFar: { value: null as THREE.Texture | null }, uFar: { value: new THREE.Matrix4() } }
/** The shadows near the car are sharp and drawn every frame. This is one wide picture of the shadows of all the houses, for everything further away. */
export function drawFarShade(gl: THREE.WebGLRenderer, bodies: THREE.Object3D, sun: THREE.Vector3, mid = new THREE.Vector3(10, 0, 10)) {
  uni.tFar.value?.dispose()
  const depth = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType), rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture: depth, type: THREE.UnsignedByteType }), cam = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, 2000), was = gl.getRenderTarget()
  cam.position.copy(mid).addScaledVector(sun, 1000)
  cam.lookAt(mid)
  cam.updateMatrixWorld()
  const auto = gl.shadowMap.autoUpdate
  gl.shadowMap.autoUpdate = false
  gl.setRenderTarget(rt)
  gl.clear()
  gl.render(bodies, cam)
  gl.setRenderTarget(was)
  gl.shadowMap.autoUpdate = auto
  uni.tFar.value = depth
  uni.uFar.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
}
export function farShade(m: THREE.Material) {
  lit(m)
  if (m.userData.far || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return
  m.userData.far = true
  patch(m, 'far', (s) => {
    Object.assign(s.uniforms, uni)
    s.fragmentShader = s.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
      #ifdef USE_SHADOWMAP
      uniform highp sampler2D tFar; uniform mat4 uFar;
      float farSun(vec3 seen, vec3 n) {
        vec3 w = cameraPosition - seen * mat3(viewMatrix) + (n * mat3(viewMatrix)) * 0.5;
        vec3 p = (uFar * vec4(w, 1.0)).xyz;
        if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) return 1.0;
        vec2 t = p.xy * ${SIZE}.0 - 0.5, f = fract(t); ivec2 i = ivec2(floor(t));
        vec4 d = step(vec4(p.z - 0.0006), vec4(texelFetch(tFar, i, 0).r, texelFetch(tFar, i + ivec2(1, 0), 0).r, texelFetch(tFar, i + ivec2(0, 1), 0).r, texelFetch(tFar, i + ivec2(1, 1), 0).r));
        return mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y);
      }
      #endif`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', `
      float farLit = 1.0;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      { vec2 k = abs(vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - 0.5) * 2.0; float beyond = smoothstep(0.9, 0.99, max(k.x, k.y)); if (beyond > 0.0) farLit = mix(1.0, farSun(vViewPosition, normal), beyond); }
      #endif
      #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`).replace(/(getShadow\( directionalShadowMap[^;]*;)/, '$1\n directLight.color *= farLit;'))
  })
}
