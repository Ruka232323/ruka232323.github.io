import type { z } from 'zod'
import type { Idioma, Tarefa } from './esquemas'

type Bilingue = Record<Idioma, [titulo: string, detalhe: string]>
const catalogo = {
  'json-invalido': [400, { pt: ['JSON inválido', 'O corpo da requisição não é um JSON válido.'], en: ['Invalid JSON', 'The request body is not valid JSON.'] }],
  'parametros-invalidos': [400, { pt: ['Parâmetros inválidos', 'Um ou mais parâmetros do endereço não foram aceitos.'], en: ['Invalid parameters', 'One or more URL parameters were not accepted.'] }],
  'if-match-invalido': [400, { pt: ['If-Match inválido', 'Envie a versão entre aspas, como "3", ou *.'], en: ['Invalid If-Match', 'Send the version in quotes, such as "3", or *.'] }],
  'outra-origem': [403, { pt: ['Origem não aceita', 'Só o próprio site pode gravar por esta API.'], en: ['Origin not allowed', 'Only the site itself can write through this API.'] }],
  'nao-encontrada': [404, { pt: ['Tarefa não encontrada', 'Não existe tarefa com este id. Ela pode ter sido excluída.'], en: ['Task not found', 'There is no task with this id. It may have been deleted.'] }],
  'rota-desconhecida': [404, { pt: ['Rota desconhecida', 'Consulte /api/v1/openapi.json para ver as rotas.'], en: ['Unknown route', 'See /api/v1/openapi.json for the available routes.'] }],
  'metodo-nao-aceito': [405, { pt: ['Método não aceito', 'O cabeçalho Allow lista os métodos desta rota.'], en: ['Method not allowed', 'The Allow header lists the methods for this route.'] }],
  'id-repetido': [409, { pt: ['Id já usado', 'Já existe uma tarefa com este id.'], en: ['Id already used', 'A task with this id already exists.'] }],
  'limite-de-tarefas': [409, { pt: ['Quadro cheio', 'O limite é de 500 tarefas. Exclua alguma antes de criar outra.'], en: ['Board is full', 'The limit is 500 tasks. Delete one before adding another.'] }],
  conflito: [412, { pt: ['A tarefa mudou', 'A versão enviada não é a atual. O campo "atual" traz a tarefa como está agora.'], en: ['The task has changed', 'The version you sent is not the current one. The "atual" field holds the task as it is now.'] }],
  'corpo-grande': [413, { pt: ['Corpo grande demais', 'O limite é de 16 KB por requisição.'], en: ['Body too large', 'The limit is 16 KB per request.'] }],
  'tipo-nao-aceito': [415, { pt: ['Tipo de conteúdo não aceito', 'Envie o corpo como application/json.'], en: ['Content type not accepted', 'Send the body as application/json.'] }],
  'campos-invalidos': [422, { pt: ['Campos inválidos', 'Corrija os campos listados e envie de novo.'], en: ['Invalid fields', 'Fix the listed fields and send again.'] }],
  'falta-if-match': [428, { pt: ['Falta o If-Match', 'Envie no If-Match a versão que você leu, para não apagar mudanças de outra aba.'], en: ['If-Match is missing', 'Send the version you read in If-Match, so changes from another tab are not lost.'] }],
  interno: [500, { pt: ['Erro interno', 'Algo falhou ao atender esta requisição.'], en: ['Internal error', 'Something failed while handling this request.'] }],
  'sem-espaco': [507, { pt: ['Sem espaço', 'O armazenamento deste navegador está cheio.'], en: ['Out of space', 'This browser storage is full.'] }],
} as const satisfies Record<string, readonly [number, Bilingue]>

export type CodigoErro = keyof typeof catalogo
export type Campo = { campo: string; mensagem: string }

export class ErroHttp extends Error {
  codigo: CodigoErro
  extra: { campos?: Campo[]; atual?: Tarefa; cabecalhos?: Record<string, string> }
  constructor(codigo: CodigoErro, extra: ErroHttp['extra'] = {}) {
    super(codigo)
    this.codigo = codigo
    this.extra = extra
  }
}

export function textoErro(codigo: CodigoErro, idioma: Idioma) {
  const [status, textos] = catalogo[codigo]
  const [title, detail] = textos[idioma]
  return { status, title, detail }
}

export const statusErro = (codigo: CodigoErro) => catalogo[codigo][0]

const frase = (i: z.core.$ZodIssue, en: boolean): string => {
  switch (i.code) {
    case 'too_small':
      return i.origin === 'string'
        ? (en ? 'Cannot be empty.' : 'Não pode ficar vazio.')
        : en ? `Must be at least ${i.minimum}.` : `O mínimo é ${i.minimum}.`
    case 'too_big':
      return i.origin === 'string'
        ? (en ? `Use at most ${i.maximum} characters.` : `Use no máximo ${i.maximum} caracteres.`)
        : en ? `Must be at most ${i.maximum}.` : `O máximo é ${i.maximum}.`
    case 'invalid_value': return (en ? 'Use one of: ' : 'Use um destes valores: ') + i.values.join(', ') + '.'
    case 'invalid_type': {
      const tipos: Record<string, [string, string]> = { string: ['texto', 'text'], number: ['um número', 'a number'], int: ['um número inteiro', 'an integer'], object: ['um objeto JSON', 'a JSON object'] }
      const nome = tipos[i.expected]?.[en ? 1 : 0] ?? i.expected
      return en ? `Must be ${nome}.` : `Precisa ser ${nome}.`
    }
    case 'custom': return en ? 'Send at least one field to change.' : 'Envie ao menos um campo para mudar.'
    default: return en ? 'Invalid format.' : 'Formato inválido.'
  }
}

export function camposDoZod(erro: z.ZodError, idioma: Idioma): Campo[] {
  const en = idioma === 'en'
  return erro.issues.flatMap((i) => i.code === 'unrecognized_keys'
    ? i.keys.map((campo) => ({ campo, mensagem: en ? 'This field does not exist.' : 'Este campo não existe.' }))
    : [{ campo: i.path.join('.') || (en ? '(body)' : '(corpo)'), mensagem: frase(i, en) }])
}
