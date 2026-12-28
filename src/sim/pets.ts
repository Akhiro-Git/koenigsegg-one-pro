import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { CarState } from './chassis'
import { patch } from './kit'
import { landHeight, openGround, SEA, shore } from './land'
import { groundAt, inTown, wallAt } from './plan'

type V = [number, number, number]
/** A rounded piece of the body from a to b, and the bone it hangs on. `dark` and `pale` say how it is coloured. */
type Piece = { a: V; b: V; ra: number; rb: number; bone: number; blend?: number }
type Kind = { pieces: Piece[]; joints: V[]; step: number; box: [V, V]; eye: V; eyeSize: number; nose: V; noseSize: number; tone: (x: number, y: number, z: number, bone: number) => number; wag: number }
// bones: 0 trunk, 1-2 left foreleg, 3-4 right foreleg, 5-6 left hind leg, 7-8 right hind leg, 9 neck and head, 10-11 tail
const legs = (x: number, zf: number, zh: number, top: number, knee: number, r: number, hx: number): Piece[] => [1, -1].flatMap((s, i): Piece[] => [
  { a: [s * x, top, zf], b: [s * x, knee + 0.02, zf - 0.02], ra: r * 1.75, rb: r * 1.05, bone: 1 + i * 2 },
  { a: [s * x, knee, zf - 0.02], b: [s * x, r * 1.3, zf], ra: r, rb: r * 0.82, bone: 2 + i * 2 },
  { a: [s * x, r * 0.95, zf], b: [s * x, r * 0.85, zf + r * 1.7], ra: r * 0.98, rb: r * 0.8, bone: 2 + i * 2 },
  { a: [s * hx, top * 1.02, zh + 0.03 * top], b: [s * hx, knee * 1.08, zh + 0.1 * top], ra: r * 2.5, rb: r * 1.35, bone: 5 + i * 2 },
  { a: [s * hx, knee * 1.05, zh + 0.1 * top], b: [s * hx, knee * 0.52, zh - 0.17 * top], ra: r * 1.2, rb: r * 0.88, bone: 6 + i * 2 },
  { a: [s * hx, knee * 0.52, zh - 0.17 * top], b: [s * hx, r * 1.3, zh - 0.12 * top], ra: r * 0.85, rb: r * 0.8, bone: 6 + i * 2 },
  { a: [s * hx, r * 0.95, zh - 0.12 * top], b: [s * hx, r * 0.85, zh - 0.12 * top + r * 1.9], ra: r * 0.98, rb: r * 0.8, bone: 6 + i * 2 },
])
const DOG: Kind = {
  pieces: [
    { a: [0, 0.445, 0.2], b: [0, 0.47, -0.22], ra: 0.135, rb: 0.1, bone: 0 }, { a: [0, 0.4, 0.2], b: [0, 0.45, -0.02], ra: 0.125, rb: 0.095, bone: 0 }, { a: [0, 0.49, 0.24], b: [0, 0.5, -0.3], ra: 0.085, rb: 0.08, bone: 0 },
    ...legs(0.082, 0.24, -0.27, 0.42, 0.24, 0.03, 0.078),
    { a: [0, 0.5, 0.27], b: [0, 0.655, 0.4], ra: 0.1, rb: 0.072, bone: 9 }, { a: [0, 0.7, 0.425], b: [0, 0.695, 0.47], ra: 0.086, rb: 0.07, bone: 9 }, { a: [0, 0.676, 0.5], b: [0, 0.662, 0.605], ra: 0.047, rb: 0.034, bone: 9 }, { a: [0, 0.645, 0.49], b: [0, 0.638, 0.575], ra: 0.034, rb: 0.024, bone: 9 },
    ...[1, -1].flatMap((s): Piece[] => [{ a: [s * 0.055, 0.762, 0.41], b: [s * 0.083, 0.738, 0.412], ra: 0.026, rb: 0.024, bone: 9, blend: 0.012 }, { a: [s * 0.083, 0.738, 0.412], b: [s * 0.093, 0.675, 0.432], ra: 0.025, rb: 0.013, bone: 9, blend: 0.012 }]),
    { a: [0, 0.525, -0.36], b: [0, 0.5, -0.5], ra: 0.036, rb: 0.03, bone: 10 }, { a: [0, 0.5, -0.5], b: [0, 0.515, -0.66], ra: 0.031, rb: 0.012, bone: 11 },
  ],
  joints: [[0, 0.47, -0.27], [0.082, 0.45, 0.22], [0.082, 0.25, 0.22], [-0.082, 0.45, 0.22], [-0.082, 0.25, 0.22], [0.078, 0.46, -0.27], [0.078, 0.25, -0.225], [-0.078, 0.46, -0.27], [-0.078, 0.25, -0.225], [0, 0.52, 0.25], [0, 0.52, -0.34], [0, 0.5, -0.5]],
  step: 0.02, box: [[-0.2, -0.01, -0.72], [0.2, 0.83, 0.68]], eye: [0.041, 0.722, 0.497], eyeSize: 0.0145, nose: [0, 0.683, 0.636], noseSize: 0.0175,
  // 0 is the main colour, 1 the second one: chest, belly, paws and the lower face
  tone: (_, y, z, bone) => Math.max(bone === 0 || bone === 9 ? Math.max(0, Math.min(1, (0.4 - y + Math.max(0, z - 0.1) * 0.62) / 0.05)) : 0, bone >= 1 && bone <= 8 ? Math.max(0, Math.min(1, (0.13 - y) / 0.04)) : 0, bone === 9 && y < 0.665 && z > 0.44 ? 1 : 0, bone === 11 ? Math.max(0, Math.min(1, (-0.6 - z) / 0.03)) : 0), wag: 1,
}
const CAT: Kind = {
  pieces: [
    { a: [0, 0.225, 0.1], b: [0, 0.235, -0.13], ra: 0.062, rb: 0.06, bone: 0 }, { a: [0, 0.205, 0.06], b: [0, 0.205, -0.08], ra: 0.052, rb: 0.054, bone: 0 }, { a: [0, 0.25, 0.1], b: [0, 0.255, -0.15], ra: 0.042, rb: 0.044, bone: 0 },
    ...legs(0.036, 0.115, -0.14, 0.205, 0.115, 0.0145, 0.038),
    { a: [0, 0.25, 0.13], b: [0, 0.3, 0.185], ra: 0.046, rb: 0.038, bone: 9 }, { a: [0, 0.322, 0.2], b: [0, 0.32, 0.218], ra: 0.05, rb: 0.044, bone: 9 }, { a: [0, 0.306, 0.236], b: [0, 0.305, 0.256], ra: 0.026, rb: 0.018, bone: 9 },
    ...[1, -1].map((s): Piece => ({ a: [s * 0.027, 0.358, 0.2], b: [s * 0.034, 0.392, 0.197], ra: 0.018, rb: 0.005, bone: 9, blend: 0.008 })),
    { a: [0, 0.255, -0.18], b: [0, 0.245, -0.29], ra: 0.0165, rb: 0.0145, bone: 10 }, { a: [0, 0.245, -0.29], b: [0, 0.27, -0.42], ra: 0.0145, rb: 0.011, bone: 11 },
  ],
  joints: [[0, 0.24, -0.14], [0.036, 0.22, 0.108], [0.036, 0.12, 0.1], [-0.036, 0.22, 0.108], [-0.036, 0.12, 0.1], [0.038, 0.225, -0.14], [0.038, 0.122, -0.118], [-0.038, 0.225, -0.14], [-0.038, 0.122, -0.118], [0, 0.262, 0.125], [0, 0.255, -0.18], [0, 0.245, -0.29]],
  step: 0.0098, box: [[-0.085, -0.006, -0.45], [0.085, 0.42, 0.29]], eye: [0.0215, 0.331, 0.2445], eyeSize: 0.0098, nose: [0, 0.312, 0.2735], noseSize: 0.0052,
  tone: (_, y, z, bone) => Math.max(bone === 0 || bone === 9 ? Math.max(0, Math.min(1, (0.19 - y + Math.max(0, z - 0.06) * 0.62) / 0.02)) : 0, bone >= 1 && bone <= 8 ? Math.max(0, Math.min(1, (0.05 - y) / 0.015)) : 0, bone === 9 && y < 0.309 && z > 0.215 ? 1 : 0), wag: 0.25,
}

/** Turns the rounded pieces into one smooth skin, whose points know which bones move them. */
function skin(k: Kind) {
  const { pieces, step, box: [lo, hi] } = k, nx = Math.ceil((hi[0] - lo[0]) / step), ny = Math.ceil((hi[1] - lo[1]) / step), nz = Math.ceil((hi[2] - lo[2]) / step), f = new Float32Array((nx + 1) * (ny + 1) * (nz + 1)), at = (i: number, j: number, l: number) => (l * (ny + 1) + j) * (nx + 1) + i
  const one = (p: Piece, x: number, y: number, z: number) => { const ax = p.b[0] - p.a[0], ay = p.b[1] - p.a[1], az = p.b[2] - p.a[2], t = Math.max(0, Math.min(1, ((x - p.a[0]) * ax + (y - p.a[1]) * ay + (z - p.a[2]) * az) / (ax * ax + ay * ay + az * az))); return Math.hypot(x - p.a[0] - ax * t, y - p.a[1] - ay * t, z - p.a[2] - az * t) - p.ra - (p.rb - p.ra) * t }
  const S = step * 2.6
  const field = (x: number, y: number, z: number) => { let d = 9; for (const p of pieces) { const e = one(p, x, y, z), s = p.blend ?? S, h = Math.max(0, s - Math.abs(d - e)) / s; d = Math.min(d, e) - h * h * h * s / 6 } return d }
  for (let l = 0; l <= nz; l++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) f[at(i, j, l)] = field(lo[0] + i * step, lo[1] + j * step, lo[2] + l * step)
  // one point in every cell that the surface goes through, joined to its neighbours
  const pos: number[] = [], id = new Map<number, number>(), index: number[] = []
  for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let n = 0, x = 0, y = 0, z = 0
    const c = (a: number, b: number, d: number) => f[at(i + a, j + b, l + d)]
    for (const [a, b] of EDGES) { const u = c(a[0], a[1], a[2]), v = c(b[0], b[1], b[2]); if (u < 0 === v < 0) continue; const t = u / (u - v); x += a[0] + (b[0] - a[0]) * t; y += a[1] + (b[1] - a[1]) * t; z += a[2] + (b[2] - a[2]) * t; n++ }
    if (n) { id.set(at(i, j, l), pos.length / 3); pos.push(lo[0] + (i + x / n) * step, lo[1] + (j + y / n) * step, lo[2] + (l + z / n) * step) }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { const q = [a, b, c, d].map((v) => id.get(v)); if (q.includes(undefined)) return; const [p, r, s, t] = q as number[]; if (flip) index.push(p, s, r, p, t, s); else index.push(p, r, s, p, s, t) }
  for (let l = 1; l < nz; l++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const v = f[at(i, j, l)] < 0
    if (v !== f[at(i + 1, j, l)] < 0) quad(at(i, j - 1, l - 1), at(i, j, l - 1), at(i, j, l), at(i, j - 1, l), !v)
    if (v !== f[at(i, j + 1, l)] < 0) quad(at(i - 1, j, l - 1), at(i - 1, j, l), at(i, j, l), at(i, j, l - 1), !v)
    if (v !== f[at(i, j, l + 1)] < 0) quad(at(i - 1, j - 1, l), at(i, j - 1, l), at(i, j, l), at(i - 1, j, l), !v)
  }
  const n = pos.length / 3, nor = new Float32Array(n * 3), bones = new Float32Array(n * 3), tone = new Float32Array(n * 2), e = step * 0.6
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], g = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)], l = Math.hypot(...g) || 1
    nor.set(g.map((v) => v / l), i * 3)
    const near = new Map<number, number>()
    for (const p of pieces) { const w = Math.exp(-Math.max(0, one(p, x, y, z)) / (step * 1.4)); near.set(p.bone, Math.max(near.get(p.bone) ?? 0, w)) }
    const [p, q] = [...near].sort((a, b) => b[1] - a[1]), share = p[1] / (p[1] + (q?.[1] ?? 0))
    bones.set([p[0], q?.[0] ?? p[0], share], i * 3)
    tone[i * 2] = k.tone(x, y, z, p[0]) * share + (q ? k.tone(x, y, z, q[0]) * (1 - share) : 0)
  }
  const skinned = new THREE.BufferGeometry(), add = (g: THREE.BufferGeometry, b: Float32Array, t: Float32Array) => { g.setAttribute('aBone', new THREE.BufferAttribute(b, 3)); g.setAttribute('aTone', new THREE.BufferAttribute(t, 2)); g.deleteAttribute('uv'); return g }
  skinned.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); skinned.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); skinned.setIndex(index); add(skinned, bones, tone)
  // eyes and nose, half sunk into the skin
  const out = ([x, y, z]: V, r: number): V => { z -= 0.05; while (field(x, y, z) < -r * 0.62) z += 0.001; return [x, y, z] }, eye = out(k.eye, k.eyeSize)
  const bead = ([x, y, z]: V, r: number) => { const g = new THREE.SphereGeometry(r, 10, 8).translate(x, y, z), c = g.getAttribute('position').count; return add(g, new Float32Array(c * 3).map((_, i) => [9, 9, 1][i % 3]), new Float32Array(c * 2).map((_, i) => i % 2)) }
  return mergeGeometries([skinned, bead(eye, k.eyeSize), bead([-eye[0], eye[1], eye[2]], k.eyeSize), bead(out(k.nose, k.noseSize), k.noseSize)])!
}
const EDGES: [V, V][] = [[[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]], [[0, 0, 1], [1, 0, 1]], [[0, 1, 1], [1, 1, 1]], [[0, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[0, 0, 1], [0, 1, 1]], [[1, 0, 1], [1, 1, 1]], [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]], [[0, 1, 0], [0, 1, 1]], [[1, 1, 0], [1, 1, 1]]]

const MOVES = (wag: number) => /* glsl */ `
  attribute vec3 aBone; attribute vec2 aTone; attribute vec4 aMove; uniform vec3 uJoint[12]; uniform float uTime;
  vec3 pitch(vec3 v, vec3 p, float a) { float c = cos(a), s = sin(a); v -= p; return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c) + p; }
  vec3 yawed(vec3 v, vec3 p, float a) { float c = cos(a), s = sin(a); v -= p; return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s) + p; }
  // aMove: how far along its walk, how much it walks, how much it sits, and where it looks
  vec3 posed(vec3 v, int b, float w) {
    float go = aMove.y, sit = aMove.z, t = aMove.x * 6.28318;
    if (b >= 1 && b <= 8) {
      bool hind = b > 4; int k = (b - 1) / 2, top = k * 2 + 1; float ph = t + (k == 0 ? 1.571 : k == 1 ? 4.712 : k == 2 ? 0.0 : 3.1416);
      float swing = -0.40 * sin(ph) * go, bend = max(0.0, cos(ph)) * 0.75 * go;
      float upA = hind ? mix(swing, -1.02, sit) : mix(swing, 0.62, sit), lowA = hind ? mix(-bend * 0.8, 1.35, sit) : mix(bend, 0.0, sit);
      if (b == top + 1) v = pitch(v, w * uJoint[top + 1], lowA);
      v = pitch(v, w * uJoint[top], upA);
    } else if (b == 9) {
      v = yawed(v, w * uJoint[9], aMove.w * 0.9);
      v = pitch(v, w * uJoint[9], 0.05 * sin(t * 2.0) * go + 0.5 * sit + 0.03 * sin(uTime * 1.3 + aMove.w * 9.0));
    } else if (b >= 10) {
      float beat = sin(uTime * ${(wag > 0.5 ? 9 : 2.2).toFixed(1)} + instanceMatrix[0].x * 9.0) * ${(wag > 0.5 ? 0.35 : 0.3).toFixed(2)} * (1.0 - 0.6 * go);
      if (b == 11) { v = yawed(v, w * uJoint[11], beat * 1.2); v = pitch(v, w * uJoint[11], ${wag > 0.5 ? '0.5' : '0.75 - 0.2 * sin(uTime * 0.9)'} * (1.0 - sit)); }
      v = yawed(v, w * uJoint[10], beat); v = pitch(v, w * uJoint[10], mix(${wag > 0.5 ? '0.35' : '0.25'}, -0.1, sit));
    }
    v = pitch(v, w * uJoint[0], -0.62 * sit);
    if (w > 0.5) v.y += -sit * (sin(0.62) * (uJoint[1].z - uJoint[0].z)) * 0.93 + abs(sin(t * 2.0)) * 0.012 * go;
    return v;
  }`
/** Coats: the main colour, the second colour, and how strong the stripes are. */
const DOGS: [string, string, number][] = [['#b98247', '#e9d3ad', 0], ['#2b2522', '#c08a50', 0], ['#e6d7b8', '#f3ead8', 0], ['#5a3a25', '#d8bd98', 0], ['#77736d', '#ece8e0', 0.15], ['#1f1d1c', '#eeeae2', 0]], CATS: [string, string, number][] = [['#c27a3a', '#f0dcc0', 0.75], ['#77695a', '#d9cdbb', 0.9], ['#1d1b1b', '#262323', 0], ['#8b8c90', '#d5d6d8', 0.35], ['#262424', '#f1eee8', 0], ['#e9e3d6', '#f6f2ea', 0.1]]

export type Pet = { cat: boolean; coat: number; size: number; live: boolean; x: number; y: number; z: number; yaw: number; phase: number; go: number; sit: number; look: number; v: number; tx: number; tz: number; wait: number; rest: 'stand' | 'sit'; glance: number; flee: number }

/** Whether a cat or dog may walk here: pavements, lawns, the lake shore and open grass, but no road and no steep slope. */
function fits(x: number, z: number) {
  if (inTown(x, z)) { if (wallAt(x, z, 0.35)) return false; return groundAt(x, z) > 0.1 && groundAt(x + 0.5, z) > 0.1 && groundAt(x - 0.5, z) > 0.1 && groundAt(x, z + 0.5) > 0.1 && groundAt(x, z - 0.5) > 0.1 }
  if (shore(x, z) < 1.2 || openGround(x, z).tar || openGround(x + 1.4, z).tar || openGround(x - 1.4, z).tar || openGround(x, z + 1.4).tar || openGround(x, z - 1.4).tar) return false
  const y = landHeight(x, z)
  return y > SEA + 3 && Math.hypot(landHeight(x + 1, z) - landHeight(x - 1, z), landHeight(x, z + 1) - landHeight(x, z - 1)) < 0.75 && !wallAt(x, z, 0.4)
}

/** Cats and dogs that stroll, stop, look about and sit down around the player. */
export function buildPets(count: number) {
  const group = new THREE.Group(), time = { value: 0 }, kinds = [DOG, CAT].map((k, cat) => {
    const g = skin(k), m = new THREE.MeshStandardMaterial({ roughness: 0.9 }), room = Math.ceil(count * 0.7), move = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
    g.setAttribute('aMove', move); g.setAttribute('aCoat', a); g.setAttribute('aSecond', b)
    const shape = (s: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, { uJoint: { value: k.joints.map((j) => new THREE.Vector3(...j)) }, uTime: time })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVES(k.wag)}`).replace('#include <begin_vertex>', 'vec3 transformed = mix(posed(position, int(aBone.y + 0.5), 1.0), posed(position, int(aBone.x + 0.5), 1.0), aBone.z);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(posed(normal, int(aBone.y + 0.5), 0.0), posed(normal, int(aBone.x + 0.5), 0.0), aBone.z));')
    }
    patch(m, cat ? 'cat' : 'dog', (s) => {
      shape(s)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCoat; attribute vec3 aSecond; varying vec4 vCoat; varying vec3 vSecond, vRest; varying vec2 vTone;').replace('vec3 transformed =', 'vCoat = aCoat; vSecond = aSecond; vRest = position; vTone = aTone;\nvec3 transformed =')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vCoat; varying vec3 vSecond, vRest; varying vec2 vTone;
        float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float hair(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
        .replace('#include <map_fragment>', `float fur = hair(vRest * vec3(330.0, 210.0, 90.0)) * 0.6 + hair(vRest * vec3(90.0, 70.0, 30.0) + 7.0) * 0.4, wave = hair(vRest * 14.0) - 0.5;
          float stripe = smoothstep(0.1, 0.6, sin(vRest.z * ${cat ? '95.0' : '30.0'} + wave * 5.0)) * vCoat.a * smoothstep(${cat ? '0.16, 0.22' : '0.35, 0.45'}, vRest.y);
          diffuseColor.rgb = mix(vCoat.rgb * (1.0 - 0.62 * stripe), vSecond, smoothstep(0.35, 0.65, vTone.x + wave * 0.35)) * mix(0.62, 1.2, fur);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.010, 0.009), vTone.y);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.12, vTone.y);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (vec3(fur, hair(vRest * vec3(300.0, 230.0, 80.0) + 3.0), fur) - 0.5) * 0.5 * (1.0 - vTone.y) * exp(-length(vViewPosition) * 0.12));')
    })
    const dark = new THREE.MeshDepthMaterial(), o = new THREE.InstancedMesh(g, m, room)
    patch(dark, cat ? 'cat-d' : 'dog-d', shape)
    o.customDepthMaterial = dark; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.count = 0
    group.add(o)
    return { o, move, a, b }
  })
  const pets = Array.from({ length: count }, (_, i): Pet => ({ cat: i % 5 > 2, coat: Math.floor(Math.random() * 6), size: 0.88 + Math.random() * 0.26, live: false, x: 0, y: 0, z: 0, yaw: 0, phase: Math.random(), go: 0, sit: 0, look: 0, v: 0, tx: 0, tz: 0, wait: 0, rest: 'stand', glance: 0, flee: 0 }))
  const clear = (p: Pet, x: number, z: number) => { for (let k = 1; k <= 4; k++) if (!fits(p.x + ((x - p.x) * k) / 4, p.z + ((z - p.z) * k) / 4)) return false; return true }
  /** A place to go to next: usually straight on, sometimes somewhere else. */
  const plan = (p: Pet, far: number, way = p.yaw, wide = 1.1) => { for (let n = 0; n < 9; n++) { const a = way + (Math.random() - 0.5) * wide * (1 + n * 0.45), d = far * (1 - n * 0.07), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (clear(p, x, z)) { p.tx = x; p.tz = z; return true } } return false }
  const place = (p: Pet, mx: number, mz: number, first: boolean) => {
    for (let n = 0; n < 6; n++) {
      const a = Math.random() * 6.283, d = (first ? 9 : 45) + Math.random() * (first ? 80 : 50), x = mx + Math.sin(a) * d, z = mz + Math.cos(a) * d
      if (!fits(x, z)) continue
      Object.assign(p, { live: true, x, z, y: groundAt(x, z), yaw: Math.random() * 6.283, go: 0, v: 0, sit: 0, wait: Math.random() * 4, rest: 'stand', flee: 0 })
      return
    }
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), pos = new THREE.Vector3(), size = new THREE.Vector3(), colour = new THREE.Color()
  let started = false, rare = 0 // the next one comes along only after a while
  return {
    group, pets,
    reset() { for (const p of pets) p.live = false; started = false },
    update(me: CarState, dt: number, t: number) {
      time.value = t
      const mx = me.p[0], mz = me.p[2], fast = Math.hypot(me.v[0], me.v[2])
      pets.forEach((p, i) => {
        if (!p.live) { if (!started ? i === 0 : t > rare) { rare = t + 15 + Math.random() * 20; place(p, mx, mz, !started) } if (!p.live) return }
        const dx = p.x - mx, dz = p.z - mz, d = Math.hypot(dx, dz)
        if (d > 115) { p.live = false; return }
        // a car that comes close is something to run from, to the side
        if (d < 5 + fast * 0.75 && fast > 1.5 && p.flee <= 0) {
          const ahead = (dx * me.v[0] + dz * me.v[2]) / fast, off = (dx * me.v[2] - dz * me.v[0]) / fast
          if (ahead > -2 && Math.abs(off) < 4.5) { const s = off >= 0 ? 1 : -1, way = Math.atan2(me.v[2] * s, -me.v[0] * s); if (plan(p, 7, way, 0.8) || plan(p, 4, way, 2.4)) { p.flee = 1.8; p.wait = 0 } }
        }
        p.flee -= dt
        const gx = p.tx - p.x, gz = p.tz - p.z, left = Math.hypot(gx, gz), run = p.flee > 0
        if (p.wait > 0) {
          p.wait -= dt
          if (p.wait <= 0 && !plan(p, 3 + Math.random() * 8, p.yaw, 2.5)) p.wait = 1
        } else if (left < 0.25) { p.wait = run ? 0.4 : 1.5 + Math.random() * 8; p.rest = p.wait > 4 && Math.random() < 0.6 ? 'sit' : 'stand'; if (!run && Math.random() < 0.45) { p.wait = 0; if (!plan(p, 4 + Math.random() * 8)) p.wait = 2 } }
        const idle = p.wait > 0, turn = Math.atan2(gx, gz) - p.yaw, bend = Math.atan2(Math.sin(turn), Math.cos(turn)), want = idle ? 0 : (p.cat ? 0.75 : 1.05) * (run ? 4 : 1) * p.size * Math.max(0.25, Math.cos(bend)), soft = (k: number) => 1 - Math.exp(-k * dt)
        p.v += (want - p.v) * soft(run ? 9 : 4)
        if (!idle && p.sit < 0.3) p.yaw += Math.max(-1, Math.min(1, bend * 2)) * (run ? 6 : 2.6) * dt
        p.sit += ((idle && p.rest === 'sit' ? 1 : 0) - p.sit) * soft(3)
        const nx = p.x + Math.sin(p.yaw) * p.v * dt * (1 - p.sit), nz = p.z + Math.cos(p.yaw) * p.v * dt * (1 - p.sit)
        if (idle || run || fits(nx, nz)) { p.x = nx; p.z = nz } else { p.wait = 0.8; p.rest = 'stand'; p.tx = p.x; p.tz = p.z }
        p.y += (groundAt(p.x, p.z) - p.y) * soft(18)
        const stride = (p.cat ? 0.42 : 0.78) * p.size * (1 + Math.min(1, p.v / 3) * 0.6)
        p.phase = (p.phase + (p.v * dt) / stride) % 1000
        p.go += (Math.min(1.35, p.v / (p.cat ? 0.6 : 0.9)) - p.go) * soft(8)
        p.glance -= dt
        if (p.glance < -1.2) p.glance = 1 + Math.random() * 4
        // now and then it looks around, and it keeps an eye on a car that stands near
        const eye = Math.atan2(-dx, -dz) - p.yaw, to = d < 12 && idle ? Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(eye), Math.cos(eye)))) : p.glance > 0 ? 0 : Math.sin(i * 7.3 + Math.floor(t / 5)) * 0.8
        p.look += (to - p.look) * soft(4)
        // never under the car
        const s = Math.sin(me.yaw), c = Math.cos(me.yaw), side_ = dx * c - dz * s, front = dx * s + dz * c
        if (Math.abs(side_) < 1.35 && Math.abs(front) < 2.7) { const push = (Math.sign(side_ || 1) * 1.35 - side_); p.x += c * push; p.z -= s * push }
      })
      started = true
    },
    draw(cam: THREE.Vector3) {
      const n = [0, 0]
      for (const p of pets) {
        if (!p.live || (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 90 * 90) continue
        const kind = kinds[p.cat ? 1 : 0], i = n[p.cat ? 1 : 0]
        if (i >= kind.o.instanceMatrix.count) continue
        n[p.cat ? 1 : 0]++
        const f = 0.2 * p.size, rise = Math.atan2(groundAt(p.x + Math.sin(p.yaw) * f, p.z + Math.cos(p.yaw) * f) - groundAt(p.x - Math.sin(p.yaw) * f, p.z - Math.cos(p.yaw) * f), 2 * f)
        kind.o.setMatrixAt(i, m4.compose(pos.set(p.x, p.y, p.z), q.setFromEuler(e.set(-rise, p.yaw, 0)), size.setScalar(p.size * (p.cat ? 1.08 : 1))))
        kind.move.setXYZW(i, p.phase % 1, p.go, p.sit, p.look)
        const [a, b, stripes] = (p.cat ? CATS : DOGS)[p.coat]
        colour.set(a); kind.a.setXYZW(i, colour.r, colour.g, colour.b, stripes); colour.set(b); kind.b.setXYZ(i, colour.r, colour.g, colour.b)
      }
      kinds.forEach(({ o, move, a, b }, i) => { o.count = n[i]; o.visible = n[i] > 0; o.instanceMatrix.needsUpdate = move.needsUpdate = a.needsUpdate = b.needsUpdate = true })
    },
  }
}
