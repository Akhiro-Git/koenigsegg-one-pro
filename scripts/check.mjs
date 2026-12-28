// Scrolls the built page and checks behaviour. Usage: node scripts/check.mjs width height [reduce] [words|drive]
import { chromium } from 'playwright'
import { preview } from 'vite'
const args = process.argv.slice(2), part = args.find((a) => ['words', 'drive'].includes(a))
const [w = 1280, h = 720, reduce] = args.filter((a) => a !== part)
const server = await preview({ preview: { port: 4100 + (process.pid % 800) } })
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: +w, height: +h }, reducedMotion: reduce ? 'reduce' : 'no-preference' })
const bad = []
p.on('pageerror', (e) => bad.push(e.message))
p.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 300)))
await p.goto(server.resolvedUrls.local[0])
await p.getByText('Scroll to wake it').waitFor({ timeout: 60000 })
const to = async (id, at) => { await p.evaluate(([i, a]) => { const s = document.getElementById(i); scrollTo(0, s.offsetTop + s.offsetHeight * a) }, [id, at]); await p.waitForTimeout(1200) }
const beats = () => p.evaluate(() => [...document.querySelectorAll('.beat')].filter((e) => getComputedStyle(e).visibility === 'visible' && +e.style.opacity > 0.5).map((e) => {
  const r = e.getBoundingClientRect(); return `${e.innerText.split('\n').slice(0, 2).join(' ')} [${r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth ? 'fits' : 'CUT OFF'}]` }))
if (part !== 'drive') for (const [id, at] of [['silence', 0.1], ['awakening', 0.35], ['philosophy', 0.25], ['philosophy', 0.75], ['craft', 0.2], ['craft', 0.55], ['craft', 0.88], ['engineering', 0.75], ['airflow', 0.35], ['airflow', 0.8], ['launch', 0.65], ['road', 0.99], ['night', 0.55]]) {
  await to(id, at)
  console.log(id, at, (await beats()).join(' + ') || 'NO WORDS')
}
console.log('overflow px', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
if (part !== 'words') {
  await to('configure', 0.25)
  await p.waitForTimeout(reduce ? 0 : 9000) // software rendering needs a while to catch up with the jump
  for (const n of ['Paint: Rosso Red', 'Accents: Silver', 'Wheels: Bronze']) await p.getByRole('radio', { name: n, exact: true }).check()
  await p.getByRole('button', { name: 'Rear' }).click()
  console.log('sound button', await p.getByRole('button', { name: /^Sound/ }).innerText()) // on from the start
  if (+w >= 1024) await p.getByRole('button', { name: 'Launch pulse' }).click()
  await p.locator('#configure').getByRole('button', { name: 'Drive this car' }).click()
  await p.waitForURL(/(drive|hyper)\.html/, { timeout: 30000 })
  console.log('the button opens the game', new URL(p.url()).pathname + new URL(p.url()).search)
  await p.goto(server.resolvedUrls.local[0])
  await p.getByText('Scroll to wake it').waitFor({ timeout: 60000 })
  if (+w < 768) await p.getByRole('button', { name: 'Menu' }).click()
  await p.getByRole('link', { name: 'Drive', exact: true }).first().click()
  await p.waitForTimeout(4000)
  const last = p.locator('#farewell').getByRole('button', { name: 'Drive this car' })
  console.log('last button on screen', await last.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight }))
  console.log('chosen car', await p.locator('#farewell p').first().innerText())
  await last.click()
  await p.waitForURL(/(drive|hyper)\.html/, { timeout: 30000 })
  console.log('it opens the game', new URL(p.url()).pathname + new URL(p.url()).search)
}
console.log('errors', bad.length ? bad : 'none')
await b.close()
process.exit(0)
