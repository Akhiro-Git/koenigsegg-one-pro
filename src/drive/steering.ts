import * as THREE from 'three'

/** Lets the front wheels of the site's car turn left and right, about the middle of each tyre. */
export const steer = { uSteer: { value: 0 }, uTrack: { value: 0.85 } }
/** The light around the car: how much of the open sky reaches it, and how close the nearest lamp is. uFrost is the snow that has settled on it. */
export const outside = { uOutside: { value: 1 }, uLamps: { value: 0 }, uFrost: { value: 0 } }
const PARTS = ['Rims', 'Tyre', 'DiskBrake']
export const isWheel = (o: THREE.Object3D) => PARTS.includes(((o as THREE.Mesh).material as THREE.Material).name)

export function addSteering(car: THREE.Object3D) {
  if (car.userData.steers) return
  car.userData.steers = true
  for (const o of car.children as THREE.Mesh[]) {
    const m = o.material as THREE.MeshStandardMaterial
    if (!m.isMeshStandardMaterial) continue // lamps shine by themselves
    shaded(m)
    if (!isWheel(o)) continue
    if (m.name === 'Tyre') {
      const p = o.geometry.getAttribute('position')
      let near = Infinity, far = 0
      for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) { const x = Math.abs(p.getX(i)); near = Math.min(near, x); far = Math.max(far, x) }
      steer.uTrack.value = (near + far) / 2
    }
    const before = m.onBeforeCompile, key = m.customProgramCacheKey()
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r)
      Object.assign(s.uniforms, steer)
      const axles = m.name === 'DiskBrake' ? 'uniform vec4 uAxles;' : ''
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uSteer, uTrack;\n${s.vertexShader.includes('uniform vec4 uAxles') ? '' : axles}`)
        .replace('vCarN = objectNormal;', `vCarN = objectNormal;
          float turned = position.z > 0.0 ? uSteer : 0.0;
          mat2 swing = mat2(cos(turned), -sin(turned), sin(turned), cos(turned));
          objectNormal.xz = swing * objectNormal.xz;`)
        .replace('vShade = _shade;', `vShade = _shade;
          vec2 pivot = vec2(position.x > 0.0 ? uTrack : -uTrack, uAxles.x);
          if (position.z > 0.0) transformed.xz = swing * (transformed.xz - pivot) + pivot;`)
    }
    m.customProgramCacheKey = () => `${key}-steers`
    m.needsUpdate = true
  }
}

/** Darkens the car in shade and in the tunnel, and lets warm lamps light it from above. */
export function shaded(m: THREE.MeshStandardMaterial) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    Object.assign(s.uniforms, outside)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uOutside, uLamps, uFrost;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uFrost > 0.0) {
          float flat_ = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), crumb = fract(sin(dot(floor(vViewPosition.xy * 60.0), vec2(12.9898, 78.233))) * 43758.5453);
          float lies = smoothstep(1.02 - uFrost * 0.42, 1.10 - uFrost * 0.34, flat_ + (crumb - 0.5) * 0.05);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.96), lies * 0.9);
          metalnessFactor *= 1.0 - lies;
          roughnessFactor = mix(roughnessFactor, 0.9, lies);
        }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        vec3 above = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        reflectedLight.directDiffuse *= uOutside;
        reflectedLight.directSpecular *= uOutside;
        reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * uOutside + diffuseColor.rgb * vec3(1.0, 0.66, 0.34) * uLamps * (0.12 + 0.5 * max(dot(normal, above), 0.0));
        reflectedLight.indirectSpecular *= uOutside;
        #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect *= uOutside;
        clearcoatSpecularIndirect *= uOutside;
        #endif`)
  }
  m.customProgramCacheKey = () => `${key}-shaded`
}
