// Captures the live studio without any interface. Usage: node scripts/still.mjs out.jpg width height
import { chromium } from 'playwright'
import { preview } from 'vite'
const [out, w, h] = process.argv.slice(2)
const server = await preview({ preview: { port: 4100 + (process.pid % 800) } })
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: +w, height: +h }, reducedMotion: 'reduce' })
p.on('pageerror', (e) => console.log('pageerror', e.message))
await p.goto(server.resolvedUrls.local[0])
await p.addStyleTag({ content: '#configure [role=img]{position:fixed!important;inset:0;z-index:99;height:100vh}#configure *{transform:none!important}' })
await p.locator('#configure').scrollIntoViewIfNeeded()
await p.waitForSelector('canvas')
await p.waitForTimeout(6000)
await p.screenshot({ path: out, type: 'jpeg', quality: 90, timeout: 60000 })
await b.close()
process.exit(0)
