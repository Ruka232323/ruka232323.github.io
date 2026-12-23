import { afterAll, describe, expect, it } from 'vitest'
import { createServer, request, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { getRequestListener } from '@hono/node-server'
import type { ViteDevServer } from 'vite'
import { criarApp } from '../../server/app'
import { contrato, type Pedir } from '../../server/contrato'
import { exemplos } from '../../server/exemplo'
import { memoria } from '../../server/repo'
import { pluginApi } from '../../server/vite-plugin'

const abertos: Server[] = []
afterAll(() => { for (const s of abertos) s.close() })

const servir = async (ouvinte: RequestListener): Promise<Pedir> => {
  const servidor = createServer(ouvinte)
  abertos.push(servidor)
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok))
  const { port } = servidor.address() as AddressInfo
  // node:http em vez de fetch: aqui o corpo vai em partes (chunked), sem Content-Length.
  return (path, { metodo: method = 'GET', cabecalhos = {}, corpo, cru } = {}) => new Promise((ok, falha) => {
    const headers = { ...(corpo !== undefined && { 'Content-Type': 'application/json' }), ...cabecalhos }
    const r = request({ host: '127.0.0.1', port, path, method, headers }, async (res) => {
      let texto = ''
      for await (const parte of res.setEncoding('utf8')) texto += parte
      ok({ status: res.statusCode!, cabecalhos: res.headers as Record<string, string>, corpo: texto ? JSON.parse(texto) : null })
    })
    r.on('error', falha)
    const body = cru ?? (corpo === undefined ? undefined : JSON.stringify(corpo))
    if (body) { r.write(body.slice(0, 5)); r.write(body.slice(5)) }
    r.end()
  })
}

function doPlugin(): RequestListener {
  const app = criarApp(memoria(exemplos('pt')))
  let meio!: (...a: unknown[]) => void
  const servidor = { ssrLoadModule: async () => ({ app }), middlewares: { use: (f: typeof meio) => { meio = f } } }
  ;(pluginApi().configureServer as unknown as (s: ViteDevServer) => void)(servidor as unknown as ViteDevServer)
  return (req, res) => meio(req, res, () => res.writeHead(404).end())
}

// O plugin vem antes: o ouvinte padrão do node-server troca o Request global do processo.
describe.each([
  ['plugin do Vite', doPlugin],
  ['servidor Node', () => getRequestListener(criarApp(memoria(exemplos('pt'))).fetch)],
] as const)('contrato por HTTP: %s', (_, criar) => {
  it.each(contrato)('$nome', async ({ rodar }) => rodar(await servir(criar()), expect))
})
