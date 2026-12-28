// Photographs the opening for the stills that index.html shows until the car is ready.
// Run it again whenever the opening's camera, light or colours change. Usage: CHROME=chrome.exe node scripts/opening.mjs <address of the built site>
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'

// the wide one covers screens up to 2.7 times as wide as they are tall; the others match the narrower ways the camera frames the car
const STILLS = [['opening', 1944, 720], ['opening-classic', 1250, 1000], ['opening-square', 1000, 1000], ['opening-portrait', 780, 1200], ['opening-tall', 520, 1144]]
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--ignore-gpu-blocklist'] })
await Promise.all(STILLS.map(async ([name, width, height]) => {
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 })
  await p.goto(process.argv[2])
  await p.waitForFunction(() => !/Preparing the car/.test(document.body.innerText) && !document.getElementById('poster'), null, { timeout: 60000 })
  await p.addStyleTag({ content: 'main, header { visibility: hidden !important }  main * { visibility: hidden !important }' })
  await p.waitForTimeout(800)
  const { data, info } = await sharp(await p.screenshot({ type: 'png' })).webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer({ resolveWithObject: true })
  writeFileSync(`public/img/${name}.webp`, data)
  console.log(name, info.width, info.height, `${Math.round(data.length / 1024)} KB`)
}))
await b.close()
