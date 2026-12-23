import { afterAll, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { criarApp } from '../../server/app'
import { contrato, type Pedir } from '../../server/contrato'
import { exemplos } from '../../server/exemplo'
import { memoria, type Repositorio } from '../../server/repo'
import { arquivo } from '../../server/repo-arquivo'

const pasta = await mkdtemp(join(tmpdir(), 'api-'))
afterAll(() => rm(pasta, { recursive: true, force: true }))

const cliente = (repo: Repositorio): Pedir => {
  const app = criarApp(repo)
  return async (caminho, { metodo = 'GET', cabecalhos = {}, corpo, cru } = {}) => {
    const body = cru ?? (corpo === undefined ? undefined : JSON.stringify(corpo))
    const r = await app.request(caminho, { method: metodo, body, headers: { ...(corpo !== undefined && { 'Content-Type': 'application/json' }), ...cabecalhos } })
    const texto = await r.text()
    return { status: r.status, cabecalhos: Object.fromEntries(r.headers), corpo: texto ? JSON.parse(texto) : null }
  }
}

describe.each([
  ['memória', () => memoria(exemplos('pt'))],
  ['arquivo', () => arquivo(join(pasta, 'contrato.json'), exemplos('pt'))],
] as const)('contrato: %s', (_, criarRepo) => {
  const pedir = cliente(criarRepo())
  it.each(contrato)('$nome', ({ rodar }) => rodar(pedir, expect))
})

describe('repositório em arquivo', () => {
  it('nasce com os exemplos e guarda entre execuções, inclusive vazio', async () => {
    const f = join(pasta, 'sub', 'a.json')
    const ex = exemplos('pt')
    expect(await arquivo(f, ex).ler()).toEqual(ex)
    await arquivo(f, ex).mudar(() => ({ apagar: ex.map((t) => t.id), valor: 0 }))
    expect(await arquivo(f, ex).ler()).toEqual([])
    expect(await readdir(join(pasta, 'sub'))).toEqual(['a.json'])
  })
  it('não perde escritas simultâneas', async () => {
    const f = join(pasta, 'b.json')
    const pedir = cliente(arquivo(f, []))
    await Promise.all(Array.from({ length: 20 }, (_, i) => pedir('/api/v1/tarefas', { metodo: 'POST', corpo: { titulo: `T${i}` } })))
    const { tarefas } = JSON.parse(await readFile(f, 'utf8'))
    expect(tarefas).toHaveLength(20)
    expect(new Set(tarefas.map((t: { ordem: number }) => t.ordem)).size).toBe(20)
  })
  it('não apaga um arquivo corrompido', async () => {
    const f = join(pasta, 'c.json')
    await writeFile(f, '{"tarefas":[{"id":1}]}')
    await expect(arquivo(f, []).ler()).rejects.toThrow(/c\.json/)
    await expect(arquivo(f, []).mudar(() => ({ valor: 1 }))).rejects.toThrow()
    expect(await readFile(f, 'utf8')).toBe('{"tarefas":[{"id":1}]}')
  })
})

describe('fronteira da app', () => {
  it('recusa escrita vinda de outro site', async () => {
    const pedir = cliente(memoria(exemplos('pt')))
    const r = await pedir('/api/v1/tarefas/exemplo', { metodo: 'POST', cabecalhos: { Origin: 'https://mal.example' } })
    expect(r.status).toBe(403)
    expect(r.corpo.type).toBe('urn:portfolio:erro:outra-origem')
    expect((await pedir('/api/v1/tarefas/exemplo', { metodo: 'POST', cabecalhos: { Origin: 'http://localhost' } })).status).toBe(200)
  })
  it('limita a quantidade de tarefas', async () => {
    const pedir = cliente(memoria([]))
    for (let i = 0; i < 500; i++) await pedir('/api/v1/tarefas', { metodo: 'POST', corpo: { titulo: 'x' } })
    const r = await pedir('/api/v1/tarefas', { metodo: 'POST', corpo: { titulo: 'x' } })
    expect(r.status).toBe(409)
    expect(r.corpo.type).toBe('urn:portfolio:erro:limite-de-tarefas')
  })
  it('responde 304 quando a versão é a mesma', async () => {
    const [t] = exemplos('pt')
    const pedir = cliente(memoria([t!]))
    const r = await pedir(`/api/v1/tarefas/${t!.id}`, { cabecalhos: { 'If-None-Match': 'W/"1"' } })
    expect(r.status).toBe(304)
    expect(r.corpo).toBe(null)
  })
  it('falha de armazenamento vira 500 sem vazar detalhes', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const quebrado: Repositorio = { ler: () => Promise.reject(new Error('segredo')), mudar: () => Promise.reject(new DOMException('cheio', 'QuotaExceededError')) }
    const pedir = cliente(quebrado)
    const r = await pedir('/api/v1/tarefas')
    expect(r.status).toBe(500)
    expect(JSON.stringify(r.corpo)).not.toContain('segredo')
    expect((await pedir('/api/v1/tarefas', { metodo: 'POST', corpo: { titulo: 'a' } })).status).toBe(507)
    erro.mockRestore()
  })
})
