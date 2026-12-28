/**
 * What the tyres look like: each kind has a tread and side walls of its own, drawn here and laid round the rubber.
 * Red is what is painted on, green is how high the rubber stands.
 */
import * as THREE from 'three/webgpu'
import type { Tyre } from '../sim/chassis'
import { T, type N } from './kit'
const { uniform, vec2, vec3, float, texture, mix, smoothstep, dFdx, dFdy } = T

/** The writing comes three times round the tyre, so some of it can always be seen. `WIDE` keeps the letters in shape there. */
const LAPS = 3, WIDE = 1.85
type Kind = Exclude<Tyre, 'chain'>
type Pen = CanvasRenderingContext2D
/** `rubber`: how light it is. `mark`: the colour of what is printed on the side. */
const LOOKS: Record<Kind, { rubber: string; mark: string; rough: number; side: (paint: Pen, high: Pen) => void; tread: (high: Pen) => void }> = {
  road: {
    rubber: '#424243', mark: '#a9acb0', rough: 0.72,
    side(paint, high) { words(high, 'ROAD', 420, 48, 0.95, 700); words(high, '255/35 ZR 19', 1380, 36, 0.95, 600); words(paint, 'ROAD', 420, 48, 0.6, 700); words(paint, '255/35 ZR 19', 1380, 36, 0.5, 600); ribs(high, 100, 124, 11, 0.32) },
    tread(high) {
      for (const y of [92, 196, 316, 420]) line(high, y, y > 150 && y < 350 ? 30 : 24)
      for (let i = 0; i < 8; i++) { cut(high, i * 64, 0, i * 64 + 34, 78, 7); cut(high, i * 64 + 20, 112, i * 64 + 44, 180, 5); cut(high, i * 64, 214, i * 64 + 22, 298, 5); cut(high, i * 64 + 44, 334, i * 64 + 20, 404, 5); cut(high, i * 64 + 34, 436, i * 64, 512, 7) }
    },
  },
  cup: {
    rubber: '#3b3b3d', mark: '#e4e4df', rough: 0.6,
    side(paint, high) {
      for (const pen of [paint, high]) { words(pen, 'CUP', 620, 80, 1, 900); words(pen, '265/35 ZR 19', 1560, 34, pen === paint ? 0.4 : 1, 600) }
      // a chequered flag runs out on both sides of the name
      paint.fillStyle = '#fff'
      for (const way of [-1, 1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { paint.globalAlpha = 1 - i / 10; paint.fillRect(620 + way * (265 + i * 31) - 15.5, 30 + j * 17, 31, 17) }
      paint.globalAlpha = 1; paint.fillRect(0, 111, 2048, 8)
    },
    tread(high) { line(high, 250, 34); line(high, 360, 34); for (let i = 0; i < 3; i++) { cut(high, i * 170, 60, i * 170 + 90, 190, 13); cut(high, i * 170 + 60, 512, i * 170 + 100, 410, 13) } },
  },
  slick: {
    rubber: '#2c2c2f', mark: '#d10f1c', rough: 0.34,
    side(paint) {
      words(paint, 'SLICK', 560, 76, 1, 900, 'italic ')
      paint.fillStyle = '#fff'; paint.fillRect(1120, 50, 760, 28); paint.fillRect(60, 50, 60, 28)
    },
    tread(high) { high.fillStyle = '#000'; for (const y of [90, 200, 312, 422]) for (const x of [60, 316]) { high.beginPath(); high.ellipse(x + (y % 100), y, 8, 5, 0, 0, 7); high.fill() } },
  },
  winter: {
    rubber: '#54575b', mark: '#a8d0f5', rough: 0.95,
    side(paint, high) {
      words(paint, 'WINTER', 520, 62, 1, 900); words(high, 'WINTER', 520, 62, 1, 800); flake(paint, 1130, 62, 34); flake(paint, 1850, 62, 34); words(paint, 'M+S', 1490, 46, 0.9, 700)
      // the outer blocks reach down the side
      high.fillStyle = '#fff'; for (let i = 0; i < 32; i++) high.fillRect(i * 64 + 6, 0, 42, i % 2 ? 34 : 22)
      paint.fillStyle = '#fff'; paint.fillRect(0, 106, 2048, 12)
    },
    tread(high) {
      // broad arrows with deep gaps, and fine zigzag cuts in every block
      high.fillStyle = '#000'; high.fillRect(0, 0, 512, 512)
      for (let i = -1; i < 5; i++) for (const s of [0, 1]) for (const [a, b, lean] of [[0, 104, 0], [122, 176, 44], [194, 247, 86]]) {
        const y = (v: number) => (s ? 512 - v : v), x = i * 128 + (s ? 64 : 0) + lean
        high.fillStyle = '#fff'; high.beginPath(); high.moveTo(x, y(a)); high.lineTo(x + 92, y(a)); high.lineTo(x + 92 + (b - a) * 0.55, y(b)); high.lineTo(x + (b - a) * 0.55, y(b)); high.closePath(); high.fill()
        high.strokeStyle = '#333'; high.lineWidth = 5
        for (const o of [24, 46, 68]) { high.beginPath(); for (let k = 0; k <= 8; k++) { const t = k / 8, px = x + o + (b - a) * 0.55 * t + (k % 2 ? 7 : -7); if (k) high.lineTo(px, y(a + (b - a) * t)); else high.moveTo(px, y(a)) } high.stroke() }
      }
    },
  },
}
/** One line of text round the tyre. The picture is a little wider than the rubber, so letters are drawn wider as well. */
function words(p: Pen, text: string, x: number, size: number, ink: number, weight: number, slant = '') {
  p.save(); p.translate(x, 64); p.scale(WIDE, 1); p.font = `${slant}${weight} ${size}px "Arial Black", Arial, sans-serif`; p.textAlign = 'center'; p.textBaseline = 'middle'
  p.fillStyle = `rgb(255 255 255 / ${ink})`; (p as unknown as { letterSpacing: string }).letterSpacing = '4px'; p.fillText(text, 0, 3); p.restore()
}
const ribs = (p: Pen, a: number, b: number, step: number, ink: number) => { p.fillStyle = `rgb(255 255 255 / ${ink})`; for (let x = 0; x < 2048 - 2; x += step) p.fillRect(x, a, step / 2, b - a) }
const line = (p: Pen, y: number, wide: number) => { p.fillStyle = '#000'; p.fillRect(0, y - wide / 2, 512, wide) }
const cut = (p: Pen, x0: number, y0: number, x1: number, y1: number, wide: number) => { p.strokeStyle = '#000'; p.lineWidth = wide; for (const o of [-512, 0, 512]) { p.beginPath(); p.moveTo(x0 + o, y0); p.lineTo(x1 + o, y1); p.stroke() } }
function flake(p: Pen, x: number, y: number, r: number) {
  p.save(); p.translate(x, y); p.scale(WIDE, 1); p.strokeStyle = '#fff'; p.lineWidth = 7; p.lineCap = 'round'
  for (let i = 0; i < 6; i++) { p.rotate(Math.PI / 3); p.beginPath(); p.moveTo(0, 0); p.lineTo(0, -r); p.moveTo(-r * 0.3, -r * 0.88); p.lineTo(0, -r * 0.58); p.lineTo(r * 0.3, -r * 0.88); p.stroke() }
  p.restore()
}

const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
const wrap = (w: number, h: number) => { const t = new THREE.CanvasTexture(make(w, h)); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t }
const side = wrap(2048, 128), tread = wrap(512, 512)
const u = { rubber: uniform(new THREE.Color()), mark: uniform(new THREE.Color()), rough: uniform(0.7) }
let fitted: Kind | undefined
export function fitTyre(kind: Tyre) {
  if (kind === 'chain' || kind === fitted) return
  const l = LOOKS[(fitted = kind)], pens = [0, 1].map(() => { const p = make(2048, 128).getContext('2d', { willReadFrequently: true })!; p.fillStyle = '#000'; p.fillRect(0, 0, 2048, 128); return p }), block = make(512, 512).getContext('2d', { willReadFrequently: true })!
  l.side(pens[0], pens[1]); block.fillStyle = '#fff'; block.fillRect(0, 0, 512, 512); l.tread(block)
  const [a, b] = pens.map((p) => p.getImageData(0, 0, 2048, 128)), out = side.image.getContext('2d')!, t = tread.image.getContext('2d')!
  // blue is the same without anything along the way round: what a fast wheel shows
  for (let y = 0; y < 128; y++) { let sum = 0; for (let x = 0; x < 2048; x++) sum += a.data[(y * 2048 + x) * 4]; for (let x = 0; x < 2048; x++) { const k = (y * 2048 + x) * 4; a.data[k + 1] = b.data[k]; a.data[k + 2] = sum / 2048; a.data[k + 3] = 255 } }
  out.putImageData(a, 0, 0); t.drawImage(block.canvas, 0, 0); side.needsUpdate = tread.needsUpdate = true
  u.rubber.value.set(l.rubber); u.mark.value.set(l.mark); u.rough.value = l.rough
}

/** `q`: the place seen from the axle, `x`: across the car, `wide`: where the tread begins and ends, `top`: the radius, `fast`: 1 for a wheel that is only a blur. */
export function rubber(q: N, x: N, face: N, wide: N, top: N, fast: N) {
  const r = q.length(), n = face.normalize(), out = x.sign(), a = q.y.atan(q.x), turn = (d: N) => q.x.mul(d.y).sub(q.y.mul(d.x)).div(r.mul(r)), dx = dFdx(q), dy = dFdy(q)
  const wall = smoothstep(0.35, 0.65, n.x.abs()).mul(smoothstep(-0.2, 0.2, n.x.mul(out))) // only the side that faces outwards has writing on it
  const look = (t: THREE.Texture, laps: number, v: N, dv: [N, N], hand: N) => {
    const k = hand.mul(laps / (2 * Math.PI)), at = vec2(a.mul(k), v), gx = vec2(turn(dx).mul(k), dv[0]), gy = vec2(turn(dy).mul(k), dv[1])
    const read = (o: [number, number]) => texture(t, at.add(vec2(...o))).grad(gx, gy), { width, height } = t.image as HTMLCanvasElement, c = read([0, 0])
    // how steep the rubber is, round the wheel and across it
    return { c, round: read([1.5 / width, 0]).g.sub(c.g).mul(k.mul(width / 1.5)).div(r), over: read([0, 1.5 / height]).g.sub(c.g).mul(height / 1.5) }
  }
  const deep = 0.07, v = top.sub(r).div(deep), s = look(side, LAPS, v, [dFdx(r).div(-deep), dFdy(r).div(-deep)], out.negate())
  const w = wide.y.sub(wide.x), z = x.abs(), g = look(tread, 8, z.sub(wide.x).div(w), [dFdx(z).div(w), dFdy(z).div(w)], float(1)), calm = fast.oneMinus()
  const round = vec3(0, q.y.negate(), q.x).div(r), outward = vec3(0, q.x, q.y).div(r)
  const lean = mix(round.mul(g.round).add(vec3(out, 0, 0).mul(g.over.div(w))).mul(0.004), round.mul(s.round).sub(outward.mul(s.over.div(deep))).mul(0.0011), wall).mul(calm)
  const ink = mix(s.c.r, s.c.b, fast).mul(wall).mul(smoothstep(0.03, 0.06, v)).mul(smoothstep(0.99, 0.95, v)), floor = mix(mix(0.12, 1, mix(g.c.g, 0.7, fast)), mix(0.85, 1.25, s.c.g), wall)
  return { color: mix(u.rubber.mul(floor), u.mark, ink), rough: mix(u.rough, 0.55, ink), normal: n.sub(lean).normalize() }
}
