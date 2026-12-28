import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

/** The opening page asks for the car and its studio straight away, instead of finding out about them one after the other. */
const early: Plugin = {
  name: 'early',
  transformIndexHtml: {
    order: 'post',
    handler(html, { path, bundle }) {
      if (!path.endsWith('/index.html')) return
      const files = new Set<string>()
      const add = (file: string) => {
        const c = bundle?.[file]
        if (c?.type !== 'chunk' || files.has(file)) return
        files.add(file)
        c.imports.forEach(add)
      }
      for (const c of Object.values(bundle ?? {})) if (c.type === 'chunk' && c.facadeModuleId?.endsWith('scene/Stage.tsx')) add(c.fileName)
      return [
        ...[...files].filter((f) => !html.includes(f)).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
        { tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: true, href: './models/mcqueen.glb' }, injectTo: 'head' as const },
      ]
    },
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwind(), early],
  build: { chunkSizeWarningLimit: 1600, rollupOptions: { input: ['index.html', 'drive.html', 'sim.html'] } },
})
