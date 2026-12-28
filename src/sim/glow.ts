import * as THREE from 'three'
import { mood, patch } from './kit'
import { TUNNEL as T } from './plan'

const X0 = -460, Z0 = -460, LONG = 940, N = 1024, CELL = LONG / N, FAR = 26, HIGH = 4.35
const lamps = [{ value: null as THREE.Texture | null }, { value: null as THREE.Texture | null }]
/** The headlights of the player's car: where they are, where they point, and how bright they are. */
export const beam = { at: { value: new THREE.Vector3(0, -99, 0) }, to: { value: new THREE.Vector3(0, 0, 1) }, side: { value: new THREE.Vector3(1, 0, 0) }, power: { value: 0 } }

/** Writes down for every metre of the district where the nearest street lamps stand, four at most. The materials read it, so hundreds of lamps cost no more than four. */
export function mapLamps(list: { x: number; z: number }[]) {
  const best = new Float32Array(N * N * 4).fill(1e9), out = [new Uint8Array(N * N * 4), new Uint8Array(N * N * 4)], code = (d: number) => Math.max(1, Math.min(255, Math.round((d / 64 + 0.5) * 255)))
  for (const l of list) {
    const i0 = Math.max(0, Math.floor((l.x - FAR - X0) / CELL)), i1 = Math.min(N - 1, Math.ceil((l.x + FAR - X0) / CELL)), j0 = Math.max(0, Math.floor((l.z - FAR - Z0) / CELL)), j1 = Math.min(N - 1, Math.ceil((l.z + FAR - Z0) / CELL))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = l.x - (X0 + (i + 0.5) * CELL), dz = l.z - (Z0 + (j + 0.5) * CELL), d = dx * dx + dz * dz, k = (j * N + i) * 4
      let at = 4
      while (at > 0 && d < best[k + at - 1]) at--
      if (at > 3 || d > FAR * FAR) continue
      for (let q = 3; q >= at; q--) {
        const to = out[q >> 1], b = k + (q & 1) * 2
        if (q === at) { best[k + q] = d; to[b] = code(dx); to[b + 1] = code(dz) } else { const from = out[(q - 1) >> 1], a = k + ((q - 1) & 1) * 2; best[k + q] = best[k + q - 1]; to[b] = from[a]; to[b + 1] = from[a + 1] }
      }
    }
  }
  out.forEach((o, i) => {
    const t = new THREE.DataTexture(o, N, N, THREE.RGBAFormat)
    t.magFilter = t.minFilter = THREE.NearestFilter
    t.needsUpdate = true
    lamps[i].value = t
  })
}

/** Lets a material catch the light of the street lamps and of the headlights, and the snow that settles on it. `own` is the player's car. */
export function lit(m: THREE.Material, own = false) {
  if (m.userData.lit || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return
  m.userData.lit = true
  patch(m, own ? 'lit-own' : 'lit', (s) => {
    Object.assign(s.uniforms, { tLamps: lamps[0], tLamps2: lamps[1], aNight: mood.uNight, aSnow: mood.uSnow, uBeamAt: beam.at, uBeamTo: beam.to, uBeamSide: beam.side, uBeam: beam.power })
    s.fragmentShader = s.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
      uniform highp sampler2D tLamps, tLamps2; uniform float aNight, aSnow, uBeam; uniform vec3 uBeamAt, uBeamTo, uBeamSide;
      float softly(vec2 p) { return 0.5 + 0.25 * sin(p.x * 1.7 + 1.3 * sin(p.y * 1.1)) * sin(p.y * 1.9 + p.x * 0.6) + 0.25 * sin(p.x * 5.3 + 2.0 * sin(p.y * 3.7)) * sin(p.y * 4.9 + p.x * 1.3); }`)
      .replace('#include <lights_physical_fragment>', `
        vec3 atW = cameraPosition - vViewPosition * mat3(viewMatrix);
        ${own ? '' : `#ifndef NO_SNOW
        if (aSnow > 0.0) { float top = (normal * mat3(viewMatrix)).y, lies = aSnow * smoothstep(0.42, 0.72, top + (softly(atW.xz * 1.3) - 0.5) * 0.3) * step(-0.6, atW.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90), lies); roughnessFactor = mix(roughnessFactor, 0.85, lies); metalnessFactor *= 1.0 - lies; }
        #endif`}
        #include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_maps>', `
        if (aNight > 0.01) {
          vec2 cellAt = (atW.xz - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / ${CELL.toFixed(6)};
          if (atW.y > -0.9 && cellAt.x > 0.0 && cellAt.y > 0.0 && cellAt.x < ${N}.0 && cellAt.y < ${N}.0) {
            vec4 near2 = texelFetch(tLamps, ivec2(cellAt), 0), near4 = texelFetch(tLamps2, ivec2(cellAt), 0); vec2 mid = (floor(cellAt) + 0.5) * ${CELL.toFixed(6)} + vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)});
            for (int k = 0; k < 4; k++) {
              vec2 o = k == 0 ? near2.xy : k == 1 ? near2.zw : k == 2 ? near4.xy : near4.zw;
              if (o.x < 0.001) break;
              vec2 lampAt = mid + (o - 0.5) * 64.0;
              vec3 ray = (viewMatrix * vec4(lampAt.x, ${HIGH.toFixed(2)}, lampAt.y, 1.0)).xyz + vViewPosition; float d2 = dot(ray, ray);
              IncidentLight lampLight; lampLight.direction = ray / sqrt(d2); lampLight.visible = true;
              float fade = max(0.0, 1.0 - d2 / 640.0);
              lampLight.color = vec3(1.0, 0.60, 0.27) / (1.0 + 2.6 * aSnow) * aNight * 80.0 * fade * fade / (d2 + 5.0);
              RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            }
          }
          // the tubes in the underpass
          if (atW.y < 0.2 && abs(atW.z - ${T.z.toFixed(1)}) < ${(T.half + 0.4).toFixed(1)} && atW.x > ${(T.down - 14).toFixed(1)} && atW.x < ${(T.up + 14).toFixed(1)}) reflectedLight.directDiffuse += material.diffuseColor * vec3(1.0, 0.78, 0.5) * 0.42 * aNight * smoothstep(${(T.down - 14).toFixed(1)}, ${(T.down + 3).toFixed(1)}, atW.x) * smoothstep(${(T.up + 14).toFixed(1)}, ${(T.up - 3).toFixed(1)}, atW.x);
          ${own ? '' : `if (uBeam > 0.0) {
            vec3 go = atW - uBeamAt; float far = length(go); go /= far;
            float ahead = dot(go, uBeamTo), wide = dot(go, uBeamSide), high = go.y - uBeamTo.y;
            if (ahead > 0.0 && far < 130.0) {
              float shape = smoothstep(0.62, 0.05, abs(wide)) * (smoothstep(0.004, -0.035, high) + 0.02 * smoothstep(0.35, 0.0, high)) * smoothstep(0.3, 0.95, ahead);
              float faces = clamp(dot(normal * mat3(viewMatrix), -go) * 0.7 + 0.3, 0.0, 1.0);
              reflectedLight.directDiffuse += material.diffuseColor / (1.0 + 10.0 * material.diffuseColor.g) * vec3(1.0, 0.94, 0.84) * shape * faces * uBeam * 36.0 / (1.0 + far * far / 420.0) * smoothstep(130.0, 60.0, far);
            }
          }`}
        }
        #include <lights_fragment_maps>`)
  })
}

/** A soft glow around every lamp, wider in mist and rain. */
export function buildHalos(list: { x: number; z: number }[]) {
  const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...mood, uHaze: { value: 0 } },
    vertexShader: 'varying vec2 vU; varying float vFar; uniform float uHaze; void main() { vU = uv * 2.0 - 1.0; vec4 c = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0); vFar = -c.z; c.xyz *= 1.0 - 0.5 / max(1.0, length(c.xyz)); c.xy += position.xy * (0.7 + 2.6 * uHaze); gl_Position = projectionMatrix * c; }',
    fragmentShader: 'varying vec2 vU; varying float vFar; uniform float uNight, uHaze; void main() { float r = length(vU), a = max(0.0, 1.0 - r); a = a * a * a; gl_FragColor = vec4(vec3(1.0, 0.62, 0.3) * a * uNight * (0.35 + 0.5 * uHaze) * exp(-vFar * mix(0.004, 0.016, uHaze)), 1.0); }',
  }), list.length), m = new THREE.Matrix4()
  list.forEach((l, i) => o.setMatrixAt(i, m.makeTranslation(l.x, HIGH + 0.05, l.z)))
  o.frustumCulled = false; o.renderOrder = 6
  return o
}
