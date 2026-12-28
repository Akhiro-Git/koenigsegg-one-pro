import * as THREE from 'three'
import { look } from '../story/look'

/** How far back the bodywork reaches, in millimetres, measured on the car: one row per height, one column every 4 cm from the middle. */
const HEIGHTS = [0.715, 0.72, 0.725, 0.73, 0.735, 0.74, 0.745]
const TAIL = [
  [2050, 2050, 2050, 2049, 2049, 2048, 2047, 2045, 2042, 2039, 2038, 2038, 2037, 2034, 2030, 2026],
  [2045, 2045, 2045, 2044, 2044, 2043, 2042, 2040, 2037, 2034, 2034, 2035, 2035, 2032, 2028, 2024],
  [2040, 2040, 2040, 2039, 2039, 2038, 2037, 2035, 2032, 2030, 2030, 2032, 2032, 2030, 2025, 2021],
  [2034, 2034, 2034, 2034, 2033, 2033, 2031, 2029, 2027, 2025, 2026, 2029, 2030, 2028, 2023, 2019],
  [2028, 2028, 2028, 2028, 2028, 2027, 2026, 2024, 2021, 2019, 2021, 2027, 2028, 2025, 2021, 2017],
  [2021, 2021, 2021, 2021, 2021, 2021, 2019, 2017, 2015, 2013, 2017, 2024, 2026, 2023, 2019, 2015],
  [2007, 2007, 2005, 2003, 2003, 2002, 1999, 1993, 1985, 1980, 2010, 2021, 2024, 2021, 2017, 2012],
]
const END = 0.6
const { clamp, lerp, smoothstep } = THREE.MathUtils
function tail(x: number, y: number) {
  const c = clamp(Math.abs(x) / 0.04, 0, 14.999), r = clamp((y - HEIGHTS[0]) / 0.005, 0, 5.999), i = Math.floor(c), j = Math.floor(r)
  return lerp(lerp(TAIL[j][i], TAIL[j][i + 1], c - i), lerp(TAIL[j + 1][i], TAIL[j + 1][i + 1], c - i), r - j) / 1000
}

/** A strip laid along the tail. `rise` gives how far it stands off the paint across its height, from -1 at the bottom to 1 at the top. */
function strip(half: number, end: number, rise: (v: number) => number) {
  const COLS = 160, ROWS = 12, pos: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= COLS; i++) {
    const x = lerp(-end, end, i / COLS), out = smoothstep(Math.abs(x), 0.47, END)
    const middle = 0.7325 - out * out * 0.0075, h = half * lerp(1, 0.16, out) // the ends dip and narrow into the lamps
    for (let k = 0; k <= ROWS; k++) {
      const v = (k / ROWS) * 2 - 1, y = middle + v * h
      pos.push(x, y, -(tail(x, y) + rise(v) * lerp(1, 0.35, out)))
      uv.push(x, v)
      if (i < COLS && k < ROWS) { const a = i * (ROWS + 1) + k, b = a + ROWS + 1; index.push(a, a + 1, b, a + 1, b + 1, b) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The light bar: a red lens in a slim gloss-black frame, seated under the lip of the tail and running into both lamps. */
export function lightBar() {
  // the studio's lights are bright enough to turn anything glossy white, so both parts only take a hint of them
  const quiet = (m: THREE.MeshStandardMaterial, shine: number, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void) => {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= ${shine.toFixed(3)};`)
      extra?.(s)
    }
    m.customProgramCacheKey = () => `mcq-bar-${shine}`
    return m
  }
  const frame = quiet(new THREE.MeshStandardMaterial({ color: '#030304', roughness: 0.4 }), 0.22)
  const lens = quiet(new THREE.MeshStandardMaterial({ color: '#2a0103', roughness: 0.18 }), 0.13, (s) => {
    s.uniforms.uTail = look.uTail
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBar = uv;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBar;\nuniform float uTail;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float core = exp(-vBar.y * vBar.y * 2.6); // brightest along its middle
        float cell = abs(fract(vBar.x / 0.0125) - 0.5) * 2.0, near = 1.0 - smoothstep(0.2, 0.8, fwidth(vBar.x / 0.0125));
        float cells = 1.0 - 0.34 * near * smoothstep(0.72, 1.0, cell); // the lamps behind the lens, seen close up
        totalEmissiveRadiance += vec3(1.0, 0.016 + 0.05 * core, 0.012 + 0.03 * core) * (0.06 + min(uTail, 1.6) * 0.8 + clamp(uTail - 1.6, 0.0, 12.0) * 0.14) * mix(0.42, 1.0, core) * cells;`)
  })
  const parts = [
    new THREE.Mesh(strip(0.0105, END, (v) => 0.0003 + 0.0032 * (1 - v ** 6)), frame),
    new THREE.Mesh(strip(0.0056, END - 0.006, (v) => 0.0024 + 0.0038 * Math.sqrt(Math.max(0, 1 - v * v))), lens),
  ]
  for (const o of parts) {
    o.frustumCulled = false
    o.renderOrder = 3
    o.name = 'light-bar'
  }
  return parts
}

/** The light the bar throws back onto the car around it. For use in the body's shaders, which know the place and direction of the surface. */
export const BAR_LIGHT = /* glsl */ `
  float barLight(vec3 p, vec3 n) {
    if (p.z > -1.2) return 0.0;
    vec3 to = vec3(clamp(p.x, -0.57, 0.57), 0.7325, -2.05) - p;
    float r = length(to);
    return max(dot(n, to / r) + 0.28, 0.0) / (1.0 + r * 13.0 + r * r * 260.0);
  }`
