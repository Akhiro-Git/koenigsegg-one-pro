import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { desktopOnly } from './desktop-only'

/** Builds the realistic road as finished files, so that it runs beside the other pages without touching their libraries. */
export default defineConfig({
  base: './', plugins: [react(), tailwind(), desktopOnly()], publicDir: false,
  build: { outDir: 'dist-real', assetsDir: 'real', emptyOutDir: true, chunkSizeWarningLimit: 4000, rollupOptions: { input: 'hyper.html', output: { entryFileNames: 'real/hyper.js', chunkFileNames: 'real/[name].js', assetFileNames: 'real/[name][extname]' } } },
})
