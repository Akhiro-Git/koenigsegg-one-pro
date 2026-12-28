import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice } from '../drive/noise'
import type { Part } from './kit'

/** One branch of a fir, seen from above: a twig with needles to both sides. */
function branch() {
  const S = 256, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d')!, r = dice(12)
  g.fillStyle = '#26351f'; g.globalAlpha = 0.004; g.fillRect(0, 0, S, S); g.globalAlpha = 1
  g.lineCap = 'round'
  const needles = (x0: number, y0: number, x1: number, y1: number, long: number) => {
    const l = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / l, dy = (y1 - y0) / l
    for (let d = 0; d < l; d += 0.9) for (const s of [-1, 1]) {
      const k = long * (0.75 + r() * 0.5) * (1 - 0.45 * (d / l)), a = 0.75 + r() * 0.3, nx = dx * Math.cos(a) - dy * Math.sin(a) * s, ny = dy * Math.cos(a) + dx * Math.sin(a) * s, tone = 0.7 + r() * 0.6
      g.strokeStyle = `rgb(${Math.round(50 * tone)} ${Math.round(70 * tone)} ${Math.round(34 * tone)})`; g.lineWidth = 1.8
      g.beginPath(); g.moveTo(x0 + dx * d, y0 + dy * d); g.lineTo(x0 + dx * d + nx * k, y0 + dy * d + ny * k); g.stroke()
    }
    g.strokeStyle = '#4a3a28'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke()
  }
  // the twig runs from the bottom of the picture to the top
  for (let i = 0; i < 13; i++) { const y = S - 6 - i * 18, w = (S / 2 - 8) * Math.min(1, 0.5 + i * 0.2) * (1 - i / 14.5); for (const s of [-1, 1]) needles(S / 2, y, S / 2 + s * w, y - w * 0.62, 11) }
  needles(S / 2, S, S / 2, 6, 13)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

/** A fir of about nine metres, made of a trunk and whorls of hanging branches. */
export function buildFir(): Part[] {
  const r = dice(31), arms: THREE.BufferGeometry[] = [], HIGH = 9, n = new THREE.Vector3()
  for (let k = 0; k < 22; k++) {
    const t = k / 21, y = 1 + (HIGH - 1.5) * t ** 0.92, long = 2.35 * (1 - t) ** 0.8 + 0.32, many = k < 15 ? 9 : 6
    for (let i = 0; i < many; i++) {
      const g = new THREE.PlaneGeometry(1, 1, 2, 3), p = g.getAttribute('position'), nor = g.getAttribute('normal'), L = long * (0.82 + r() * 0.34), turn = (i / many) * Math.PI * 2 + k * 1.1 + r() * 0.5, c = Math.cos(turn), s = Math.sin(turn), rise = 0.25 - 0.62 * (1 - t)
      for (let v = 0; v < p.count; v++) { const across = p.getX(v), out = p.getY(v) + 0.5, d = out * L, w = across * L * 0.62, h = y + d * rise * (0.35 + 0.65 * out) - Math.abs(across) * L * 0.34 + 0.12 * L * out * out; p.setXYZ(v, c * d - s * w, h, s * d + c * w); n.set(c * (0.6 + out) - s * across, 0.75, s * (0.6 + out) + c * across).normalize().toArray(nor.array, v * 3) }
      arms.push(g)
    }
  }
  for (const a of [0, 1.57]) arms.push(new THREE.PlaneGeometry(0.75, 1.5).rotateY(a).translate(0, HIGH - 0.35, 0))
  const leaves = mergeGeometries(arms)!, trunk = new THREE.CylinderGeometry(0.03, 0.17, HIGH - 0.6, 7).translate(0, (HIGH - 0.6) / 2, 0)
  return [
    { geometry: leaves, material: new THREE.MeshStandardMaterial({ name: 'fir_leaves', map: branch(), roughness: 0.85 }) },
    { geometry: trunk, material: new THREE.MeshStandardMaterial({ name: 'fir_trunk', map: bark(), color: '#ffffff', roughness: 0.95 }) },
  ]
}
/** Rough bark in a small picture. */
function bark() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 128 }), g = c.getContext('2d')!, r = dice(3)
  g.fillStyle = '#4b3a2b'; g.fillRect(0, 0, 64, 128)
  for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? '#2f241a' : '#6a5542'; g.fillRect(r() * 64, r() * 128, 1 + r() * 2, 5 + r() * 14) }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 4)
  return t
}
