import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarApp } from '../../server/app'
import { memoria } from '../../server/repo'
import { exemplos } from '../../server/exemplo'
import { api, ErroApi, chamar, escolherTransporte } from '../../src/lib/api'

let app: ReturnType<typeof criarApp>
beforeEach(() => {
  app = criarApp(memoria(exemplos('pt')))
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => app.request(url, init))
})
afterEach(() => { vi.unstubAllGlobals() })
const erroDe = (p: Promise<unknown>) => p.then(() => { throw new Error('devia falhar') }, (e: ErroApi) => e)

describe('cliente', () => {
  it('junta todas as páginas', async () => {
    for (let i = 0; i < 120; i++) await api('pt').criar({ titulo: `T${i}` })
    expect(await api('pt').listarTudo()).toHaveLength(127)
  })
  it('cria, altera e exclui com a versão certa', async () => {
    const t = await api('pt').criar({ titulo: 'A' })
    const u = await api('pt').alterar(t.id, t.versao, { coluna: 'feito' })
    expect(u).toMatchObject({ coluna: 'feito', versao: 2 })
    await api('pt').excluir(u.id, u.versao)
    expect((await erroDe(api('pt').excluir(u.id, u.versao))).codigo).toBe('nao-encontrada')
  })
  it('conflito traz a tarefa atual e texto no idioma pedido', async () => {
    const t = await api('en').criar({ titulo: 'A' })
    await api('en').alterar(t.id, 1, { titulo: 'B' })
    const e = await erroDe(api('en').alterar(t.id, 1, { titulo: 'C' }))
    expect(e).toBeInstanceOf(ErroApi)
    expect(e).toMatchObject({ codigo: 'conflito', status: 412, titulo: 'The task has changed' })
    expect(e.problema?.atual?.titulo).toBe('B')
  })
  it('distingue rede caída de resposta que não é da API', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    expect((await erroDe(api('pt').listarTudo())).codigo).toBe('rede')
    vi.stubGlobal('fetch', async () => new Response('<h1>404</h1>', { status: 404, headers: { 'Content-Type': 'text/html' } }))
    expect((await erroDe(api('pt').listarTudo())).codigo).toBe('resposta')
  })
  it('chamar devolve a resposta crua, com tempo e cabeçalhos', async () => {
    const r = await chamar('GET', '/api/v1/saude', {})
    expect(r.status).toBe(200)
    expect(r.ms).toBeGreaterThanOrEqual(0)
    expect(r.cabecalhos.find(([k]) => k === 'content-type')?.[1]).toContain('application/json')
    expect(JSON.parse(r.texto).estado).toBe('ok')
  })
})

describe('escolha de quem atende a API', () => {
  const container = (extra: object) => Object.assign(new EventTarget(), { controller: null, register: async () => ({ active: null }) }, extra) as unknown as ServiceWorkerContainer
  it('sem Service Worker, a própria página atende', async () => {
    expect(await escolherTransporte(undefined)).toBe('pagina')
  })
  it('registro recusado, a própria página atende', async () => {
    expect(await escolherTransporte(container({ register: () => Promise.reject(new DOMException('x', 'SecurityError')) }))).toBe('pagina')
  })
  it('página já controlada usa o worker e pede para guardar as páginas', async () => {
    const postMessage = vi.fn()
    expect(await escolherTransporte(container({ controller: { postMessage } }))).toBe('sw')
    expect(postMessage).toHaveBeenCalledWith({ tipo: 'guardar' })
  })
  it('primeira visita espera o worker assumir', async () => {
    const c = container({})
    const p = escolherTransporte(c)
    setTimeout(() => { Object.assign(c, { controller: { postMessage() {} } }); c.dispatchEvent(new Event('controllerchange')) }, 20)
    expect(await p).toBe('sw')
  })
  it('se o worker nunca assume, desiste no prazo', async () => {
    const active = { postMessage: vi.fn() }
    expect(await escolherTransporte(container({ register: async () => ({ active }) }), 60)).toBe('pagina')
    expect(active.postMessage).toHaveBeenCalledWith({ tipo: 'assumir' })
  })
})
