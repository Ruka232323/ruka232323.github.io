import { describe, expect, it } from 'vitest'
import { criarApp } from '../../server/app'
import { memoria } from '../../server/repo'
import { exemplos } from '../../server/exemplo'
import { esquemas, corpos } from '../../server/esquemas'
import { criarOpenapi } from '../../server/openapi'

const doc = criarOpenapi('pt')
const metodos = ['get', 'post', 'patch', 'delete'] as const
const operacoes = Object.entries(doc.paths).flatMap(([caminho, item]) => metodos.flatMap((m) => (item[m] ? [{ caminho, metodo: m, op: item[m] }] : [])))

describe('openapi', () => {
  it('documenta exatamente as rotas registradas', () => {
    const app = criarApp(memoria([]))
    const reais = app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${r.path.replace(/:(\w+)/g, '{$1}')}`)
    const doDoc = operacoes.map((o) => `${o.metodo.toUpperCase()} ${doc.servers[0]!.url}${o.caminho}`)
    expect(doDoc.sort()).toEqual([...new Set(reais)].sort())
  })
  it('toda referência existe e nenhum $id sobra', () => {
    const refs = [...JSON.stringify(doc).matchAll(/"\$ref":"#\/components\/schemas\/(\w+)"/g)].map((m) => m[1]!)
    expect(refs.length).toBeGreaterThan(5)
    for (const r of refs) expect(doc.components.schemas).toHaveProperty(r)
    expect(JSON.stringify(doc)).not.toContain('"$id"')
  })
  it('exemplos marcados como válidos passam no schema e os inválidos não', () => {
    let vistos = 0
    for (const { op } of operacoes) {
      const conteudo = op.requestBody?.content['application/json']
      if (!conteudo) continue
      const nome = conteudo.schema.$ref!.split('/').pop() as keyof typeof corpos
      for (const [chave, ex] of Object.entries(conteudo.examples)) {
        vistos++
        expect(corpos[nome].safeParse(ex.value).success, chave).toBe(!chave.startsWith('invalido'))
      }
    }
    expect(vistos).toBeGreaterThan(3)
  })
  it('respostas reais obedecem aos schemas', async () => {
    const app = criarApp(memoria(exemplos('en')))
    const lista = await (await app.request('/api/v1/tarefas')).json()
    expect(esquemas.Pagina.safeParse(lista).success).toBe(true)
    expect(esquemas.Problema.safeParse(await (await app.request('/api/v1/x')).json()).success).toBe(true)
    expect(esquemas.Saude.safeParse(await (await app.request('/api/v1/saude')).json()).success).toBe(true)
  })
  it('campos com padrão não são obrigatórios ao criar', () => {
    expect(doc.components.schemas.NovaTarefa!.required).toEqual(['titulo'])
    expect(doc.components.schemas.MudancaTarefa!.required ?? []).toEqual([])
  })
  it('existe em inglês', () => {
    expect(criarOpenapi('en').paths['/tarefas']!.get!.summary).toBe('List tasks')
  })
})
