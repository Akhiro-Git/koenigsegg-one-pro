// Makes the two web sizes of a finished film part. Usage: node scripts/pack-film.mjs framesDir day|dusk|night [--rough]
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
const [from, part] = process.argv.slice(2)
const rough = process.argv.includes('--rough')
const frames = readdirSync(from).filter((f) => /\d+\.(webp|png)$/.test(f)).sort()
let bytes = 0
for (const [suffix, width, quality] of [['', rough ? 960 : 1920, rough ? 70 : 76], ['-small', rough ? 640 : 960, 68]]) {
  const to = join('public/film', part + suffix)
  rmSync(to, { recursive: true, force: true })
  mkdirSync(to, { recursive: true })
  for (let i = 0; i < frames.length; i += 4) {
    await Promise.all(frames.slice(i, i + 4).map(async (f, k) => {
      const r = await sharp(join(from, f)).resize(width).webp({ quality, effort: 5 }).toFile(join(to, `${String(i + k).padStart(3, '0')}.webp`))
      bytes += r.size
    }))
  }
}
console.log(part, frames.length, 'pictures,', (bytes / 1e6).toFixed(1), 'MB in both sizes')
