import { getRequestListener } from '@hono/node-server'
import type { Plugin } from 'vite'

/** Em `npm run dev`, atende /api. No site publicado quem atende é o Service Worker. */
export function pluginApi(): Plugin {
  return {
    name: 'portfolio-api',
    apply: 'serve',
    configureServer(server) {
      const atender = getRequestListener(async (req) => {
        // Pelo Vite, e não por import, para valer a versão atual do código.
        const { app } = await server.ssrLoadModule('/server/dev.ts') as typeof import('./dev')
        // O adaptador entrega um Request parcial, que a app não consegue recriar sem trocar
        // o global do processo do Vite. Aqui ele vira um Request comum.
        const semCorpo = req.method === 'GET' || req.method === 'HEAD'
        return app.fetch(new Request(req.url, { method: req.method, headers: req.headers, ...(!semCorpo && { body: await req.arrayBuffer() }) }))
      }, { overrideGlobalObjects: false })
      server.middlewares.use((req, res, next) => { if (req.url?.startsWith('/api/')) void atender(req, res); else next() })
    },
  }
}
