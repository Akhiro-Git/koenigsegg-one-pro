import * as THREE from 'three'
import { isWheel, shaded } from '../drive/steering'
import type { CarState } from './chassis'

/** Every wheel of the car model turns, steers and moves up and down by itself. In order: front left, front right, rear left, rear right. */
const uni = { uSpins: { value: new THREE.Vector4() }, uTravel: { value: new THREE.Vector4() }, uTurn: { value: new THREE.Vector2() }, uTrack: { value: 0.9 }, uHot: { value: new THREE.Vector4() } }
const WHICH = 'vec4 which = position.z > 0.0 ? (position.x > 0.0 ? vec4(1.0, 0.0, 0.0, 0.0) : vec4(0.0, 1.0, 0.0, 0.0)) : (position.x > 0.0 ? vec4(0.0, 0.0, 1.0, 0.0) : vec4(0.0, 0.0, 0.0, 1.0));'

export function rigWheels(car: THREE.Object3D) {
  if (car.userData.rigged) return
  car.userData.rigged = true
  for (const o of car.children as THREE.Mesh[]) {
    const m = o.material as THREE.MeshStandardMaterial
    if (!m.isMeshStandardMaterial) continue
    shaded(m)
    if (!isWheel(o)) continue
    const before = m.onBeforeCompile, key = m.customProgramCacheKey(), brake = m.name === 'DiskBrake'
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r)
      Object.assign(s.uniforms, uni)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uSpins, uTravel, uHot;\nuniform vec2 uTurn;\nuniform float uTrack;\nvarying float vHot;')
        .replace('#include <beginnormal_vertex>', `${WHICH}\n#include <beginnormal_vertex>`)
        .replace('cos(uSpin), sn = sin(uSpin)', 'cos(dot(which, uSpins)), sn = sin(dot(which, uSpins))')
        .replace('vCarN = objectNormal;', `vCarN = objectNormal;
          float turned = dot(which.xy, uTurn);
          mat2 swing = mat2(cos(turned), -sin(turned), sin(turned), cos(turned));
          objectNormal.xz = swing * objectNormal.xz;`)
        .replace('vShade = _shade;', `vShade = _shade;
          vHot = dot(which, uHot);
          vec2 pivot = vec2(position.x > 0.0 ? uTrack : -uTrack, uAxles.x);
          if (position.z > 0.0) transformed.xz = swing * (transformed.xz - pivot) + pivot;
          transformed.y += dot(which, uTravel);`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHot;')
      // a hot disc glows, the caliper does not
      if (brake) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.16, 0.02) * vHot * (1.0 - carMask.g);')
    }
    m.customProgramCacheKey = () => `${key}-rigged`
    m.needsUpdate = true
  }
}

export function moveWheels({ wheels }: CarState) {
  const all = (f: (w: CarState['wheels'][number]) => number) => wheels.map(f) as [number, number, number, number]
  uni.uSpins.value.set(...all((w) => w.angle))
  uni.uTravel.value.set(...all((w) => w.travel))
  uni.uTurn.value.set(wheels[0].steer, wheels[1].steer)
  uni.uHot.value.set(...all((w) => Math.max(0, (w.disc - 420) / 300) ** 1.6 * 2.5))
}
