/**
 * Contrato HTTP da API, escrito uma vez e executado contra cada implementação:
 * memória e arquivo no vitest, Service Worker com IndexedDB no Playwright.
 */
export interface Resposta { status: number; cabecalhos: Record<string, string>; corpo: any }
export interface Pedido { metodo?: string; cabecalhos?: Record<string, string>; corpo?: unknown; cru?: string }
export type Pedir = (caminho: string, pedido?: Pedido) => Promise<Resposta>
/** O `expect` do vitest e o do Playwright servem. */
type Esperar = (valor: any) => any

export interface Caso { nome: string; rodar: (pedir: Pedir, expect: Esperar) => Promise<void> }

const BASE = '/api/v1'
const NINGUEM = '00000000-0000-4000-8000-000000000000'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

async function esvaziar(pedir: Pedir) {
  for (;;) {
    const { corpo } = await pedir(`${BASE}/tarefas?limite=100`)
    if (!corpo.itens.length) return
    for (const t of corpo.itens) await pedir(`${BASE}/tarefas/${t.id}`, { metodo: 'DELETE', cabecalhos: { 'If-Match': `"${t.versao}"` } })
  }
}
const criar = async (pedir: Pedir, corpo: unknown) => (await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo })).corpo
const alterar = (pedir: Pedir, id: string, versao: number | string | null, corpo: unknown) =>
  pedir(`${BASE}/tarefas/${id}`, { metodo: 'PATCH', corpo, cabecalhos: versao === null ? {} : { 'If-Match': typeof versao === 'number' ? `"${versao}"` : versao } })
function problema(expect: Esperar, r: Resposta, status: number, codigo: string) {
  expect(r.status).toBe(status)
  expect(r.cabecalhos['content-type']).toContain('application/problem+json')
  expect(r.corpo).toMatchObject({ type: `urn:portfolio:erro:${codigo}`, status })
  expect(r.corpo.title.length).toBeGreaterThan(3)
  expect(r.corpo.detail.length).toBeGreaterThan(3)
}

export const contrato: Caso[] = [
  { nome: 'saude responde ok', rodar: async (pedir, expect) => {
    const r = await pedir(`${BASE}/saude`)
    expect(r.status).toBe(200)
    expect(r.corpo).toMatchObject({ estado: 'ok', versao: '1' })
  } },
  { nome: 'cria tarefa com padroes, etag e location, e a le de volta', rodar: async (pedir, expect) => {
    await esvaziar(pedir)
    const r = await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: { titulo: '  Revisar rota  ' } })
    expect(r.status).toBe(201)
    expect(r.corpo).toMatchObject({ titulo: 'Revisar rota', descricao: '', coluna: 'afazer', prioridade: 'media', versao: 1 })
    expect(r.corpo.id).toMatch(UUID)
    expect(r.corpo.criadaEm).toBe(r.corpo.atualizadaEm)
    expect(r.cabecalhos.etag).toBe('"1"')
    expect(r.cabecalhos.location).toBe(`${BASE}/tarefas/${r.corpo.id}`)
    const lida = await pedir(r.cabecalhos.location!)
    expect(lida.status).toBe(200)
    expect(lida.corpo).toEqual(r.corpo)
    expect(lida.cabecalhos.etag).toBe('"1"')
  } },
  { nome: 'aceita id do cliente e recusa id repetido', rodar: async (pedir, expect) => {
    await esvaziar(pedir)
    const id = '1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b'
    expect((await criar(pedir, { id, titulo: 'A' })).id).toBe(id)
    problema(expect, await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: { id, titulo: 'B' } }), 409, 'id-repetido')
    expect((await pedir(`${BASE}/tarefas/${id}`)).corpo.titulo).toBe('A')
  } },
  { nome: 'nova tarefa vai para o fim da coluna', rodar: async (pedir, expect) => {
    await esvaziar(pedir)
    const a = await criar(pedir, { titulo: 'A' })
    const b = await criar(pedir, { titulo: 'B' })
    const c = await criar(pedir, { titulo: 'C', ordem: (a.ordem + b.ordem) / 2 })
    expect(b.ordem).toBeGreaterThan(a.ordem)
    const { corpo } = await pedir(`${BASE}/tarefas?coluna=afazer`)
    expect(corpo.itens.map((t: any) => t.id)).toEqual([a.id, c.id, b.id])
  } },
  { nome: 'corpo invalido lista cada campo', rodar: async (pedir, expect) => {
    const r = await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: { titulo: ' ', descricao: 'x'.repeat(2001), coluna: 'outra', ordem: '1', prioridade: 1, extra: true } })
    problema(expect, r, 422, 'campos-invalidos')
    expect(r.corpo.campos.map((c: any) => c.campo).sort()).toEqual(['coluna', 'descricao', 'extra', 'ordem', 'prioridade', 'titulo'])
    for (const c of r.corpo.campos) expect(c.mensagem.length).toBeGreaterThan(3)
  } },
  { nome: 'respeita os limites do titulo', rodar: async (pedir, expect) => {
    expect((await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: { titulo: 'x'.repeat(121) } })).status).toBe(422)
    expect((await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: { titulo: 'x'.repeat(120), descricao: 'é'.repeat(2000) } })).status).toBe(201)
    expect((await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: {} })).corpo.campos[0].campo).toBe('titulo')
    expect((await pedir(`${BASE}/tarefas`, { metodo: 'POST', corpo: [1] })).status).toBe(422)
  } },
  { nome: 'recusa json quebrado, tipo errado e corpo grande', rodar: async (pedir, expect) => {
    const post = (cru: string, tipo = 'application/json') => pedir(`${BASE}/tarefas`, { metodo: 'POST', cru, cabecalhos: { 'Content-Type': tipo } })
    problema(expect, await post('{"titulo":'), 400, 'json-invalido')
    problema(expect, await post(''), 400, 'json-invalido')
    problema(expect, await post('{"titulo":"a"}', 'text/plain'), 415, 'tipo-nao-aceito')
    problema(expect, await post(JSON.stringify({ titulo: 'a', descricao: 'x'.repeat(40_000) })), 413, 'corpo-grande')
    problema(expect, await post('{"titulo":"a","ordem":1e999}'), 422, 'campos-invalidos')
  } },
  { nome: 'altera so o que foi enviado e sobe a versao', rodar: async (pedir, expect) => {
    const t = await criar(pedir, { titulo: 'Antes', descricao: 'fica', prioridade: 'alta' })
    const r = await alterar(pedir, t.id, 1, { titulo: 'Depois' })
    expect(r.status).toBe(200)
    expect(r.cabecalhos.etag).toBe('"2"')
    expect(r.corpo).toMatchObject({ id: t.id, titulo: 'Depois', descricao: 'fica', prioridade: 'alta', versao: 2, criadaEm: t.criadaEm, ordem: t.ordem })
  } },
  { nome: 'mudar de coluna sem ordem poe no fim dela', rodar: async (pedir, expect) => {
    await esvaziar(pedir)
    const a = await criar(pedir, { titulo: 'A', coluna: 'feito', ordem: 9000 })
    const b = await criar(pedir, { titulo: 'B' })
    const r = await alterar(pedir, b.id, 1, { coluna: 'feito' })
    expect(r.corpo.ordem).toBeGreaterThan(a.ordem)
  } },
  { nome: 'conflito de versao devolve 412 com a tarefa atual e nada muda', rodar: async (pedir, expect) => {
    const t = await criar(pedir, { titulo: 'Original' })
    await alterar(pedir, t.id, 1, { titulo: 'Da outra aba' })
    const r = await alterar(pedir, t.id, 1, { titulo: 'Minha' })
    problema(expect, r, 412, 'conflito')
    expect(r.corpo.atual).toMatchObject({ titulo: 'Da outra aba', versao: 2 })
    expect(r.cabecalhos.etag).toBe('"2"')
    problema(expect, await pedir(`${BASE}/tarefas/${t.id}`, { metodo: 'DELETE', cabecalhos: { 'If-Match': '"1"' } }), 412, 'conflito')
    expect((await pedir(`${BASE}/tarefas/${t.id}`)).corpo.titulo).toBe('Da outra aba')
  } },
  { nome: 'exige If-Match valido em PATCH e DELETE', rodar: async (pedir, expect) => {
    const t = await criar(pedir, { titulo: 'A' })
    problema(expect, await alterar(pedir, t.id, null, { titulo: 'B' }), 428, 'falta-if-match')
    problema(expect, await pedir(`${BASE}/tarefas/${t.id}`, { metodo: 'DELETE' }), 428, 'falta-if-match')
    problema(expect, await alterar(pedir, t.id, 'um', { titulo: 'B' }), 400, 'if-match-invalido')
    problema(expect, await alterar(pedir, t.id, 'W/"1"', { titulo: 'B' }), 412, 'conflito')
    expect((await alterar(pedir, t.id, '"7", "1"', { titulo: 'B' })).status).toBe(200)
    expect((await alterar(pedir, t.id, '*', { titulo: 'C' })).status).toBe(200)
  } },
  { nome: 'alteracao vazia ou invalida e recusada', rodar: async (pedir, expect) => {
    const t = await criar(pedir, { titulo: 'A' })
    problema(expect, await alterar(pedir, t.id, 1, {}), 422, 'campos-invalidos')
    problema(expect, await alterar(pedir, t.id, 1, { versao: 9 }), 422, 'campos-invalidos')
    problema(expect, await alterar(pedir, t.id, 1, { titulo: null }), 422, 'campos-invalidos')
    expect((await pedir(`${BASE}/tarefas/${t.id}`)).corpo).toEqual(t)
  } },
  { nome: 'duas alteracoes ao mesmo tempo: so uma vence', rodar: async (pedir, expect) => {
    const t = await criar(pedir, { titulo: 'A' })
    const rs = await Promise.all(['B', 'C', 'D'].map((titulo) => alterar(pedir, t.id, 1, { titulo })))
    expect(rs.map((r) => r.status).sort()).toEqual([200, 412, 412])
  } },
  { nome: 'exclui uma vez', rodar: async (pedir, expect) => {
    const t = await criar(pedir, { titulo: 'A' })
    const del = () => pedir(`${BASE}/tarefas/${t.id}`, { metodo: 'DELETE', cabecalhos: { 'If-Match': '"1"' } })
    const r = await del()
    expect(r.status).toBe(204)
    expect(r.corpo).toBe(null)
    problema(expect, await del(), 404, 'nao-encontrada')
  } },
  { nome: 'id inexistente e id malformado', rodar: async (pedir, expect) => {
    problema(expect, await pedir(`${BASE}/tarefas/${NINGUEM}`), 404, 'nao-encontrada')
    problema(expect, await alterar(pedir, NINGUEM, 1, { titulo: 'x' }), 404, 'nao-encontrada')
    problema(expect, await pedir(`${BASE}/tarefas/abc`), 400, 'parametros-invalidos')
  } },
  { nome: 'filtra por coluna e por texto sem acento nem caixa', rodar: async (pedir, expect) => {
    await esvaziar(pedir)
    await criar(pedir, { titulo: 'Configuração inicial' })
    await criar(pedir, { titulo: 'Outra', descricao: 'ver CONFIGURACAO', coluna: 'feito' })
    await criar(pedir, { titulo: 'Nada' })
    expect((await pedir(`${BASE}/tarefas?q=configuracao`)).corpo).toMatchObject({ total: 2 })
    expect((await pedir(`${BASE}/tarefas?q=configura%C3%A7%C3%A3o&coluna=feito`)).corpo.itens.map((t: any) => t.titulo)).toEqual(['Outra'])
    expect((await pedir(`${BASE}/tarefas?q=zzz`)).corpo).toEqual({ itens: [], proximo: null, total: 0 })
  } },
  { nome: 'pagina sem repetir nem pular, mesmo com exclusao no meio', rodar: async (pedir, expect) => {
    await esvaziar(pedir)
    const ids: string[] = []
    for (let i = 0; i < 7; i++) ids.push((await criar(pedir, { titulo: `T${i}`, coluna: i < 4 ? 'afazer' : 'fazendo', ordem: i < 2 ? 1 : i })).id)
    const p1 = (await pedir(`${BASE}/tarefas?limite=3`)).corpo
    expect(p1.itens).toHaveLength(3)
    expect(p1.total).toBe(7)
    await pedir(`${BASE}/tarefas/${p1.itens[2].id}`, { metodo: 'DELETE', cabecalhos: { 'If-Match': '*' } })
    const p2 = (await pedir(`${BASE}/tarefas?limite=3&cursor=${encodeURIComponent(p1.proximo)}`)).corpo
    const p3 = (await pedir(`${BASE}/tarefas?limite=3&cursor=${encodeURIComponent(p2.proximo)}`)).corpo
    expect(p3.proximo).toBe(null)
    expect([...p1.itens, ...p2.itens, ...p3.itens].map((t: any) => t.id).sort()).toEqual([...ids].sort())
  } },
  { nome: 'parametros de consulta invalidos', rodar: async (pedir, expect) => {
    for (const q of ['cursor=@@', 'cursor=e30', 'coluna=x', 'limite=0', 'limite=101', 'limite=dez', 'limite=', `q=${'a'.repeat(101)}`, 'xyz=1', 'coluna=feito&coluna=afazer'])
      problema(expect, await pedir(`${BASE}/tarefas?${q}`), 400, 'parametros-invalidos')
  } },
  { nome: 'repor exemplo troca todos os dados', rodar: async (pedir, expect) => {
    const extra = await criar(pedir, { titulo: 'Some' })
    const r = await pedir(`${BASE}/tarefas/exemplo`, { metodo: 'POST' })
    expect(r.status).toBe(200)
    expect(r.corpo.itens.length).toBeGreaterThan(4)
    expect(new Set(r.corpo.itens.map((t: any) => t.coluna)).size).toBe(3)
    expect((await pedir(`${BASE}/tarefas/${extra.id}`)).status).toBe(404)
    expect((await pedir(`${BASE}/tarefas?limite=100`)).corpo.itens).toEqual(r.corpo.itens)
  } },
  { nome: 'rota e metodo desconhecidos', rodar: async (pedir, expect) => {
    problema(expect, await pedir(`${BASE}/nada`), 404, 'rota-desconhecida')
    const r = await pedir(`${BASE}/tarefas`, { metodo: 'PUT', corpo: {} })
    problema(expect, r, 405, 'metodo-nao-aceito')
    expect(r.cabecalhos.allow).toBe('GET, HEAD, POST')
  } },
  { nome: 'mensagens seguem o Accept-Language', rodar: async (pedir, expect) => {
    const pt = await pedir(`${BASE}/tarefas/${NINGUEM}`, { cabecalhos: { 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' } })
    const en = await pedir(`${BASE}/tarefas/${NINGUEM}`, { cabecalhos: { 'Accept-Language': 'en-US,en;q=0.9' } })
    expect(pt.corpo.title).toBe('Tarefa não encontrada')
    expect(en.corpo.title).toBe('Task not found')
    expect(en.cabecalhos['content-language']).toBe('en')
  } },
  { nome: 'cabecalhos de seguranca em sucesso e em erro', rodar: async (pedir, expect) => {
    for (const c of ['saude', 'nada', 'tarefas/abc']) {
      const { cabecalhos: h } = await pedir(`${BASE}/${c}`)
      expect(h['x-content-type-options']).toBe('nosniff')
      expect(h['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'")
      expect(h['cross-origin-resource-policy']).toBe('same-origin')
      expect(h['cache-control']).toBe('no-cache')
      expect(h['x-frame-options']).toBe('DENY')
    }
  } },
  { nome: 'openapi descreve a api', rodar: async (pedir, expect) => {
    const { corpo } = await pedir(`${BASE}/openapi.json`)
    expect(corpo.openapi).toBe('3.1.0')
    expect(corpo.components.schemas.Tarefa.properties.titulo).toMatchObject({ maxLength: 120, minLength: 1 })
  } },
]
