// Photographs the story at chosen points. Usage: node scripts/story.mjs width height p [p ...] [--motion]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
const motion = process.argv.includes('--motion')
const [w, h, ...points] = process.argv.slice(2).filter((a) => a !== '--motion').map(Number)
mkdirSync('shots', { recursive: true })
const server = await preview({ preview: { port: 4100 + (process.pid % 800) } })
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: motion ? 'no-preference' : 'reduce' })
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.log(m.type(), m.text().slice(0, 600)))
await p.goto(server.resolvedUrls.local[0] + '?frames')
await p.getByText('Scroll to wake it').waitFor({ timeout: 90000 })
for (const at of points) {
  await p.evaluate((at) => {
    const s = [...document.querySelectorAll('[data-scene]')], i = Math.min(s.length - 1, Math.floor(at))
    const len = i === s.length - 1 ? document.documentElement.scrollHeight - innerHeight - s[i].offsetTop : s[i].offsetHeight
    scrollTo(0, s[i].offsetTop + len * (at - i) + 1)
  }, at)
  await p.waitForTimeout(motion ? 9000 : 1500)
  await p.screenshot({ path: `shots/s-${w}-${at.toFixed(2)}.jpg`, type: 'jpeg', quality: 82, timeout: 90000 })
}
console.log('overflow px', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
await b.close()
process.exit(0)
