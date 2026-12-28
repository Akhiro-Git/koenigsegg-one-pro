import * as THREE from 'three'
import { ACCENTS, PAINTS, WHEELS, type Spec } from './options'
import { AXLE, WHEEL } from './surface'

/** 2×2 twill, drawn once. One tile covers 24 mm. */
function weave() {
  const S = 128, c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const q = S / 4
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const warp = (i + j) % 4 < 2
      const l = warp ? g.createLinearGradient(i * q, 0, (i + 1) * q, 0) : g.createLinearGradient(0, j * q, 0, (j + 1) * q)
      const [a, b] = warp ? ['#3c3c42', '#77777f'] : ['#1a1a1d', '#34343a']
      l.addColorStop(0, a); l.addColorStop(0.5, b); l.addColorStop(1, a)
      g.fillStyle = l
      g.fillRect(i * q, j * q, q, q)
    }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / 0.024, 1 / 0.024)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return t
}

type Cut = { arches?: boolean; mask?: 1 | -1 }
/** Cuts wheel arches and panel openings per pixel, so their edges stay sharp. */
function withCuts<M extends THREE.Material>(m: M, { arches, mask }: Cut) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj;${mask ? '\nattribute float aCut;\nvarying float vCut;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj = position;${mask ? '\nvCut = aCut;' : ''}`)
    const f = (w: typeof WHEEL.front, z: number) =>
      `if (abs(vObj.x) > 0.58 && distance(vObj.zy, vec2(${z.toFixed(4)}, ${w.r.toFixed(4)})) < ${w.arch.toFixed(4)}) discard;`
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj;${mask ? '\nvarying float vCut;' : ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${mask ? `if (vCut * ${mask}.0 < 0.0) discard;` : ''}
        ${arches ? f(WHEEL.front, AXLE.front) + f(WHEEL.rear, AXLE.rear) : ''}`)
  }
  m.customProgramCacheKey = () => `cut-${!!arches}-${mask ?? 0}`
  return m
}

export function createMaterials() {
  const tex = weave()
  const paint = () => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.025, side: THREE.DoubleSide })
  const m = {
    body: withCuts(paint(), { arches: true, mask: 1 }),
    roof: withCuts(paint(), { mask: -1 }),
    panel: paint(),
    glass: withCuts(new THREE.MeshPhysicalMaterial({ color: '#050507', roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.01, ior: 1.6 }), { mask: 1 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#040405', roughness: 0.08, clearcoat: 1, side: THREE.DoubleSide }),
    carbon: new THREE.MeshPhysicalMaterial({ map: tex, color: '#8a8a92', roughness: 0.42, metalness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide }),
    inner: withCuts(new THREE.MeshStandardMaterial({ color: '#08080a', roughness: 0.75, side: THREE.DoubleSide }), { arches: true }),
    dark: new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide }),
    seam: new THREE.MeshBasicMaterial({ color: '#020203' }),
    rubber: new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.82 }),
    wheel: new THREE.MeshPhysicalMaterial({ clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 2.4 }),
    accent: new THREE.MeshPhysicalMaterial({ clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 1.8 }),
    disc: new THREE.MeshStandardMaterial({ color: '#4c4c52', roughness: 0.38, metalness: 0.9, envMapIntensity: 1.8 }),
    ledRed: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff0822').multiplyScalar(3.4), toneMapped: false }),
    ledWhite: new THREE.MeshBasicMaterial({ color: new THREE.Color('#dfe8ff').multiplyScalar(3.2), toneMapped: false }),
  }
  const apply = (spec: Spec) => {
    const p = PAINTS[spec.paint]
    for (const k of [m.body, m.roof, m.panel]) {
      const woven = false as boolean
      if (!!k.map !== woven) { k.map = woven ? tex : null; k.needsUpdate = true }
      k.color.set(woven ? '#77777f' : p.color)
      k.metalness = p.metalness
      k.roughness = p.roughness
    }
    for (const [mat, v] of [[m.accent, ACCENTS[spec.accent]], [m.wheel, WHEELS[spec.wheel]]] as const) {
      mat.color.set(v.color)
      mat.metalness = v.metalness
      mat.roughness = v.roughness
    }
  }
  return { ...m, apply }
}
export type Materials = ReturnType<typeof createMaterials>
