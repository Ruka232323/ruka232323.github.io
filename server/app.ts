import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { methodNotAllowed } from 'hono/method-not-allowed'
import { secureHeaders } from 'hono/secure-headers'
import type { z } from 'zod'
import { cifrar, decifrar } from './cursor'
import { camposDoZod, ErroHttp, textoErro, type CodigoErro } from './erros'
import { consultaLista, corpos, id as esquemaId, type Idioma, type Tarefa } from './esquemas'
import { exemplos } from './exemplo'
import { criarOpenapi } from './openapi'
import type { Repositorio } from './repo'
import { combina, comparar, fimDaColuna } from './tarefas'

const BASE = '/api/v1'
const LIMITE_CORPO = 16 * 1024
const LIMITE_TAREFAS = 500

const idioma = (c: Context): Idioma => (/^\s*en\b/i.test(c.req.header('accept-language') ?? '') ? 'en' : 'pt')
const etag = (t: Tarefa) => `"${t.versao}"`

function problema(c: Context, codigo: CodigoErro, extra: ErroHttp['extra'] = {}) {
  const { status, title, detail } = textoErro(codigo, idioma(c))
  const { cabecalhos, ...resto } = extra
  return c.body(JSON.stringify({ type: `urn:portfolio:erro:${codigo}`, title, status, detail, instance: c.req.path, ...resto }), status, {
    'Content-Type': 'application/problem+json; charset=utf-8', ...cabecalhos,
  })
}

async function lerCorpo<S extends z.ZodType>(c: Context, esquema: S): Promise<z.output<S>> {
  if (!/^application\/json\s*(;|$)/i.test(c.req.header('content-type') ?? '')) throw new ErroHttp('tipo-nao-aceito')
  let bruto: unknown
  try { bruto = await c.req.json() } catch { throw new ErroHttp('json-invalido') }
  const r = esquema.safeParse(bruto)
  if (!r.success) throw new ErroHttp('campos-invalidos', { campos: camposDoZod(r.error, idioma(c)) })
  return r.data
}

function lerId(c: Context) {
  const r = esquemaId.safeParse(c.req.param('id'))
  if (!r.success) throw new ErroHttp('parametros-invalidos', { campos: [{ campo: 'id', mensagem: idioma(c) === 'en' ? 'Must be a UUID.' : 'Precisa ser um UUID.' }] })
  return r.data.toLowerCase()
}

/** If-Match usa comparação forte (RFC 9110): etiqueta fraca nunca confere. */
function lerIfMatch(c: Context): (t: Tarefa) => boolean {
  const valor = c.req.header('if-match')?.trim()
  if (!valor) throw new ErroHttp('falta-if-match')
  if (valor === '*') return () => true
  const partes = valor.split(',').map((p) => p.trim())
  if (!partes.every((p) => /^(W\/)?"[^"]*"$/.test(p))) throw new ErroHttp('if-match-invalido')
  return (t) => partes.includes(etag(t))
}

function exigir(todas: readonly Tarefa[], id: string, confere: (t: Tarefa) => boolean): Tarefa {
  const atual = todas.find((t) => t.id === id)
  if (!atual) throw new ErroHttp('nao-encontrada')
  if (!confere(atual)) throw new ErroHttp('conflito', { atual, cabecalhos: { ETag: etag(atual) } })
  return atual
}

/** A API inteira, sem saber onde roda: o ambiente entra pelo repositório. */
export function criarApp(repo: Repositorio) {
  const app = new Hono()

  app.onError((e, c) => {
    if (e instanceof ErroHttp) return problema(c, e.codigo, e.extra)
    console.error(e)
    return problema(c, e.name === 'QuotaExceededError' ? 'sem-espaco' : 'interno')
  })
  app.notFound((c) => problema(c, 'rota-desconhecida'))

  app.use(secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    xFrameOptions: 'DENY', strictTransportSecurity: false, xDownloadOptions: false, xPermittedCrossDomainPolicies: false,
  }))
  app.use(async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-cache')
    c.header('Content-Language', idioma(c) === 'en' ? 'en' : 'pt-BR')
    c.header('Vary', 'Accept-Language')
  })
  app.use(methodNotAllowed({ app, onMethodNotAllowed: (c, metodos) => problema(c, 'metodo-nao-aceito', { cabecalhos: { Allow: metodos.join(', ') } }) }))
  app.use(async (c, next) => {
    const origem = c.req.header('origin')
    if (origem && !['GET', 'HEAD'].includes(c.req.method) && (!URL.canParse(origem) || new URL(origem).host !== new URL(c.req.url).host)) throw new ErroHttp('outra-origem')
    await next()
  })
  app.use(bodyLimit({ maxSize: LIMITE_CORPO, onError: (c) => problema(c, 'corpo-grande') }))

  app.get(`${BASE}/saude`, (c) => c.json({ estado: 'ok', versao: '1', agora: new Date().toISOString() }))
  app.get(`${BASE}/openapi.json`, (c) => c.json(criarOpenapi(idioma(c))))

  app.get(`${BASE}/tarefas`, async (c) => {
    const params = new URL(c.req.url).searchParams
    const repetidos = [...new Set(params.keys())].filter((k) => params.getAll(k).length > 1)
    const r = consultaLista.safeParse(Object.fromEntries(params))
    const campos = [
      ...(r.success ? [] : camposDoZod(r.error, idioma(c))),
      ...repetidos.map((campo) => ({ campo, mensagem: idioma(c) === 'en' ? 'Send it only once.' : 'Envie uma vez só.' })),
    ]
    const depois = r.success && r.data.cursor !== undefined ? decifrar(r.data.cursor) : undefined
    if (depois === null) campos.push({ campo: 'cursor', mensagem: idioma(c) === 'en' ? 'Use the "proximo" value from the previous page.' : 'Use o valor "proximo" da página anterior.' })
    if (!r.success || campos.length) throw new ErroHttp('parametros-invalidos', { campos })

    const { coluna, q = '', limite } = r.data
    const achadas = (await repo.ler()).filter((t) => (!coluna || t.coluna === coluna) && combina(t, q)).sort(comparar)
    const restantes = depois ? achadas.filter((t) => comparar(t, depois) > 0) : achadas
    const itens = restantes.slice(0, limite)
    return c.json({ itens, proximo: restantes.length > limite ? cifrar(itens.at(-1)!) : null, total: achadas.length })
  })

  app.post(`${BASE}/tarefas`, async (c) => {
    const nova = await lerCorpo(c, corpos.NovaTarefa)
    const tarefa = await repo.mudar((todas) => {
      const id = nova.id?.toLowerCase() ?? crypto.randomUUID()
      if (todas.some((t) => t.id === id)) throw new ErroHttp('id-repetido')
      if (todas.length >= LIMITE_TAREFAS) throw new ErroHttp('limite-de-tarefas')
      const agora = new Date().toISOString()
      const t: Tarefa = { ...nova, id, ordem: nova.ordem ?? fimDaColuna(todas, nova.coluna), criadaEm: agora, atualizadaEm: agora, versao: 1 }
      return { salvar: [t], valor: t }
    })
    return c.json(tarefa, 201, { ETag: etag(tarefa), Location: `${BASE}/tarefas/${tarefa.id}` })
  })

  app.post(`${BASE}/tarefas/exemplo`, async (c) => {
    const novas = exemplos(idioma(c))
    await repo.mudar((todas) => ({ apagar: todas.map((t) => t.id), salvar: novas, valor: null }))
    return c.json({ itens: novas, proximo: null, total: novas.length })
  })

  app.get(`${BASE}/tarefas/:id`, async (c) => {
    const id = lerId(c)
    const t = (await repo.ler()).find((x) => x.id === id)
    if (!t) throw new ErroHttp('nao-encontrada')
    const conhecidas = (c.req.header('if-none-match') ?? '').split(',').map((e) => e.trim().replace(/^W\//, ''))
    if (conhecidas.includes(etag(t)) || conhecidas.includes('*')) return c.body(null, 304, { ETag: etag(t) })
    return c.json(t, 200, { ETag: etag(t) })
  })

  app.patch(`${BASE}/tarefas/:id`, async (c) => {
    const id = lerId(c)
    const confere = lerIfMatch(c)
    const mudanca = await lerCorpo(c, corpos.MudancaTarefa)
    const tarefa = await repo.mudar((todas) => {
      const atual = exigir(todas, id, confere)
      const trocou = mudanca.coluna !== undefined && mudanca.coluna !== atual.coluna
      const ordem = mudanca.ordem ?? (trocou ? fimDaColuna(todas, mudanca.coluna!) : atual.ordem)
      const t: Tarefa = { ...atual, ...mudanca, ordem, atualizadaEm: new Date().toISOString(), versao: atual.versao + 1 }
      return { salvar: [t], valor: t }
    })
    return c.json(tarefa, 200, { ETag: etag(tarefa) })
  })

  app.delete(`${BASE}/tarefas/:id`, async (c) => {
    const id = lerId(c)
    const confere = lerIfMatch(c)
    await repo.mudar((todas) => {
      exigir(todas, id, confere)
      return { apagar: [id], valor: null }
    })
    return c.body(null, 204)
  })

  return app
}
