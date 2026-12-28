import * as THREE from 'three'

export type Level = 'low' | 'medium' | 'high'
/** What every level of the graphics switch turns on. `sharp` lists the sharpness it may fall back to when frames get slow. */
export type Gfx = { label: string; sharp: number[]; smooth: number; ao: boolean; shadow: number; soft: boolean; mirror: number; blur: boolean; shafts: boolean; dust: number; houses: number; /** how far away trees are still drawn in full, as a share */ near: number; /** how much grass stands around the car */ grass: number }
export const LEVELS: Record<Level, Gfx> = {
  low: { label: 'Low', sharp: [1, 0.8, 0.65], smooth: 0, ao: false, shadow: 2048, soft: false, mirror: 0, blur: false, shafts: false, dust: 0, houses: 30, near: 0.5, grass: 0 },
  medium: { label: 'Medium', sharp: [1.25, 1, 0.85, 0.7], smooth: 2, ao: true, shadow: 2048, soft: false, mirror: 0.35, blur: true, shafts: false, dust: 260, houses: 42, near: 0.75, grass: 0.45 },
  high: { label: 'High', sharp: [1.5, 1.25, 1, 0.85, 0.7], smooth: 4, ao: true, shadow: 4096, soft: true, mirror: 0.5, blur: true, shafts: true, dust: 520, houses: 52, near: 1, grass: 1 },
}
export const LEVEL_AFTER: Record<Level, Level> = { low: 'medium', medium: 'high', high: 'low' }
const PLACE = 'onepro-sim-graphics', touch = matchMedia('(pointer: coarse)').matches
export function savedLevel(): Level {
  const asked = import.meta.env.DEV ? new URLSearchParams(location.search).get('graphics') : null
  try { const v = asked ?? localStorage.getItem(PLACE); if (v && Object.hasOwn(LEVELS, v)) return v as Level } catch { /* storage can be turned off */ }
  return touch ? 'low' : 'high'
}
export const keepLevel = (l: Level) => { try { localStorage.setItem(PLACE, l) } catch { /* it only lasts for this visit */ } }

/** How far the light reaches: metres across the picture of the shadows, and metres deep. */
export const SHADE = { across: 92, deep: 339 }
/** Shadows that are sharp where they touch what throws them, and softer further away. Used with BasicShadowMap, which hands out the plain distances. */
// for tests: sim.html?fresh makes the graphics card work out every shader anew, as on a first visit
const odd = import.meta.env.DEV && new URLSearchParams(location.search).has('fresh') ? Math.random() * 1e-6 : 0
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, from = chunk.lastIndexOf('float getShadow( sampler2D shadowMap'), to = chunk.indexOf('#endif', chunk.indexOf('return mix( 1.0, shadow, shadowIntensity )', from))
if (from > 0 && to > from) THREE.ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, from)}
  vec2 spiral(int i, float n, float phi) { float a = float(i) * 2.39996323 + phi; return vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / n); }
  float getShadow(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord) {
    vec3 p = shadowCoord.xyz / shadowCoord.w, dx = dFdx(p), dy = dFdy(p);
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    // the surface itself leans, so its own distance is worked out for every sample
    float det = dx.x * dy.y - dx.y * dy.x; vec2 lean = vec2(0.0);
    if (abs(det) > 1e-14) { lean = vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det; float most = ${((2.2 * SHADE.across) / SHADE.deep).toFixed(4)}, l = length(lean); if (l > most) lean *= most / l; }
    p.z += shadowBias - length(lean) * 1.5 / shadowMapSize.x; // steep faces need more room
    float phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.28318531, sum = 0.0, n = 0.0;
    float wide = 0.55 / ${SHADE.across.toFixed(1)}, dot_ = 1.0 / shadowMapSize.x;
    for (int i = 0; i < 9; i++) { vec2 o = spiral(i, 9.0, phi) * wide; float d = textureLod(shadowMap, p.xy + o, 0.0).r; if (d < p.z + dot(lean, o) - 0.00012) { sum += d; n += 1.0; } }
    if (n < 0.5) return 1.0;
    float gap = max(0.0, p.z - sum / n) * ${SHADE.deep.toFixed(1)}, r = clamp(gap * 0.014 / ${SHADE.across.toFixed(1)}, dot_ * 1.2, wide), lit_ = 0.0;
    for (int i = 0; i < 16; i++) { vec2 o = spiral(i, 16.0, phi) * r; lit_ += step(p.z + dot(lean, o) - 0.00005, textureLod(shadowMap, p.xy + o, 0.0).r); }
    return mix(1.0, lit_ / 16.0, shadowIntensity${odd ? ` + ${odd.toFixed(12)}` : ''});
  }
  ${chunk.slice(to)}`
