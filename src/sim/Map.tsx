import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import type { CarState } from './chassis'
import { HALF, inTown, LAKE, landHeight, MEETS, onRoad, roads, SEA, shore, TRACK } from './land'
import { shoreLine } from './lake'
import { blocks, edges, TUNNEL, type P } from './plan'

/** The part of the world that the picture covers, in metres. */
const BOX = { x0: -760, x1: 1180, z0: -1330, z1: 1060 }
const PLACES: { name: string; x: number; z: number; icon: 'peak' | 'boat' | 'flag' | 'view' }[] = [
  { name: 'Summit', x: 226, z: -1016, icon: 'peak' }, { name: 'Jetty', x: LAKE.x + 105, z: LAKE.z + 40, icon: 'boat' }, { name: 'Test track', x: TRACK.x0 + 60, z: TRACK.gate, icon: 'flag' }, { name: 'Valley view', x: 40, z: -697, icon: 'view' }, { name: 'Sea view', x: -196, z: 840, icon: 'view' },
]
const INK = '#2a3036', LAND = [139, 158, 116], WATER = '#4d87a8'

/** Where the car is, in words. */
export function areaAt(x: number, z: number) {
  if (inTown(x, z)) return x < -70 ? 'Lakeside avenue' : Math.abs(z - TUNNEL.z) < 12 ? 'Underpass avenue' : 'Old town'
  if (x > TRACK.x0 - 20 && x < TRACK.x1 + 20 && z > TRACK.z0 - 20 && z < TRACK.z1 + 20) return 'Test track'
  const on = onRoad(x, z), s = shore(x, z)
  if (on && Math.abs(on.off) < 16) return on.road.name === 'pass' ? (on.m.y > 100 ? 'Summit' : on.m.y > 6 ? 'Mountain pass' : 'Mountain road') : on.road.name === 'shore' ? (z > 470 ? 'Cliff road' : 'Lake road') : on.road.name === 'meadow' ? 'Meadow road' : 'South shore'
  return s < 0 ? 'Lake' : s < 60 ? 'Lake shore' : landHeight(x, z) > 30 ? 'Mountain' : 'Meadows'
}

/** Draws the whole map once. Later only the part around the car is copied from it. */
function drawAll(scale: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = BOX.x1 - BOX.x0, h = BOX.z1 - BOX.z0
  c.width = Math.round(w * scale); c.height = Math.round(h * scale)
  // the land, shaded as if the light came from the north-west
  const step = 6, nx = Math.ceil(w / step), nz = Math.ceil(h / step), small = document.createElement('canvas'), s = small.getContext('2d')!, img = s.createImageData(nx, nz)
  small.width = nx; small.height = nz
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = BOX.x0 + (i + 0.5) * step, z = BOX.z0 + (j + 0.5) * step, y = inTown(x, z) ? 0 : landHeight(x, z), k = (j * nx + i) * 4
    const lit = inTown(x, z) ? 0 : Math.max(-0.3, Math.min(0.26, ((landHeight(x + 5, z) - landHeight(x - 5, z)) + (landHeight(x, z + 5) - landHeight(x, z - 5))) * 0.022)), up = Math.max(0, Math.min(1, (y - 40) / 130)), snow = Math.max(0, Math.min(1, (y - 185) / 40))
    const rgb = y < SEA ? [77, 135, 168] : LAND.map((v, n) => { const rock = [148, 143, 132][n], a = v + (rock - v) * up; return (a + (235 - a) * snow) * (1 + lit) })
    img.data.set([rgb[0], rgb[1], rgb[2], 255], k)
  }
  s.putImageData(img, 0, 0)
  g.imageSmoothingQuality = 'high'
  g.drawImage(small, 0, 0, c.width, c.height)
  g.scale(scale, scale); g.translate(-BOX.x0, -BOX.z0)
  g.lineJoin = g.lineCap = 'round'
  const shape = (p: P[], fill: string) => { g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.fillStyle = fill; g.fill() }
  shape(shoreLine(0), WATER)
  g.beginPath(); g.arc(LAKE.island.x, LAKE.island.z, LAKE.island.r, 0, 7); g.fillStyle = `rgb(${LAND})`; g.fill()
  // the town: pavements, lawns and houses
  for (const b of blocks) {
    shape(b.kerb, b.park || !b.fronts.some(Boolean) ? '#93ad74' : '#c3c0b6')
    if (!b.park && b.fronts.filter(Boolean).length > 1) { g.save(); shape(b.house, '#a39f94'); g.restore() }
  }
  for (const b of blocks) if (b.fronts.filter(Boolean).length === 1 || !b.fronts.every(Boolean)) shape(b.kerb, b.box[0] > 390 || b.box[1] > 390 ? '#b3b0a5' : '#93ad74')
  // roads: a dark edge first, then the white of all of them together
  const T = TRACK
  g.fillStyle = INK; g.fillRect(T.x0 - 5, T.z0 - 5, T.x1 - T.x0 + 10, T.z1 - T.z0 + 10); g.fillStyle = '#8f959a'; g.fillRect(T.x0, T.z0, T.x1 - T.x0, T.z1 - T.z0)
  const lines = (extra: number, colour: string) => {
    g.strokeStyle = g.fillStyle = colour
    for (const { marks } of roads) { g.lineWidth = HALF * 2 + 3 + extra; g.beginPath(); marks.forEach((m, i) => { if (i % 2 === 0 || i === marks.length - 1) g.lineTo(m.x, m.z) }); g.stroke() }
    for (const m of MEETS) { g.beginPath(); g.arc(m.x, m.z, m.r * 0.8 + extra / 2, 0, 7); g.fill() }
    g.lineWidth = T.half * 2 + extra; g.beginPath(); g.moveTo(440, T.gate); g.lineTo(T.x0 + 6, T.gate); g.stroke()
    for (const e of edges) { if (e.tunnel !== (colour === '#d9d5ca')) continue; g.lineWidth = Math.max(8, e.half * 2) + extra; g.beginPath(); g.moveTo(e.a.x, e.a.z); g.lineTo(e.b.x, e.b.z); g.stroke() }
  }
  lines(4.5, INK); lines(0, '#d9d5ca'); lines(0, '#f4f2ec')
  return c
}

export type MapHandle = { show: (c: CarState) => void }
/** The map in the corner. It turns with the car, and shows more of the world the faster you drive. */
export function MiniMap({ ref, touch }: { ref: Ref<MapHandle>; touch: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), area = useRef<HTMLParagraphElement>(null), all = useRef<HTMLCanvasElement>(null), look = useRef({ zoom: 1, last: 0 }), W = touch ? 128 : 264, H = touch ? 112 : 172, sharp = touch ? 0.7 : 1.15
  // drawn a moment later, so that the start is not held up
  useEffect(() => { const t = setTimeout(() => { all.current = drawAll(sharp) }, 60); return () => clearTimeout(t) }, [sharp])
  useImperativeHandle(ref, () => ({
    show(c) {
      const el = canvas.current, now = performance.now(), s = look.current
      if (!el || !all.current || now - s.last < 30) return
      const g = el.getContext('2d')!, dpr = Math.min(2, devicePixelRatio), [x, , z] = c.p, pace = Math.abs(c.speed), k = 1 - Math.exp(-(now - s.last) / 900)
      s.last = now
      s.zoom += ((touch ? 0.36 : 0.62) / (1 + Math.min(1.5, pace / 45)) - s.zoom) * k
      if (el.width !== W * dpr) { el.width = W * dpr; el.height = H * dpr }
      const cx = W / 2, cy = H * 0.64, zoom = s.zoom, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.fillStyle = WATER; g.fillRect(0, 0, W, H)
      g.save()
      // ahead is up: forward is (sin yaw, cos yaw), and the driver's right is (-cos yaw, sin yaw)
      g.transform(-cos * zoom, -sin * zoom, sin * zoom, -cos * zoom, cx, cy)
      g.translate(-x, -z)
      const reach = Math.hypot(W, H) / zoom, sx = Math.max(BOX.x0, x - reach), sz = Math.max(BOX.z0, z - reach), ex = Math.min(BOX.x1, x + reach), ez = Math.min(BOX.z1, z + reach)
      if (ex > sx && ez > sz) g.drawImage(all.current, (sx - BOX.x0) * sharp, (sz - BOX.z0) * sharp, (ex - sx) * sharp, (ez - sz) * sharp, sx, sz, ex - sx, ez - sz)
      g.restore()
      const at = (px: number, pz: number, m: number): [number, number, boolean] => {
        const dx = px - x, dz = pz - z, u = (-dx * cos + dz * sin) * zoom, v = (-dx * sin - dz * cos) * zoom, f = Math.min(1, (u > 0 ? W - m - cx : cx - m) / Math.abs(u || 1), (v > 0 ? H - m - cy : cy - m) / Math.abs(v || 1))
        return [cx + u * f, cy + v * f, f < 1]
      }
      // places worth a visit; the ones further away wait at the edge
      const r = touch ? 7 : 9
      for (const p of PLACES) {
        const [u, v, edge] = at(p.x, p.z, r + 4)
        g.save(); g.translate(u, v); g.globalAlpha = edge ? 0.85 : 1
        g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = INK; g.fill()
        g.scale(r / 9, r / 9); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.lineJoin = 'round'; g.beginPath()
        if (p.icon === 'peak') { g.moveTo(-5.5, 4); g.lineTo(-1, -4.5); g.lineTo(1.4, -0.4); g.lineTo(2.6, -2); g.lineTo(5.8, 4); g.closePath(); g.fill() }
        else if (p.icon === 'boat') { g.moveTo(-5, 1.6); g.lineTo(5, 1.6); g.lineTo(3, 4.6); g.lineTo(-3, 4.6); g.closePath(); g.moveTo(0.2, 0.4); g.lineTo(0.2, -5.4); g.lineTo(4, 0.4); g.closePath(); g.fill() }
        else if (p.icon === 'flag') { for (let i = 0; i < 9; i++) if (i % 2 === 0) g.rect(-3 + (i % 3) * 2.7, -5 + Math.floor(i / 3) * 2.2, 2.7, 2.2); g.rect(-4.4, -5, 1.3, 10.4); g.fill() }
        else { g.ellipse(0, 0, 5.4, 3.3, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 1.7, 0, 7); g.fill() }
        g.restore()
      }
      const [nu, nv] = at(x, z - 9000, 11)
      g.font = '700 12px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = INK; g.lineJoin = 'round'; g.strokeText('N', nu, nv); g.fillStyle = '#fff'; g.fillText('N', nu, nv)
      // the car
      g.save(); g.translate(cx, cy); g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7.5); g.lineTo(0, 3.8); g.lineTo(-7, 7.5); g.closePath(); g.lineWidth = 3.5; g.stroke(); g.fill(); g.restore()
      const name = areaAt(x, z)
      if (area.current && area.current.textContent !== name) area.current.textContent = name
    },
  }), [W, H, sharp, touch])
  return (
    <div className={`absolute text-white ${touch ? 'top-16 left-5' : 'bottom-7 left-8'}`}>
      <canvas ref={canvas} role="img" aria-label="Map of the area around the car" style={{ width: W, height: H }} className="block rounded-md border-2 border-ink/80 bg-ink/40" />
      <p ref={area} className={`mt-1.5 font-semibold [text-shadow:0_1px_8px_rgb(0_0_0/0.7)] ${touch ? 'text-[13px]' : 'text-[15px]'}`} />
    </div>
  )
}
