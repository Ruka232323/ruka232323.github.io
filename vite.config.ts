import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const raiz = import.meta.dirname
// O endereço segue o dono do repositório: mudar o nome da conta não obriga a mexer no código.
const DONO = process.env.GITHUB_REPOSITORY_OWNER ?? 'willyam-victor'
const SITE = process.env.SITE ?? `https://${DONO.toLowerCase()}.github.io`
const paginas = readdirSync(resolve(raiz, 'projetos')).filter((s) => existsSync(resolve(raiz, 'projetos', s, 'index.html')))

function endereco(): Plugin {
  return {
    name: 'endereco',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE%', SITE) },
    generateBundle() {
      const urls = ['/', ...paginas.map((p) => `/projetos/${p}/`)].map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` })
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` })
    },
  }
}

export default defineConfig({
  plugins: [react(), endereco()],
  appType: 'mpa',
  cacheDir: process.env.VITE_CACHE ?? 'node_modules/.vite',
  define: { __DONO__: JSON.stringify(DONO) },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@electric-sql/pglite', '@duckdb/duckdb-wasm'] },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 1200,
    outDir: process.env.SAIDA ?? 'dist',
    emptyOutDir: true,
    rolldownOptions: { input: { inicio: resolve(raiz, 'index.html'), '404': resolve(raiz, '404.html'), ...Object.fromEntries(paginas.map((p) => [p, resolve(raiz, 'projetos', p, 'index.html')])) } },
  },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
})
