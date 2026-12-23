import { serve } from '@hono/node-server'
import { resolve } from 'node:path'
import { criarApp } from './app'
import { exemplos } from './exemplo'
import { arquivo } from './repo-arquivo'

const PORTA = 8787
const dados = resolve(import.meta.dirname, '../.data/tarefas.json')
const app = criarApp(arquivo(dados, exemplos('pt')))
/** Recusa outros nomes de host, para que um site externo não alcance a API trocando o próprio DNS. */
const hosts = new Set([`127.0.0.1:${PORTA}`, `localhost:${PORTA}`])

const servidor = serve({
  port: PORTA,
  hostname: '127.0.0.1',
  fetch: (req) => (hosts.has(new URL(req.url).host) ? app.fetch(req) : new Response('Host desconhecido', { status: 421 })),
}, () => console.log(`API em http://127.0.0.1:${PORTA}/api/v1/saude\nDados em ${dados}`))

servidor.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `A porta ${PORTA} já está em uso.` : e)
  process.exit(1)
})
for (const sinal of ['SIGINT', 'SIGTERM'] as const) process.on(sinal, () => servidor.close(() => process.exit(0)))
