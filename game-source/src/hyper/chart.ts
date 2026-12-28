/** The slow sums about the land, cut into strips of rows, so that several processor cores can share them. */
import { bare, flat, flats, HALF, height, inShop, landAt, lush, marks, NET, onRoad, ramp, SHOP, steep, VERGE, woods, landNet } from './world'

/** A height every metre, for the graphics card. */
export const FINE = { w: 1804, h: 1704, x0: NET.x0, z0: NET.z0 }
/** The coarse net of heights, one every four metres, from row `from` up to row `to`. */
export function netRows(from: number, to: number) {
  const { step, x0, z0, nx } = NET, d = new Float32Array(nx * (to - from))
  for (let j = from; j < to; j++) for (let i = 0; i < nx; i++) d[(j - from) * nx + i] = landAt(x0 + i * step, z0 + j * step)
  return d
}
/** The height at every metre, and beside it the distance to the road or to a track. Needs the whole net. */
export function fineRows(from: number, to: number) {
  const { w, x0, z0 } = FINE, d = new Float32Array(w * (to - from) * 2), net = landNet(), { nx, nz } = NET
  for (let j = from; j < to; j++) for (let i = 0; i < w; i++) {
    const u = Math.min(nx - 1.001, i / 4), v = Math.min(nz - 1.001, j / 4), a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, k = b * nx + a, at = ((j - from) * w + i) * 2
    d[at] = f + g < 1 ? net[k] + (net[k + 1] - net[k]) * f + (net[k + nx] - net[k]) * g : net[k + nx + 1] + (net[k + nx] - net[k + nx + 1]) * (1 - f) + (net[k + 1] - net[k + nx + 1]) * (1 - g)
    d[at + 1] = 30
  }
  // each place is worked out once, however many points of the road are near it
  const met = new Uint8Array(w * (to - from))
  for (const m of marks) {
    if (m.z - z0 < from - VERGE - 6 || m.z - z0 > to + VERGE + 6) continue
    for (let a = -VERGE - 1; a <= VERGE + 1; a += 0.5) for (let b = -1.5; b <= 1.5; b += 0.5) {
      const i = Math.round(m.x + m.dz * a + m.dx * b - x0), j = Math.round(m.z - m.dx * a + m.dz * b - z0), at = ((j - from) * w + i) * 2
      if (j < from || j >= to || met[at >> 1]) continue
      met[at >> 1] = 1
      const c = onRoad(i + x0, j + z0)
      if (!c || c.far > VERGE + 2) continue
      d[at] = height(i + x0, j + z0); d[at + 1] = c.far
    }
  }
  // no grass on the tracks and the level places
  const hall = (x: number, z: number) => { const [a, b] = inShop(x, z); return Math.abs(a) < SHOP.wide / 2 + 0.8 && Math.abs(b) < SHOP.long / 2 + 1 }
  const done = new Uint8Array(w * (to - from))
  for (const f of flats) for (let a = -Math.ceil(f.half + 9); a <= f.half + 9; a++) for (let b = -Math.ceil(f.half + 9); b <= f.half + 9; b++) {
    const i = Math.round(f.x + a - x0), j = Math.round(f.z + b - z0), n = (j - from) * w + i
    if (j < from || j >= to || done[n]) continue
    done[n] = 1
    const q = flat(i + x0, j + z0), c = onRoad(i + x0, j + z0), o = bare(i + x0, j + z0) ?? 30
    if (!q || q.d > 9 || (c && c.far < HALF + 0.4)) continue
    d[n * 2] = height(i + x0, j + z0); d[n * 2 + 1] = Math.min(c ? c.far : 30, HALF + Math.max(o < -0.8 && hall(i + x0, j + z0) ? -1 : 0, o + 0.2))
  }
  return d
}
/** What grows where, every four metres: green, trees, rock, and room for the shade of the trees. */
export function coverRows(from: number, to: number) {
  const { nx, x0, z0, step } = NET, d = new Uint8Array(nx * (to - from) * 4), net = landNet()
  for (let j = from; j < to; j++) for (let i = 0; i < nx; i++) {
    const k = (j - from) * nx + i, x = x0 + i * step, z = z0 + j * step, y = net[j * nx + i]
    d[k * 4] = lush(x, z, y) * 255
    d[k * 4 + 1] = woods(x, z, y) * 255
    d[k * 4 + 2] = Math.min(1, ramp(0.6, 1.05, steep(x, z) + 0.1 * ramp(60, 160, y)) + ramp(230, 330, y) * 0.35) * 255
  }
  return d
}
