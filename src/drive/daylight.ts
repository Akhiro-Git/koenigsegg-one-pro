import * as THREE from 'three'
import { SUN } from './track'
import { airUniforms } from './weather'
import { windUniform } from './wind'

/** Day turns to night as uNight goes from 0 to 1. Everything outdoors shares these. */
export const daylight = { uNight: { value: 0 }, uTime: { value: 0 }, uSun: { value: SUN } }
export const DUSK = new THREE.Color('#0a1019')

const NOISE = /* glsl */ `
  uniform vec4 uAir; // autumn, snow, rain and cloud
  float speck(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float lumps(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.0), f.x), f.y); }`

/** What the season does to a surface. open is how much of the sky is above it, so the tunnel stays dry. */
const SEASON = {
  land: `
    float white = uAir.y * open * smoothstep(0.42, 0.72, vUp + (uneven - 0.5) * 0.45);
    diffuseColor.rgb *= 1.0 - 0.3 * uAir.z;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93) * (0.88 + 0.16 * uneven), white);`,
  shore: `
    wet = sandy * max(soaked, uAir.z * 0.5) * 0.8;
    float white = uAir.y * open * (1.0 - sandy * soaked) * smoothstep(0.42, 0.72, vUp + (uneven - 0.5) * 0.45);
    diffuseColor.rgb *= 1.0 - 0.3 * uAir.z * (1.0 - sandy);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93) * (0.88 + 0.16 * uneven), white);`,
  hill: '',
  road: `
    // traffic keeps two tracks in each lane clear
    float lane = abs(abs(vMapUv.x - 0.5) - 0.24), track = 1.0 - smoothstep(0.02, 0.075, abs(lane - 0.075) + (uneven - 0.5) * 0.05);
    float white = uAir.y * open * mix(0.45 + 0.5 * uneven, 0.10 + 0.16 * uneven, track);
    white = mix(white, uAir.y * open * 0.95, smoothstep(0.40, 0.49, abs(vMapUv.x - 0.5) + (uneven - 0.5) * 0.1));
    wet = uAir.z * open * (0.55 + 0.45 * smoothstep(0.25, 0.8, uneven));
    // fallen leaves, more of them towards the edges
    vec2 cell = floor(vAt.xz * 3.2), spot = fract(vAt.xz * 3.2) - 0.5;
    float kind = speck(cell), leaf = step(1.0 - uAir.x * open * (0.02 + 0.30 * smoothstep(0.25, 0.5, abs(vMapUv.x - 0.5))), kind) * step(length((spot - (vec2(speck(cell + 5.0), speck(cell + 9.0)) - 0.5) * 0.4) * vec2(1.0, 1.7)), 0.27);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.62, 0.30, 0.05), vec3(0.42, 0.10, 0.03), speck(cell + 3.0)), leaf * smoothstep(70.0, 25.0, length(vViewPosition)));
    diffuseColor.rgb *= 1.0 - 0.42 * wet;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.75, 0.82), white);`,
  stone: `
    float white = uAir.y * open * smoothstep(0.35, 0.7, vUp + (uneven - 0.5) * 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.25 * uAir.z * open), vec3(0.80, 0.85, 0.93), white);`,
  plain: '',
}
SEASON.hill = SEASON.land

/** Adds the light worked out in advance to a material, and the season. aLight holds, in order: sun, open sky, street lamps and tunnel lamps, each from 0 to 1. */
export function lit<T extends THREE.MeshStandardMaterial>(m: T, kind: keyof typeof SEASON, top?: THREE.Texture) {
  // hills take the rock from three sides, so that it is never stretched
  const rock = (scale: string) => kind === 'hill'
    ? `(texture2D(map, vAt.zy / 11.0${scale}) * vSides.x + texture2D(map, vAt.xz / 11.0${scale}) * vSides.y + texture2D(map, vAt.xy / 11.0${scale}) * vSides.z)`
    : `texture2D(map, vMapUv${scale})`
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, daylight, airUniforms, { uTop: { value: top ?? null } })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aLight;\nvarying vec4 vLight;\nvarying vec3 vAt;\nvarying float vUp;\nvarying vec3 vSides;\n${top ? 'attribute float aTop;\nvarying float vTop;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLight = aLight;\nvAt = position;\nvUp = abs(normal.y);\nvSides = pow(abs(normal), vec3(3.0));\nvSides /= vSides.x + vSides.y + vSides.z;\n${top ? 'vTop = aTop;' : ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nuniform sampler2D uTop;\nvarying vec4 vLight;\nvarying vec3 vAt;\nvarying float vUp;\nvarying vec3 vSides;\n${NOISE}\n${top ? 'varying float vTop;' : ''}`)
      .replace('#include <map_fragment>', `${top ? `
        vec3 rock = ${rock('')}.rgb * (0.75 + 1.1 * ${rock(' * 0.17')}.g);
        vec3 soil = texture2D(uTop, vAt.xz / 7.0).rgb;
        float patchy = texture2D(uTop, vAt.xz / 90.0).g * 1.7 + texture2D(uTop, vAt.xz / 23.0).g - 0.55;
        vec3 grass = mix(vec3(0.44, 0.64, 0.20), mix(vec3(1.0, 0.72, 0.24), vec3(0.98, 0.50, 0.18), lumps(vAt.xz / 31.0)), uAir.x);
        soil = mix(soil * vec3(1.05, 0.95, 0.8), mix(soil, vec3(dot(soil, vec3(0.42, 0.42, 0.16))), 0.75) * grass * 1.25, smoothstep(-0.62, 0.05, patchy) * 0.92);
        rock = mix(vec3(dot(rock, vec3(0.35, 0.5, 0.15))), rock, 0.72);
        diffuseColor.rgb *= mix(rock * 1.45, soil, smoothstep(0.3, 0.7, vTop + (rock.r - 0.35) * 0.5));
        float sandy = clamp(vTop - 1.0, 0.0, 1.0), soaked = smoothstep(0.95, 0.35, vAt.y);
        if (sandy > 0.0) {
          float ribs = sin(vAt.x * 5.0 + 5.0 * lumps(vAt.xz * 0.35)) * smoothstep(60.0, 12.0, length(vViewPosition));
          vec3 sand = vec3(0.80, 0.66, 0.44) * (0.86 + 0.10 * lumps(vAt.xz * 0.5) + 0.07 * lumps(vAt.xz * 9.0) + 0.025 * ribs * (1.0 - soaked));
          sand *= mix(1.0, 0.50, max(soaked, uAir.z * 0.6));
          diffuseColor.rgb = mix(diffuseColor.rgb, sand, sandy);
        }` : '#include <map_fragment>'}
        float open = smoothstep(0.55, 0.95, vLight.y), uneven = lumps(vAt.xz * 1.3) * 0.5 + lumps(vAt.xz * 0.21 + 7.0) * 0.5, wet = 0.0;
        ${SEASON[kind]}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${kind === 'shore' ? 'normal = normalize(mix(normal, nonPerturbedNormal, sandy));' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, wet);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.44) * vLight.z * uNight * 1.35 + diffuseColor.rgb * vec3(1.0, 0.8, 0.58) * vLight.w * 1.7;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float sunny = mix(vLight.x, smoothstep(0.5, 1.0, vLight.y), max(uNight, uAir.w * 0.8)); // clouds leave no hard shade
        reflectedLight.directDiffuse *= sunny;
        reflectedLight.directSpecular *= sunny;
        reflectedLight.indirectDiffuse *= vLight.y;
        reflectedLight.indirectSpecular *= vLight.y;`)
  }
  m.customProgramCacheKey = () => `lit-${kind}`
  return m
}

/** Trees and bushes. aLeaf says what the seasons do: 0 is wood, 0.5 stays green, 0.75 fades a little and 1 turns gold and red. */
export function leafy<T extends THREE.MeshStandardMaterial>(m: T) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, airUniforms, windUniform)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uWind;\nattribute float aLeaf;\nvarying float vLeaf, vTurn, vUp;\nvarying vec3 vTwig;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTwig = position * 6.5;\nvLeaf = aLeaf;\nvUp = normal.y;\nvTurn = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);\nvec3 lean = vec3(uWind.x, 0.0, uWind.y) * position.y * position.y * 0.0011 * (0.7 + 0.45 * sin(uWind.z * 1.9 + vTurn * 40.0) + (aLeaf > 0.2 ? 0.12 * sin(uWind.z * 7.0 + position.x * 3.0 + position.z * 2.0) : 0.0));\ntransformed += lean * mat3(instanceMatrix) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uAir;\nvarying float vLeaf, vTurn, vUp;\nvarying vec3 vTwig;\nfloat twig(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float near = smoothstep(75.0, 30.0, length(vViewPosition)), sprig = twig(floor(vTwig)) * 0.6 + twig(floor(vTwig * 2.3)) * 0.4;
        if (vLeaf > 0.45) {
          // ragged at the edges, where the light comes through the leaves
          if (abs(dot(normalize(vNormal), normalize(vViewPosition))) < 0.62 * sprig * near) discard;
          diffuseColor.rgb *= mix(1.0, 0.62 + 0.75 * sprig, near);
        }
        float bright = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * 4.2;
        vec3 turned = mix(mix(vec3(0.75, 0.42, 0.05), vec3(0.70, 0.20, 0.03), smoothstep(0.2, 0.6, vTurn)), vec3(0.42, 0.05, 0.03), smoothstep(0.65, 0.95, vTurn));
        diffuseColor.rgb = mix(diffuseColor.rgb, turned * bright, uAir.x * smoothstep(0.55, 0.95, vLeaf) * 0.95);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.42, 0.46) * (0.55 + 0.6 * sprig), uAir.y * smoothstep(0.55, 0.95, vLeaf) * 0.85); // bare, frosted twigs
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.92), uAir.y * step(0.25, vLeaf) * (vLeaf < 0.45 ? 0.55 : 1.0) * smoothstep(-0.15, 0.55, vUp + (vTurn - 0.5) * 0.2) * 0.96);
        diffuseColor.rgb *= 1.0 - 0.3 * uAir.z;`)
  }
  m.customProgramCacheKey = () => 'leafy'
  return m
}

const SKY = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uSun, uHaze;
  uniform float uNight, uGlare, uTime;
  uniform vec4 uAir;
  float flat_(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float puff(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(flat_(i), flat_(i + vec2(1, 0)), f.x), mix(flat_(i + vec2(0, 1)), flat_(i + 1.0), f.x), f.y); }
  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main() {
    vec3 d = normalize(vDir);
    float up = pow(smoothstep(0.0, 0.8, d.y), 0.65), sun = max(dot(d, uSun), 0.0);
    vec3 day = mix(uHaze, mix(vec3(0.12, 0.30, 0.62), vec3(0.33, 0.37, 0.43), uGlare), up);
    day += vec3(1.0, 0.86, 0.66) * (pow(sun, 900.0) * mix(9.0, 30.0, uGlare) + pow(sun, 9.0) * 0.22) * (1.0 - uAir.w * 0.97);
    // clouds drift across, and close up as the weather gets worse
    vec2 p = d.xz / (abs(d.y) + 0.14) * 1.5 + uTime * 0.012;
    float cloud = puff(p) * 0.5 + puff(p * 2.1 + 3.0) * 0.27 + puff(p * 4.3 + 9.0) * 0.15 + puff(p * 8.9) * 0.08;
    float cover = uAir.w * smoothstep(1.0 - uAir.w * 1.1, 1.25 - uAir.w * 0.9, cloud) * smoothstep(0.0, 0.12, d.y);
    day = mix(day, mix(uHaze * 0.72, uHaze * 1.16, cloud), cover);
    day = mix(day, mix(vec3(0.14, 0.12, 0.095), vec3(0.62, 0.66, 0.72), uAir.y), smoothstep(0.0, -0.03, d.y) * uGlare); // only the reflections see the ground here
    vec3 night = mix(vec3(0.010, 0.017, 0.030), vec3(0.0016, 0.003, 0.009), up);
    vec3 cell = floor(d * 190.0);
    float star = step(0.9965, hash(cell)) * smoothstep(0.55, 0.0, length(fract(d * 190.0) - 0.5)) * smoothstep(0.02, 0.25, d.y);
    night += vec3(0.8, 0.88, 1.0) * star * (1.0 - uAir.w) * (0.25 + 0.9 * hash(cell + 7.0));
    night += vec3(0.85, 0.92, 1.0) * (smoothstep(0.99972, 0.99980, sun) * 1.6 + pow(sun, 220.0) * 0.035) * (1.0 - uAir.w);
    night += vec3(0.006, 0.008, 0.012) * cover * (0.5 + cloud);
    gl_FragColor = vec4(mix(day, night, uNight), 1.0);
  }`
/** glare 0 is the sky you see, 1 the one the car reflects, which has its own fixed weather. */
export const skyMaterial = (glare: number) => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: SKY,
  uniforms: { uSun: daylight.uSun, uNight: glare ? { value: 0 } : daylight.uNight, uTime: glare ? { value: 0 } : daylight.uTime, uGlare: { value: glare }, ...(glare ? { uAir: { value: new THREE.Vector4() }, uHaze: { value: new THREE.Color() } } : { uAir: airUniforms.uAir, uHaze: airUniforms.uHaze }) },
  vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
})

const WAVES = /* glsl */ `
  varying vec3 vAt;
  uniform vec3 uSun, uHaze;
  uniform vec4 uAir;
  uniform float uNight, uTime, uReach, uIce;
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  vec3 bumps(vec2 p) { // height and its two slopes
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
    float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + 1.0), k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * vec2(b - a + k * u.y, c - a + k * u.x));
  }`
/** fine makes the waves smaller, for the lake, and uIce freezes it over. */
export const seaMaterial = (fine = 1) => new THREE.ShaderMaterial({
  uniforms: { ...daylight, ...airUniforms, uIce: { value: 0 }, uFine: { value: fine } },
  vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `${WAVES}
    uniform float uFine;
    void main() {
      vec3 view = cameraPosition - vAt;
      float far = length(view);
      view /= far;
      vec2 slope = vec2(0.0), p = vAt.xz;
      float size = 0.055 * uFine, tall = (1.0 + 0.6 * uAir.z) * (1.0 - uIce * 0.94), t = uTime;
      for (int i = 0; i < 7; i++) { // small ripples are left out in the distance, where they would only shimmer
        slope += bumps(p * size + vec2(t * 0.35, t * 0.21) * (0.6 + float(i) * 0.4)).yz * tall * 0.16 * smoothstep(900.0, 60.0, far * size * 3.0);
        size *= 2.1; tall *= 0.72;
        p = mat2(0.8, -0.6, 0.6, 0.8) * p;
      }
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
      float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
      vec3 r = reflect(-view, n);
      float sun = max(dot(r, uSun), 0.0);
      vec3 day = mix(vec3(0.008, 0.075, 0.115), mix(uHaze * 0.85, vec3(0.13, 0.30, 0.58), smoothstep(0.0, 0.5, r.y)), fresnel * 0.85) + vec3(0.0, 0.03, 0.035) * max(slope.x + 0.2, 0.0);
      day = mix(day, mix(vec3(0.03, 0.06, 0.075), uHaze * 0.8, fresnel), uAir.w * 0.8);
      day += (1.0 - uAir.w) * vec3(1.0, 0.86, 0.62) * (pow(sun, 260.0) * 3.0 + pow(sun, 24.0) * 0.10);
      vec3 night = mix(vec3(0.0012, 0.003, 0.006), vec3(0.008, 0.014, 0.026), fresnel) + vec3(0.7, 0.8, 1.0) * (pow(sun, 300.0) * 0.5 + pow(sun, 30.0) * 0.012);
      if (uIce > 0.0) { // pale ice, with cracks and drifts of snow
        float a = bumps(vAt.xz * 0.11).x, b = bumps(vAt.xz * 0.5 + 9.0).x, crack = smoothstep(0.035, 0.0, abs(bumps(vAt.xz * 0.16 + 3.0).x - 0.5)) * smoothstep(120.0, 30.0, far);
        vec3 ice = mix(vec3(0.34, 0.50, 0.58), vec3(0.80, 0.85, 0.92), smoothstep(0.42, 0.72, a * 0.65 + b * 0.35)) + crack * 0.12;
        day = mix(day, mix(ice, uHaze, fresnel * 0.5), uIce);
        night = mix(night, ice * vec3(0.020, 0.026, 0.040), uIce);
      }
      vec3 c = mix(day, night, uNight);
      gl_FragColor = vec4(mix(c, mix(uHaze, vec3(0.010, 0.017, 0.030), uNight), smoothstep(700.0, 4800.0, far / uReach)), 1.0);
    }`,
})
export const foamMaterial = () => new THREE.ShaderMaterial({
  uniforms: { ...daylight, ...airUniforms, uIce: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vAt; varying vec2 vUv; void main() { vUv = uv; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `${WAVES}
    varying vec2 vUv;
    void main() {
      float n = bumps(vAt.xz * 0.35 + uTime * 0.12).x * 0.6 + bumps(vAt.xz * 1.1 - uTime * 0.2).x * 0.4;
      float swell = fract(uTime * 0.09 + bumps(vAt.xz * 0.03).x), out_ = vUv.x;
      float line = smoothstep(0.16, 0.0, abs(out_ - (1.0 - swell) * 0.9)) * swell * 0.8 + smoothstep(0.5, 0.12, out_);
      float a = clamp(line * smoothstep(0.30, 0.62, n + 0.12 * line), 0.0, 1.0) * smoothstep(1.0, 0.8, out_);
      vec3 c = mix(vec3(0.80, 0.84, 0.84), vec3(0.020, 0.028, 0.042), uNight);
      vec3 shallow = mix(vec3(0.03, 0.22, 0.24), vec3(0.002, 0.006, 0.010), uNight);
      float depth = smoothstep(1.0, 0.0, out_) * 0.45;
      gl_FragColor = vec4(mix(shallow, c, a), max(a * 0.85, depth));
    }`,
})
