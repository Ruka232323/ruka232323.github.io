import { handle } from '@hono/service-worker'
import { arquivos, versao } from 'virtual:precache'
import { appLocal } from './local'

const sw = self as unknown as ServiceWorkerGlobalScope
const PREFIXO = 'site-'
const CACHE = PREFIXO + versao

// Sem `fetch`, um 404 da API continua sendo o JSON da API em vez da página 404 do site.
const responderApi = handle(appLocal(), { fetch: undefined })

sw.addEventListener('install', (e) => e.waitUntil(sw.skipWaiting()))
sw.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (nome.startsWith(PREFIXO) && nome !== CACHE) await caches.delete(nome)
  await sw.clients.claim()
})()))

// O cache é preenchido depois de assumir a página, para a primeira visita não esperar por ele.
sw.addEventListener('message', (e) => {
  const tipo = (e.data as { tipo?: string } | null)?.tipo
  if (tipo === 'assumir') e.waitUntil(sw.clients.claim())
  if (tipo === 'guardar') e.waitUntil(guardarTudo())
})

async function guardar(chave: Request | string, r: Response) {
  // `basic` exclui outros domínios; resposta redirecionada não serve para navegação.
  if (r.status !== 200 || r.type !== 'basic' || r.redirected) return
  try { await (await caches.open(CACHE)).put(chave, r) } catch { /* sem espaço: o site segue pela rede */ }
}

/**
 * Ignora `Vary`: módulos JS são pedidos com `Origin` e o pré-cache não, então um servidor que
 * responde `Vary: Origin` faria a cópia parecer ausente. O conteúdo aqui não varia por cabeçalho.
 */
const buscarGuardada = (chave: Request | string) => caches.match(chave, { ignoreVary: true })

async function guardarTudo() {
  const cache = await caches.open(CACHE)
  await Promise.allSettled(arquivos.map(async (url) => {
    if (!(await cache.match(url, { ignoreVary: true }))) await guardar(url, await fetch(url))
  }))
}

const semInternet = () => new Response(
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sem internet</title>
<body style="font:1.1rem/1.5 system-ui;max-width:34rem;margin:15vh auto;padding:0 1rem;background:#e8eff2;color:#14233f">
<h1>Sem internet</h1><p>Esta página ainda não foi aberta neste navegador. O <a href="/projetos/quadro/">Quadro</a> e a <a href="/projetos/api/">API</a> funcionam sem conexão.</p>
<p lang="en">You are offline and this page has not been opened in this browser yet. The <a href="/projetos/quadro/">Board</a> and the <a href="/projetos/api/">API</a> work without a connection.</p>`,
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
)

async function redePrimeiro(e: FetchEvent): Promise<Response> {
  const { request } = e
  // A consulta (?semente=1) não muda o arquivo estático: guarda um só por caminho.
  const chave = new URL(request.url).pathname
  try {
    const r = await fetch(request)
    e.waitUntil(guardar(chave, r.clone()))
    return r
  } catch (erro) {
    const salva = await buscarGuardada(chave)
    if (salva) return salva
    if (request.mode === 'navigate') return semInternet()
    throw erro
  }
}

async function cachePrimeiro(e: FetchEvent): Promise<Response> {
  const salva = await buscarGuardada(e.request)
  if (salva) return salva
  const r = await fetch(e.request)
  e.waitUntil(guardar(e.request, r.clone()))
  return r
}

sw.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (url.origin !== sw.location.origin) return
  if (url.pathname.startsWith('/api/')) return responderApi(e)
  if (request.method !== 'GET' || request.headers.has('range')) return
  // Só o Vite escreve em /assets/, sempre com o hash do conteúdo no nome.
  e.respondWith(url.pathname.startsWith('/assets/') ? cachePrimeiro(e) : redePrimeiro(e))
})
