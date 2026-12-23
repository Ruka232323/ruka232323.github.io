import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { criarApp } from '../../server/app'
import { memoria } from '../../server/repo'
import { exemplos } from '../../server/exemplo'
import { api } from '../../src/lib/api'
import { criarLoja, type Loja } from '../../src/projects/quadro/loja'

let app: ReturnType<typeof criarApp>
let loja: Loja
const outraAba = api('pt')
beforeEach(async () => {
  app = criarApp(memoria(exemplos('pt')))
  ligar()
  loja = criarLoja(() => api('pt'), async () => {})
  await loja.carregar()
})
afterEach(() => { vi.unstubAllGlobals() })
const ligar = () => vi.stubGlobal('fetch', async (u: string, i: RequestInit) => app.request(u, i))
const derrubar = () => vi.stubGlobal('fetch', async () => { throw new TypeError('rede') })
const servidor = async () => (await outraAba.listarTudo())
const ver = (id: string) => loja.ver().tarefas.find((t) => t.id === id)

it('carrega as tarefas em ordem', () => {
  expect(loja.ver()).toMatchObject({ fase: 'pronto', gravando: false })
  expect(loja.ver().tarefas).toHaveLength(7)
})

it('falha ao carregar vira erro e pode ser repetida', async () => {
  derrubar()
  const l = criarLoja(() => api('pt'), async () => {})
  await l.carregar()
  expect(l.ver()).toMatchObject({ fase: 'erro', erro: { codigo: 'rede' } })
  ligar()
  await l.carregar()
  expect(l.ver().fase).toBe('pronto')
})

it('criar aparece na hora e fica igual ao servidor', async () => {
  loja.criar({ titulo: 'Nova', coluna: 'fazendo', descricao: '', prioridade: 'alta' })
  expect(loja.ver().gravando).toBe(true)
  const minha = loja.ver().tarefas.filter((t) => t.coluna === 'fazendo').at(-1)!
  expect(minha.titulo).toBe('Nova')
  await loja.quieta()
  expect(loja.ver().gravando).toBe(false)
  expect(loja.ver().tarefas).toEqual(await servidor())
})

it('mudanças seguidas na mesma tarefa usam a versão certa', async () => {
  const [a] = loja.ver().tarefas
  loja.alterar(a!.id, { titulo: '1' })
  loja.alterar(a!.id, { titulo: '2' })
  loja.alterar(a!.id, { prioridade: 'baixa' })
  expect(ver(a!.id)).toMatchObject({ titulo: '2', prioridade: 'baixa' })
  await loja.quieta()
  expect(loja.ver().aviso).toBeNull()
  expect((await servidor()).find((t) => t.id === a!.id)).toMatchObject({ titulo: '2', prioridade: 'baixa', versao: 4 })
})

it('alterar logo após criar funciona', async () => {
  const id = loja.criar({ titulo: 'Nova' })
  loja.alterar(id, { titulo: 'Nova 2' })
  await loja.quieta()
  expect(loja.ver().aviso).toBeNull()
  expect((await servidor()).find((t) => t.id === id)?.titulo).toBe('Nova 2')
})

it('falha de rede volta atrás, avisa e permite repetir', async () => {
  const [a] = loja.ver().tarefas
  derrubar()
  loja.alterar(a!.id, { titulo: 'Perdida' })
  expect(ver(a!.id)!.titulo).toBe('Perdida')
  await loja.quieta()
  expect(ver(a!.id)!.titulo).toBe(a!.titulo)
  expect(loja.ver().aviso).toMatchObject({ tipo: 'falhou' })
  ligar()
  loja.ver().aviso!.repetir!()
  await loja.quieta()
  expect(ver(a!.id)!.titulo).toBe('Perdida')
  expect(loja.ver().aviso).toBeNull()
})

it('conflito mostra a versão da outra aba e guarda o rascunho', async () => {
  const [a] = loja.ver().tarefas
  await outraAba.alterar(a!.id, 1, { titulo: 'Da outra aba' })
  loja.alterar(a!.id, { titulo: 'Minha' })
  await loja.quieta()
  expect(ver(a!.id)).toMatchObject({ titulo: 'Da outra aba', versao: 2 })
  expect(loja.ver().aviso).toMatchObject({ tipo: 'conflito', rascunho: { id: a!.id, mudanca: { titulo: 'Minha' } } })
})

it('edição aberta antes da recarga ainda conflita', async () => {
  const [a] = loja.ver().tarefas
  await outraAba.alterar(a!.id, 1, { titulo: 'Da outra aba' })
  await loja.recarregar()
  expect(ver(a!.id)!.titulo).toBe('Da outra aba')
  loja.alterar(a!.id, { titulo: 'Minha' }, 1)
  await loja.quieta()
  expect(loja.ver().aviso?.tipo).toBe('conflito')
  expect((await servidor()).find((t) => t.id === a!.id)!.titulo).toBe('Da outra aba')
})

it('mover em conflito não oferece rascunho', async () => {
  const [a] = loja.ver().tarefas
  await outraAba.alterar(a!.id, 1, { titulo: 'X' })
  loja.mover(a!.id, { coluna: 'feito', antesDe: null })
  await loja.quieta()
  expect(loja.ver().aviso).toMatchObject({ tipo: 'conflito' })
  expect(loja.ver().aviso!.rascunho).toBeUndefined()
  expect(ver(a!.id)!.coluna).toBe('afazer')
})

it('alterar tarefa excluída em outra aba a remove e avisa', async () => {
  const [a] = loja.ver().tarefas
  await outraAba.excluir(a!.id, 1)
  loja.alterar(a!.id, { titulo: 'Minha' })
  await loja.quieta()
  expect(ver(a!.id)).toBeUndefined()
  expect(loja.ver().aviso?.tipo).toBe('sumiu')
})

it('excluir e desfazer devolve a tarefa ao mesmo lugar', async () => {
  const antes = loja.ver().tarefas
  const b = antes[1]!
  loja.excluir(b.id)
  expect(ver(b.id)).toBeUndefined()
  const { aviso } = loja.ver()
  expect(aviso).toMatchObject({ tipo: 'excluida', titulo: b.titulo })
  await aviso!.desfazer!()
  await loja.quieta()
  expect(loja.ver().tarefas.map((t) => t.titulo)).toEqual(antes.map((t) => t.titulo))
  expect(loja.ver().tarefas).toEqual(await servidor())
  expect(loja.ver().aviso).toBeNull()
})

it('exclusão que falha traz a tarefa de volta, e desfazer não a duplica', async () => {
  const [a] = loja.ver().tarefas
  derrubar()
  loja.excluir(a!.id)
  const desfazer = loja.ver().aviso!.desfazer!
  const p = desfazer()
  await loja.quieta()
  ligar()
  await p
  await loja.quieta()
  expect(loja.ver().tarefas.filter((t) => t.titulo === a!.titulo)).toHaveLength(1)
})

it('repor troca tudo', async () => {
  const [a] = loja.ver().tarefas
  loja.excluir(a!.id)
  await loja.repor()
  expect(loja.ver().tarefas).toHaveLength(7)
  expect(loja.ver().tarefas).toEqual(await servidor())
  expect(loja.ver().aviso?.tipo).toBe('reposto')
})

it('trocar de coluna pela edição já mostra a tarefa no fim da outra', async () => {
  const [a] = loja.ver().tarefas
  loja.alterar(a!.id, { coluna: 'feito' })
  expect(loja.ver().tarefas.at(-1)!.id).toBe(a!.id)
  await loja.quieta()
  expect(loja.ver().tarefas).toEqual(await servidor())
  expect(loja.ver().tarefas.at(-1)!.id).toBe(a!.id)
})
