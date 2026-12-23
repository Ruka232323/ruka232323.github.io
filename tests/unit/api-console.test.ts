import { describe, expect, it } from 'vitest'
import { criarOpenapi } from '../../server/openapi'
import { comoCurl, descreverTipo, listarOperacoes, montarRequisicao, pintar, resolver } from '../../src/projects/api/requisicao'

const doc = criarOpenapi('pt')
const ops = listarOperacoes(doc)
const op = (id: string) => ops.find((o) => o.op.operationId === id)!

describe('console', () => {
  it('lista todas as operações com o caminho completo', () => {
    expect(ops).toHaveLength(8)
    expect(op('lerTarefa')).toMatchObject({ metodo: 'GET', caminho: '/api/v1/tarefas/{id}' })
  })
  it('monta endereço, consulta e cabeçalhos, sem mandar o que está vazio', () => {
    expect(montarRequisicao(op('listarTarefas'), { q: 'olá & cia', coluna: '', limite: '2' }, '', 'pt')).toEqual({ url: '/api/v1/tarefas?q=ol%C3%A1+%26+cia&limite=2', cabecalhos: { 'Accept-Language': 'pt' }, corpo: undefined })
    expect(montarRequisicao(op('alterarTarefa'), { id: 'a/b', 'If-Match': '"1"' }, '{}', 'en')).toEqual({
      url: '/api/v1/tarefas/a%2Fb', cabecalhos: { 'Accept-Language': 'en', 'If-Match': '"1"', 'Content-Type': 'application/json' }, corpo: '{}',
    })
    expect(montarRequisicao(op('excluirTarefa'), { id: 'x' }, '', 'pt').cabecalhos).not.toHaveProperty('If-Match')
  })
  it('descreve tipos em linguagem comum', () => {
    const nova = resolver(doc, { $ref: '#/components/schemas/NovaTarefa' }).properties!
    expect(descreverTipo(nova.titulo!, 'pt')).toBe('texto, de 1 a 120 caracteres')
    expect(descreverTipo(nova.descricao!, 'en')).toBe('text, up to 2000 characters, "" by default')
    expect(descreverTipo(nova.coluna!, 'pt')).toBe('afazer, fazendo ou feito, "afazer" por padrão')
    expect(descreverTipo({ type: 'integer', minimum: 1, maximum: 100, default: 50 }, 'pt')).toBe('inteiro, de 1 a 100, 50 por padrão')
    const pagina = resolver(doc, { $ref: '#/components/schemas/Pagina' }).properties!
    expect(descreverTipo(pagina.itens!, 'pt')).toBe('lista de Tarefa')
    expect(descreverTipo(pagina.proximo!, 'pt')).toBe('texto ou null')
  })
  it('gera curl com aspas seguras', () => {
    expect(comoCurl('POST', 'http://127.0.0.1:8787', { url: '/x', cabecalhos: { A: 'b' }, corpo: `{"t":"d'água"}` }))
      .toBe(`curl -X POST 'http://127.0.0.1:8787/x' \\\n  -H 'A: b' \\\n  -d '{"t":"d'\\''água"}'`)
  })
  it('separa o JSON em partes sem perder texto', () => {
    const texto = JSON.stringify({ a: 'x: "1"', b: [1, -2.5, null, true] }, null, 2)
    const partes = pintar(texto)
    expect(partes.map((p) => p.texto).join('')).toBe(texto)
    expect(partes.filter((p) => p.tipo === 'chave').map((p) => p.texto)).toEqual(['"a"', '"b"'])
    expect(partes.filter((p) => p.tipo === 'texto').map((p) => p.texto)).toEqual(['"x: \\"1\\""'])
    expect(partes.filter((p) => p.tipo === 'valor').map((p) => p.texto)).toEqual(['1', '-2.5', 'null', 'true'])
  })
})

it('números grandes ficam legíveis', () => {
  expect(descreverTipo({ type: 'number', minimum: -1e9, maximum: 1e9 }, 'pt')).toBe('número, de -1.000.000.000 a 1.000.000.000')
})
