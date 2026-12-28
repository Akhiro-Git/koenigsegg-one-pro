/** Where every tree and shrub stands. Knows nothing of the graphics card, so that it can be worked out on another processor core. */
import { COUNT, dice, EDGE, fbm, HALF, landHeight, marks, meets, NET, onRoad, OUT, flat, quay, VIEW, clear, inTheWay, inVillage, SHOP, POSTS, ramp, shore, thicket, grove, GROVE, PLOT, height } from './world'

export type Tree = { x: number; y: number; z: number; yaw: number; size: number; kind: number; hue: number; r: number }

export function plant() {
  const out: Tree[] = [], r = dice(77)
  const put = (x: number, z: number, kind: number, size: number, hue: number, y = landHeight(x, z)) => out.push({ x, y: y - 0.12, z, yaw: r() * 6.283, size, kind, hue, r: kind ? 0.22 : 0.4 })
  // the avenue: an old tree every eleven metres on both sides
  let s0 = -99
  marks.forEach((m) => {
    if (m.part !== 'avenue' && !(m.part === 'shore' && !m.left && !m.right && m.y < 6)) return
    if (m.s - s0 < 10.5) return
    s0 = m.s
    for (const s of [1, -1]) {
      if (r() < 0.06) continue
      const o = (HALF + 2.5 + r() * 0.5) * s, a = (r() - 0.5) * 2, x = m.x + m.dz * o + m.dx * a, z = m.z - m.dx * o + m.dz * a
      put(x, z, 0, 1.02 + r() * 0.34, Math.min(1, Math.max(0, 0.42 + (r() - 0.5) * 0.95)), height(x, z))
    }
  })
  // a few single trees along the lake road, most of them on the land side
  let s1 = 0
  marks.forEach((m, i) => {
    if (m.part !== 'round' || m.s < s1) return
    s1 = m.s + 13 + r() * 30
    const wet = shore(m.x + m.dz * 5, m.z - m.dx * 5) < shore(m.x, m.z) ? 1 : -1, s = r() < 0.2 ? wet : -wet, o = (HALF + 3 + r() * 3) * s, x = m.x + m.dz * o, z = m.z - m.dx * o
    if (!meets(i, x, z, 4)) put(x, z, 0, 0.8 + r() * 0.45, Math.min(1, Math.max(0, 0.45 + (r() - 0.5) * 0.95)), height(x, z))
  })
  // woods
  const G = 6.2, { x0, z0, nx, nz, step } = NET
  for (let z = z0 + 10; z < z0 + (nz - 1) * step - 10; z += G) for (let x = x0 + 10; x < x0 + (nx - 1) * step - 10; x += G) {
    const a = x + (r() - 0.5) * G * 0.9, b = z + (r() - 0.5) * G * 0.9, y = landHeight(a, b), v = thicket(a, b, y), lone = r() < 0.004 && shore(a, b) > 8
    if (r() > v * 0.72 && !lone) continue
    const c = onRoad(a, b)
    if (c && c.far < EDGE + 2.6) continue
    const high = ramp(18, 44, y + (r() - 0.5) * 24)
    // spruces stand in groups between the yellow ones, with a few by themselves
    if (r() < high) { const kind = 1 + Math.floor(r() * 3), size = 0.62 + r() * 0.62, hue = r(); put(a, b, kind, size, hue + ((hue * 97) % 1 < ramp(0.5, 0.62, fbm(a / 55 + 31, b / 55, 3)) * 0.9 + 0.07 ? 2 : 0)) }
    else put(a, b, 0, 0.62 + r() * 0.55, Math.min(1, Math.max(0, 0.45 + (r() - 0.5) * 1.1)))
  }
  // brown and yellow shrubs, in clumps on the open land
  for (let i = 0; i < 9000; i++) {
    const x = x0 + 20 + r() * ((nx - 1) * step - 40), z = z0 + 20 + r() * ((nz - 1) * step - 40), y = landHeight(x, z), c = onRoad(x, z)
    if (shore(x, z) < 6 || (c && c.far < HALF + 3) || y > 170 || r() > 0.16 + 0.8 * ramp(0.52, 0.68, fbm(x / 40 + 9, z / 40, 3))) continue
    const size = 0.09 + r() * r() * 0.16
    put(x, z, 0, size, r() < 0.7 ? 1.2 + r() * 0.4 : 0.2 + r() * 0.7, y - size * 4.6)
  }
  // the deep woods the road runs through: old broad-leaved trees in every autumn colour among dark spruces
  {
    const q = dice(4141), kept = out.filter((t) => t.size < 0.3 || grove(t.x, t.z) < 0.15), G2 = 6.4
    // those that stood here before make room, and count as moved
    let fresh = kept.length - out.length
    out.length = 0; for (const t of kept) out.push(t)
    // big ones close to the road, whose crowns meet above it
    const rows: Tree[] = []
    for (let i = 0; i < COUNT; i++) {
      const m = marks[i]
      if (m.s < GROVE.from + 14 || m.s > GROVE.to - 14 || i % 4) continue
      for (const s of [1, -1]) {
        const o = (HALF + 2.5 + q() * 1.5) * s, a = (q() - 0.5) * 5, x = m.x + m.dz * o + m.dx * a, z = m.z - m.dx * o + m.dz * a, big = 0.98 + q() * 0.36, hue = 0.22 + q() * 0.8
        if (q() < 0.48 || rows.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 25)) continue
        fresh++; put(x, z, 0, big, hue, height(x, z)); rows.push(out[out.length - 1])
      }
    }
    for (let z = PLOT.z0; z < PLOT.z1; z += G2) for (let x = PLOT.x0; x < PLOT.x1; x += G2) {
      const a = x + (q() - 0.5) * G2 * 0.92, b = z + (q() - 0.5) * G2 * 0.92, v = grove(a, b), dark = fbm(a / 38 + 71, b / 38 + 5, 3), pick = q(), size = q(), hue = q(), c = onRoad(a, b)
      if (q() > v * 0.82 * (c ? 1 - 0.4 * ramp(20, 42, c.far) : 0.6) || (c && c.far < EDGE + 2.6) || rows.some((t) => (t.x - a) ** 2 + (t.z - b) ** 2 < 14)) continue
      fresh++
      const tall = 0.6 + ((size * 7) % 1) * 0.62
      if (pick < 0.42 + 0.45 * ramp(0.4, 0.58, dark)) { if (!c || c.far > HALF + 1.2 + tall * 4.4) put(a, b, 1 + Math.floor(size * 3), tall, hue < 0.12 ? hue * 8 : 2 + hue) }
      else put(a, b, 0, 0.66 + size * 0.5, 0.18 + hue * 0.86)
    }
    // as many are taken away where nobody ever comes
    const far = (t: Tree) => { let d = 1e9; for (let i = 0; i < marks.length; i += 12) d = Math.min(d, (marks[i].x - t.x) ** 2 + (marks[i].z - t.z) ** 2); return d }
    const lost = new Set(kept.filter((t) => t.size >= 0.3 && !onRoad(t.x, t.z)).map((t) => [far(t) * (0.45 + ((t.x * 0.77 + t.z * 0.31) % 1 + 1) % 1), t] as const).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, fresh)).map((l) => l[1]))
    const all = out.filter((t) => !lost.has(t)); out.length = 0; for (const t of all) out.push(t)
  }
  void COUNT
  // nothing grows into the fences and the walls
  return out.filter((t) => { const f = flat(t.x, t.z), d = Math.hypot(t.x - VIEW.x, t.z - VIEW.z); if (quay(t.x, t.z) || (t.size > 0.3 && t.x > -43 && t.x < SHOP.x + 11 && Math.abs(t.z - SHOP.z) < 13.5) || (t.size > 0.3 && inTheWay(t.x, t.z, t.y + t.size * (t.kind ? 17 : 12))) || (t.size > 0.3 ? inVillage(t.x, t.z, 4.5) : inVillage(t.x, t.z, 1)) || (t.size > 0.3 && (clear(t.x, t.z, 4.5) || POSTS.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 2.6)))) return false; if ((f && f.d < (t.size > 0.3 ? 2.6 : 1.2)) || (t.x < VIEW.x + 4 && d < 170 && t.y + t.size * 15 > VIEW.y - 2 - d * 0.24)) return false; const c = onRoad(t.x, t.z); if (c && c.far < HALF + (t.size > 0.3 ? 1.7 : 0.6)) return false; return !c || !(c.off > 0 ? c.m.lineL : c.m.lineR) || Math.abs(c.far - OUT) > (t.size > 0.3 ? 1.1 : 1.6) })
}
