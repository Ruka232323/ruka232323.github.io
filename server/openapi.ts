import { z } from 'zod'
import { statusErro, textoErro, type CodigoErro } from './erros'
import { COLUNAS, corpos, esquemas, type Idioma } from './esquemas'

/** Recorte de JSON Schema que esta API usa e o console sabe mostrar. */
export interface Esquema {
  $ref?: string; type?: string | string[]; description?: string; enum?: string[]; const?: unknown; format?: string; default?: unknown
  minLength?: number; maxLength?: number; minimum?: number; maximum?: number
  properties?: Record<string, Esquema>; required?: string[]; items?: Esquema
}
export interface Parametro { name: string; in: 'path' | 'query' | 'header'; required: boolean; description: string; schema: Esquema }
export interface Exemplo { summary: string; value: unknown }
export interface Operacao {
  operationId: string; summary: string; description: string; parameters?: Parametro[]
  requestBody?: { required: true; content: { 'application/json': { schema: Esquema; examples: Record<string, Exemplo> } } }
  responses: Record<string, { description: string; content?: Record<string, { schema: Esquema }>; headers?: Record<string, { description: string; schema: Esquema }> }>
}
export type Metodo = 'get' | 'post' | 'patch' | 'delete'
export interface Documento {
  openapi: string; info: { title: string; version: string; description: string }; servers: { url: string }[]
  paths: Record<string, Partial<Record<Metodo, Operacao>>>; components: { schemas: Record<string, Esquema> }
}

const uri = (id: string) => `#/components/schemas/${id}`
const ref = (nome: keyof typeof esquemas | keyof typeof corpos): Esquema => ({ $ref: uri(nome) })

function converter(grupo: Record<string, z.ZodType>, io: 'input' | 'output') {
  const registro = z.registry<{ id: string }>()
  for (const [id, esquema] of Object.entries(grupo)) registro.add(esquema, { id })
  const { schemas } = z.toJSONSchema(registro, { uri, io })
  return Object.entries(schemas).map(([nome, esquema]) => {
    const { $schema: _s, $id: _i, ...resto } = esquema
    return [nome, resto as Esquema] as const
  })
}

const descricoes: Record<Idioma, Record<string, string>> = {
  pt: {
    id: 'Identificador UUID. Ao criar, é opcional: envie o seu para poder repetir o pedido sem duplicar.',
    titulo: 'O que precisa ser feito.', descricao: 'Detalhes em texto simples.', coluna: 'Etapa em que a tarefa está.',
    ordem: 'Posição na coluna, em ordem crescente. Para inserir entre duas tarefas, use um número entre as duas. Sem ela, a tarefa vai para o fim.',
    prioridade: 'Importância da tarefa.', criadaEm: 'Quando foi criada, em UTC.', atualizadaEm: 'Última mudança, em UTC.',
    versao: 'Sobe a cada mudança. É o valor do ETag e do If-Match.', itens: 'Tarefas desta página.', proximo: 'Cursor da próxima página, ou null na última.',
    total: 'Quantas tarefas atendem aos filtros.', campos: 'O que corrigir, campo a campo.', atual: 'Em conflito, a tarefa como está agora.',
  },
  en: {
    id: 'UUID identifier. Optional when creating: send your own so a repeated request cannot create a duplicate.',
    titulo: 'What needs to be done.', descricao: 'Details in plain text.', coluna: 'The stage the task is in.',
    ordem: 'Position in the column, ascending. To insert between two tasks, use a number between theirs. Without it, the task goes to the end.',
    prioridade: 'How important the task is.', criadaEm: 'When it was created, in UTC.', atualizadaEm: 'Last change, in UTC.',
    versao: 'Goes up on every change. It is the ETag and If-Match value.', itens: 'Tasks on this page.', proximo: 'Cursor for the next page, or null on the last one.',
    total: 'How many tasks match the filters.', campos: 'What to fix, field by field.', atual: 'On conflict, the task as it is now.',
  },
}

export function criarOpenapi(idioma: Idioma): Documento {
  const t = (pt: string, en: string) => (idioma === 'en' ? en : pt)

  const schemas: Record<string, Esquema> = Object.fromEntries([...converter(esquemas, 'output'), ...converter(corpos, 'input')])
  for (const esquema of Object.values(schemas)) {
    for (const [campo, prop] of Object.entries(esquema.properties ?? {})) {
      const texto = descricoes[idioma][campo]
      if (texto) prop.description = texto
    }
  }

  const ok = (description: string, nome: keyof typeof esquemas, comEtag = false) => ({
    description, content: { 'application/json': { schema: ref(nome) } },
    ...(comEtag && { headers: { ETag: { description: t('Versão da tarefa.', 'Task version.'), schema: { type: 'string' } } } }),
  })
  const erros = (...codigos: CodigoErro[]) => {
    const porStatus: Record<string, string[]> = {}
    for (const c of codigos) (porStatus[statusErro(c)] ??= []).push(textoErro(c, idioma).title)
    return Object.fromEntries(Object.entries(porStatus).map(([s, titulos]) => [s, { description: titulos.join('; '), content: { 'application/problem+json': { schema: ref('Problema') } } }]))
  }
  const id: Parametro = { name: 'id', in: 'path', required: true, description: t('Id da tarefa.', 'Task id.'), schema: { type: 'string', format: 'uuid' } }
  const ifMatch: Parametro = { name: 'If-Match', in: 'header', required: true, description: t('Versão que você leu, entre aspas. Exemplo: "1".', 'The version you read, in quotes. Example: "1".'), schema: { type: 'string' } }
  const corpo = (nome: keyof typeof corpos, examples: Record<string, Exemplo>) => ({ required: true as const, content: { 'application/json': { schema: ref(nome), examples } } })
  const invalido = t('Com erros, para ver a resposta 422', 'With mistakes, to see the 422 response')

  return {
    openapi: '3.1.0',
    info: {
      title: t('API do portfólio', 'Portfolio API'), version: '1.0.0',
      description: t('Tarefas do Quadro. A mesma aplicação roda em Node e em um Service Worker.', 'Tasks for the Board. The same application runs on Node and inside a Service Worker.'),
    },
    servers: [{ url: '/api/v1' }],
    paths: {
      '/saude': { get: {
        operationId: 'saude', summary: t('Ver se está no ar', 'Check that it is up'),
        description: t('Responde sem tocar nos dados.', 'Answers without touching any data.'),
        responses: { 200: ok(t('No ar', 'Up'), 'Saude') },
      } },
      '/tarefas': {
        get: {
          operationId: 'listarTarefas', summary: t('Listar tarefas', 'List tasks'),
          description: t('Ordenadas por coluna e posição. Se vier um valor em "proximo", envie-o em "cursor" para ler a página seguinte.', 'Sorted by column and position. If "proximo" has a value, send it as "cursor" to read the next page.'),
          parameters: [
            { name: 'coluna', in: 'query', required: false, description: t('Só esta coluna.', 'Only this column.'), schema: { type: 'string', enum: [...COLUNAS] } },
            { name: 'q', in: 'query', required: false, description: t('Texto no título ou na descrição, sem diferenciar acentos.', 'Text in the title or description, ignoring accents.'), schema: { type: 'string', maxLength: 100 } },
            { name: 'limite', in: 'query', required: false, description: t('Tarefas por página.', 'Tasks per page.'), schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
            { name: 'cursor', in: 'query', required: false, description: t('Valor "proximo" da página anterior.', 'The "proximo" value from the previous page.'), schema: { type: 'string', maxLength: 200 } },
          ],
          responses: { 200: ok(t('Uma página de tarefas', 'A page of tasks'), 'Pagina'), ...erros('parametros-invalidos') },
        },
        post: {
          operationId: 'criarTarefa', summary: t('Criar tarefa', 'Create a task'),
          description: t('Só o título é obrigatório.', 'Only the title is required.'),
          requestBody: corpo('NovaTarefa', {
            simples: { summary: t('Só o título', 'Title only'), value: { titulo: t('Escrever o relatório', 'Write the report') } },
            completa: { summary: t('Todos os campos', 'Every field'), value: { titulo: t('Revisar a proposta', 'Review the proposal'), descricao: t('Conferir prazos e valores.', 'Check dates and amounts.'), coluna: 'fazendo', prioridade: 'alta', ordem: 512 } },
            invalido: { summary: invalido, value: { titulo: '', coluna: 'arquivo', prioridade: 'urgente' } },
          }),
          responses: { 201: ok(t('Tarefa criada', 'Task created'), 'Tarefa', true), ...erros('json-invalido', 'outra-origem', 'id-repetido', 'limite-de-tarefas', 'corpo-grande', 'tipo-nao-aceito', 'campos-invalidos') },
        },
      },
      '/tarefas/{id}': {
        get: {
          operationId: 'lerTarefa', summary: t('Ler uma tarefa', 'Read a task'),
          description: t('O cabeçalho ETag traz a versão que PATCH e DELETE pedem.', 'The ETag header carries the version that PATCH and DELETE ask for.'),
          parameters: [id],
          responses: { 200: ok(t('A tarefa', 'The task'), 'Tarefa', true), 304: { description: t('Não mudou desde a versão em If-None-Match', 'Unchanged since the If-None-Match version') }, ...erros('parametros-invalidos', 'nao-encontrada') },
        },
        patch: {
          operationId: 'alterarTarefa', summary: t('Alterar uma tarefa', 'Change a task'),
          description: t('Envie só os campos que mudam. Se outra pessoa ou aba mudou a tarefa antes, a resposta é 412 e nada é gravado.', 'Send only the fields that change. If someone or another tab changed the task first, the response is 412 and nothing is saved.'),
          parameters: [id, ifMatch],
          requestBody: corpo('MudancaTarefa', {
            mover: { summary: t('Mover para Feito', 'Move to Done'), value: { coluna: 'feito' } },
            editar: { summary: t('Mudar título e prioridade', 'Change title and priority'), value: { titulo: t('Título novo', 'New title'), prioridade: 'alta' } },
            invalido: { summary: invalido, value: { titulo: '', versao: 9 } },
          }),
          responses: { 200: ok(t('Tarefa alterada', 'Task changed'), 'Tarefa', true), ...erros('parametros-invalidos', 'if-match-invalido', 'json-invalido', 'outra-origem', 'nao-encontrada', 'conflito', 'corpo-grande', 'tipo-nao-aceito', 'campos-invalidos', 'falta-if-match') },
        },
        delete: {
          operationId: 'excluirTarefa', summary: t('Excluir uma tarefa', 'Delete a task'),
          description: t('A API não guarda cópia do que foi excluído.', 'The API keeps no copy of what was deleted.'),
          parameters: [id, ifMatch],
          responses: { 204: { description: t('Excluída', 'Deleted') }, ...erros('parametros-invalidos', 'if-match-invalido', 'outra-origem', 'nao-encontrada', 'conflito', 'falta-if-match') },
        },
      },
      '/tarefas/exemplo': { post: {
        operationId: 'reporExemplo', summary: t('Repor os dados de exemplo', 'Restore the sample data'),
        description: t('Apaga todas as tarefas e grava as de exemplo no lugar.', 'Deletes every task and saves the sample ones instead.'),
        responses: { 200: ok(t('As tarefas de exemplo', 'The sample tasks'), 'Pagina'), ...erros('outra-origem') },
      } },
      '/openapi.json': { get: {
        operationId: 'openapi', summary: t('Ler esta documentação', 'Read this documentation'),
        description: t('OpenAPI 3.1. Responde em português ou inglês conforme o Accept-Language.', 'OpenAPI 3.1. Answers in Portuguese or English depending on Accept-Language.'),
        responses: { 200: { description: t('O documento', 'The document'), content: { 'application/json': { schema: { type: 'object' } } } } },
      } },
    },
    components: { schemas },
  }
}
