import type { Plugin } from 'vite'

/**
 * The game is for computers. A phone or tablet gets a picture and a note, and loads nothing of the game.
 * The touch and tilt controls stay in the source: hyper.html?phone still starts the phone version, and without this plugin it is back for everybody.
 * Windows is never sent away, because many of its laptops have a touchscreen.
 */
export const HANDHELD = `!/[?&](phone|computer)\\b/.test(location.search) && !/Windows|CrOS/.test(navigator.userAgent) && (/Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || matchMedia('(pointer: coarse)').matches)`

const NOTE = `
<style>
@font-face { font-family: 'Instrument Sans Variable'; src: url(./real/instrument-sans-latin-wght-normal.woff2) format('woff2'); font-weight: 400 700; font-display: swap }
html { background: #fff } body { margin: 0; background: #fff; color: #111214; font: 400 17px/1.5 'Instrument Sans Variable', system-ui, sans-serif }
img { display: block; width: 100%; height: auto; aspect-ratio: 16/9; object-fit: cover }
main { max-width: 34rem; margin: 0 auto; padding: 28px max(24px, env(safe-area-inset-left)) max(28px, env(safe-area-inset-bottom)) }
h1 { margin: 0 0 12px; font-size: 34px; line-height: 1.1; font-weight: 500; letter-spacing: -0.03em; text-wrap: balance } p { margin: 0 0 24px }
button { width: 100%; min-height: 52px; border: 0; border-radius: 6px; background: #111214; color: #fff; font: inherit; font-weight: 500 }
a { display: inline-flex; min-height: 44px; align-items: center; margin-top: 12px; color: inherit; text-underline-offset: 4px }
@media (orientation: landscape) and (max-height: 560px) { #root { display: grid; grid-template-columns: 1fr 1fr; min-height: 100dvh } img { height: 100dvh; aspect-ratio: auto } main { align-self: center } }
</style>
<img src="./hyper/desktop-only.webp" width="640" height="360" alt="The green Koenigsegg One Pro on a road between autumn trees">
<main><h1>This drive needs a computer</h1><p>The driving simulator runs on a laptop or desktop with a keyboard. Open this link there to take the car out.</p><button type="button">Copy the link</button><a href="./">Back to the website</a></main>`

export const desktopOnly = (): Plugin => ({
  name: 'desktop-only', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html) {
    const js = html.match(/<script type="module"[^>]*src="([^"]+)"><\/script>/), css = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)">/)
    if (!js || !css) throw new Error('The page has no script or style to hold back')
    return html.replace(css[0], '').replace(js[0], `<script>window.handheld = ${HANDHELD}
      if (!handheld) document.write('<link rel="stylesheet" crossorigin href="${css[1]}"><script type="module" crossorigin src="${js[1]}"><\\/script>')</script>`)
      .replace('</body>', () => `<script>if (handheld) {
        document.getElementById('root').innerHTML = ${JSON.stringify(NOTE.trim())}
        document.querySelector('button').onclick = function () {
          var b = this, link = location.origin + location.pathname, say = function (t) { b.textContent = t }
          if (navigator.share) navigator.share({ url: link }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { say('Link copied') }, function () { say(link) }); else say(link)
        }
        if (navigator.share) document.querySelector('button').textContent = 'Send the link to yourself'
      }</script></body>`)
  } },
})
