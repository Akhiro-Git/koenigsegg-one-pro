import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { look } from '../story/look'
import { BAR_LIGHT, lightBar } from './lightBar'

const URL = './models/mcqueen.glb'
const LENGTH = 4.5
useGLTF.preload(URL, false, true)

const COMMON = /* glsl */ `
  uniform sampler2D uMask;
  uniform vec3 uUnder, uPaint, uAccent, uWheel;
  uniform vec2 uPaintMR, uAccentMR, uWheelMR;
  uniform float uBare, uFlow, uTrace, uRim, uGhost, uCabin, uHead, uTail, uBlur;
  varying vec3 vCar, vCarN;
  varying float vShade;
  vec2 carMask;
  float carFlow, pane = 0.0;
  float twill(vec2 p) {
    p /= 0.011;
    vec2 c = floor(p);
    float warp = step(mod(c.x + c.y, 4.0), 1.5);
    vec2 f = fract(p) - 0.5;
    float t = mix(0.25 + 0.25 * (1.0 - 4.0 * f.y * f.y), 0.8 + 0.4 * (1.0 - 4.0 * f.x * f.x), warp);
    return mix(t, 0.7, smoothstep(0.35, 1.2, max(fwidth(p.x), fwidth(p.y)))); // fades before it can shimmer
  }
  ${BAR_LIGHT}
  float wave(vec3 p) { return sin(p.x * 5.0 + p.y * 3.0) * 0.10 + sin(p.y * 11.0 - p.x * 7.0) * 0.05 + sin(p.x * 23.0 + p.y * 17.0) * 0.015; }`

const SPIN = /* glsl */ `
  vec2 ax = position.z > 0.0 ? uAxles.xy : uAxles.zw;
  float cs = cos(uSpin), sn = sin(uSpin);
  mat2 roll = mat2(cs, -sn, sn, cs);`

/** Parts seen through the glass, which the bake treats as sealed. */
const INSIDE = ['Seats', 'InCarbonFiber', 'Cockpit', 'Emissive', 'Steel']

/** Real car paint is a matt colour under a clear, glossy coat. One shiny layer on its own looks like tinted chrome. */
function lacquer(src: THREE.MeshStandardMaterial) {
  const m = new THREE.MeshPhysicalMaterial()
  THREE.MeshStandardMaterial.prototype.copy.call(m, src)
  m.defines = { STANDARD: '', PHYSICAL: '' }
  m.clearcoat = 1
  m.clearcoatRoughness = 0.04
  return m
}

/** Adds the story effects to one of the car's materials. The mask is red for paint and green for accent. */
function direct(m: THREE.MeshStandardMaterial) {
  const part = m.name
  const mask = { value: m.aoMap }
  const masked = !!m.aoMap
  m.aoMap = null
  const paint = part === 'Body', wheel = part === 'Rims', rolls = wheel || part === 'Tyre'
  const solid = rolls || part === 'DiskBrake' || part === 'Emissive' // stays visible when the body turns to glass
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look, { uMask: mask })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCar, vCarN;\nattribute float _shade;\nvarying float vShade;\nuniform float uSpin;\nuniform vec4 uAxles;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${rolls ? `${SPIN} objectNormal.zy = roll * objectNormal.zy;` : ''}
        vCarN = objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${rolls ? 'transformed.zy = roll * (transformed.zy - ax) + ax;' : ''}
        vCar = transformed;
        vShade = _shade;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // baked shading: gaps, arches and the underside see less of the room, so they get less light and fewer reflections
        float open = clamp(vShade * 1.7, 0.0, 1.0);
        ${INSIDE.includes(part) ? 'open = mix(0.4, 1.0, open);' : ''}
        ${paint ? '' : 'open *= mix(0.3, 1.0, smoothstep(0.12, 0.42, vCar.y));'} // sills and splitter sit in the car's own shade
        float facing = saturate(dot(normal, normalize(vViewPosition)));
        float mirror = saturate(pow(facing + open, exp2(-16.0 * roughnessFactor - 1.0)) - 1.0 + open);
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.directDiffuse *= open;
        reflectedLight.indirectSpecular *= mirror;
        #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= mix(0.32, 1.35, carMask.r) * mix(open * open, 1.0, open);
        vec3 lit = reflectedLight.indirectDiffuse;
        reflectedLight.indirectDiffuse *= 0.74 / (1.0 + 0.62 * max(lit.r, max(lit.g, lit.b))); // keeps bright paint below the point where it bleaches
        reflectedLight.indirectSpecular *= 0.3;
        #endif`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        carMask = ${masked ? 'texture2D(uMask, vMapUv).rg' : 'vec2(0.0)'};
        carFlow = vCar.z + wave(vCar) - uFlow; // positive once the paint has reached this point
        ${paint ? `
        vec3 an = abs(vCarN);
        vec2 q = an.y > max(an.x, an.z) ? vCar.xz : an.x > an.z ? vCar.zy : vCar.xy;
        vec3 weave = vec3(0.052, 0.052, 0.058) * twill(q);
        float wet = smoothstep(0.0, 0.012, carFlow);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(uUnder, weave, uBare), uPaint, wet), carMask.r);` : ''}
        ${wheel ? 'diffuseColor.rgb = uWheel * (0.7 + diffuseColor.r * 4.0);' : ''}
        ${part === 'Cockpit' ? 'pane = 1.0 - smoothstep(0.85, 0.95, diffuseColor.a); diffuseColor.a *= mix(1.0, mix(0.85, 0.25, uCabin), pane);' : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, carMask.g);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        ${paint ? `vec2 mr = mix(vec2(0.35, 0.38), uPaintMR, max(1.0 - uBare, smoothstep(0.0, 0.012, carFlow)));
        metalnessFactor = mix(metalnessFactor, mr.x, carMask.r); roughnessFactor = mix(roughnessFactor, mr.y, carMask.r);` : ''}
        ${wheel ? 'metalnessFactor = uWheelMR.x; roughnessFactor = uWheelMR.y;' : ''}
        ${part === 'DiskBrake' ? 'metalnessFactor = mix(metalnessFactor, uAccentMR.x, carMask.g); roughnessFactor = mix(roughnessFactor, uAccentMR.y, carMask.g);' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${part === 'Emissive' ? 'totalEmissiveRadiance *= vCar.z > 0.0 ? uHead : uTail;' : ''}
        float edge = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.2);
        float drawn = smoothstep(0.0, 0.35, uTrace - vCar.z);
        float tip = exp(-pow((uTrace - vCar.z) * 5.0, 2.0));
        totalEmissiveRadiance += vec3(0.80, 0.90, 1.0) * uRim * (pow(edge, 2.7) * drawn * 6.0 + tip * (0.05 + edge * 5.0));
        ${paint || part === 'OutCarbonFiber' || part === 'Grills' ? 'totalEmissiveRadiance += vec3(1.0, 0.012, 0.008) * (diffuseColor.r * 0.9 + 0.05) * min(uTail, 2.4) * barLight(vCar, normalize(vCarN)) * (1.0 - uGhost);' : ''}
        ${paint ? 'totalEmissiveRadiance += (uPaint * 1.4 + 0.12) * exp(-pow(carFlow * 26.0, 2.0)) * carMask.r * step(-2.6, uFlow) * step(uFlow, 2.7);' : ''}
        ${solid ? '' : 'totalEmissiveRadiance += vec3(0.62, 0.72, 0.85) * edge * uGhost * 0.6;'}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        // reflections stay on clear glass even though the pane itself is see-through
        float shine = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        gl_FragColor.a = mix(gl_FragColor.a, clamp(gl_FragColor.a + shine * mix(0.8, 0.25, uCabin), 0.0, 1.0), pane);
        ${solid ? '' : `gl_FragColor.a *= mix(1.0, 0.035 + edge * 0.4, uGhost);`}`)
  }
  m.customProgramCacheKey = () => `mcq-${part}`
}

export function Model() {
  const { scene } = useGLTF(URL, false, true)
  const { car, glassy } = useMemo(() => {
    scene.updateMatrixWorld(true)
    const src: THREE.Mesh[] = []
    scene.traverse((o) => { if (o instanceof THREE.Mesh) src.push(o) })
    const box = new THREE.Box3().setFromObject(scene)
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3())
    const tyreMesh = src.find((o) => (o.material as THREE.Material).name === 'Tyre')!
    const floor = new THREE.Box3().setFromObject(tyreMesh).min.y
    // real size, centred, tyres on the floor; positions are baked so the shaders can work in metres
    const place = new THREE.Matrix4().makeScale(...(Array(3).fill(LENGTH / size.z) as [number, number, number]))
      .multiply(new THREE.Matrix4().makeTranslation(-mid.x, -floor, -mid.z))
    const car = new THREE.Group()
    const glassy: THREE.Material[] = []
    for (const o of src) {
      const g = o.geometry.clone()
      const mat = place.clone().multiply(o.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(mat)
      const v = new THREE.Vector3()
      for (const [key, fn] of [['position', () => v.applyMatrix4(mat)], ['normal', () => v.applyMatrix3(nm).normalize()]] as const) {
        const a = g.getAttribute(key), out = new Float32Array(a.count * 3)
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); fn(); v.toArray(out, i * 3) }
        g.setAttribute(key, new THREE.BufferAttribute(out, 3))
      }
      g.computeBoundingSphere()
      const src = o.material as THREE.MeshStandardMaterial
      const coated = src.name === 'Body' || src.name === 'OutCarbonFiber'
      const m = coated ? lacquer(src) : src.clone()
      if (m.map) m.map.anisotropy = 8
      if (m.name === 'DiskBrake') m.envMapIntensity = 1.4
      if (m.name === 'Emissive') m.emissiveIntensity = 3
      const mesh = new THREE.Mesh(g, m)
      if (!['Rims', 'Tyre', 'DiskBrake', 'Emissive'].includes(m.name)) {
        m.transparent = true
        m.depthWrite = true
        glassy.push(m)
        mesh.renderOrder = m.name === 'Cockpit' ? 3 : m.name === 'Body' || m.name === 'OutCarbonFiber' ? 2 : 1
      }
      direct(m)
      mesh.frustumCulled = false
      car.add(mesh)
      if (o === tyreMesh) {
        const p = g.getAttribute('position'), f = new THREE.Box3(), r = new THREE.Box3()
        for (let i = 0; i < p.count; i++) (v.fromBufferAttribute(p, i).z > 0 ? f : r).expandByPoint(v)
        const a = f.getCenter(new THREE.Vector3()), b = r.getCenter(new THREE.Vector3())
        look.uAxles.value.set(a.z, a.y, b.z, b.y)
      }
    }
    car.add(...lightBar())
    return { car, glassy }
  }, [scene])

  car.userData.glass = glassy
  return <primitive object={car} name="car" />
}
