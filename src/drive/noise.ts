/** Smooth random hills, the same on every visit. */
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), s = hash(i + 1, j + 1)
  return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v
}
export function hills(x: number, y: number, octaves = 4) {
  let sum = 0, size = 0.5, total = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * size
    total += size
    size /= 2
    x = x * 2.03 + 17
    y = y * 2.03 + 31
  }
  return sum / total
}
/** Repeatable random numbers. */
export const dice = (seed: number) => () => hash(seed++, 7919)
export const ramp = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
