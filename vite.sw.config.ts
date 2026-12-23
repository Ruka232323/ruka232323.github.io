import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const PAGINAS = ['projetos/quadro/', 'projetos/api/']

/** Lê o site já construído e lista o que o Quadro e a API precisam para abrir sem internet. */
function precache(): Plugin {
  const ID = 'virtual:precache'
  let dist = ''
  return {
    name: 'precache',
    configResolved(c) { dist = resolve(c.root, c.build.outDir) },
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load(id) {
      if (id !== `\0${ID}`) return
      const ler = (f: string) => readFileSync(resolve(dist, f), 'utf8')
      const faltam = PAGINAS.filter((p) => !existsSync(resolve(dist, p, 'index.html')))
      if (faltam.length) throw new Error(`Rode build:site antes de build:sw. Faltam em ${dist}: ${faltam.join(', ')}`)

      const assets = readdirSync(resolve(dist, 'assets'))
      const achados = new Set<string>()
      const seguir = (texto: string) => {
        for (const a of assets) {
          if (achados.has(a) || !texto.includes(a)) continue
          achados.add(a)
          if (/\.(js|css)$/.test(a)) seguir(ler(`assets/${a}`))
        }
      }
      const htmls = PAGINAS.map((p) => ler(`${p}index.html`))
      htmls.forEach(seguir)

      const arquivos = [...PAGINAS.map((p) => `/${p}`), ...[...achados].sort().map((a) => `/assets/${a}`), ...(existsSync(resolve(dist, 'favicon.svg')) ? ['/favicon.svg'] : [])]
      const versao = createHash('sha256').update([...assets].sort().join() + htmls.join()).digest('hex').slice(0, 12)
      return `export const versao = ${JSON.stringify(versao)}\nexport const arquivos = ${JSON.stringify(arquivos)}`
    },
  }
}

/** Segundo passo do build: acrescenta dist/sw.js ao site, em um arquivo só. */
export default defineConfig({
  plugins: [precache()],
  publicDir: false,
  build: {
    target: 'es2023', emptyOutDir: false,
    rolldownOptions: { input: resolve(import.meta.dirname, 'server/sw.ts'), output: { format: 'iife', entryFileNames: 'sw.js' } },
  },
})
