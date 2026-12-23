import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { pluginApi } from './server/vite-plugin'
import { readdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const raiz = import.meta.dirname
const input: Record<string, string> = { inicio: resolve(raiz, 'index.html'), '404': resolve(raiz, '404.html') }
for (const slug of readdirSync(resolve(raiz, 'projetos'))) {
  const html = resolve(raiz, 'projetos', slug, 'index.html')
  if (existsSync(html)) input[slug] = html
}

export default defineConfig({
  plugins: [react(), pluginApi()],
  appType: 'mpa',
  build: { target: 'es2023', chunkSizeWarningLimit: 900, rolldownOptions: { input } },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
})
