import { z } from 'zod'

export type Idioma = 'pt' | 'en'
export const COLUNAS = ['afazer', 'fazendo', 'feito'] as const
export const PRIORIDADES = ['baixa', 'media', 'alta'] as const

const titulo = z.string().trim().min(1).max(120)
const descricao = z.string().trim().max(2000)
const coluna = z.enum(COLUNAS)
const prioridade = z.enum(PRIORIDADES)
const ordem = z.number().min(-1e9).max(1e9)
export const id = z.uuid()

const Tarefa = z.strictObject({
  id, titulo, descricao, coluna, ordem: z.number(), prioridade,
  criadaEm: z.iso.datetime(), atualizadaEm: z.iso.datetime(), versao: z.int().min(1),
})

/** Corpos aceitos. Na mudança nada tem valor padrão: campo ausente é campo intocado. */
export const corpos = {
  NovaTarefa: z.strictObject({
    id: id.optional(), titulo, descricao: descricao.default(''), coluna: coluna.default('afazer'),
    ordem: ordem.optional(), prioridade: prioridade.default('media'),
  }),
  MudancaTarefa: z.strictObject({ titulo, descricao, coluna, ordem, prioridade }).partial()
    .refine((x) => Object.keys(x).length > 0, { params: { vazio: true } }).meta({ minProperties: 1 }),
}

export const consultaLista = z.strictObject({
  coluna: coluna.optional(),
  q: z.string().trim().max(100).optional(),
  limite: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.int().min(1).max(100)).default(50),
  cursor: z.string().max(200).optional(),
})

export const esquemas = {
  Tarefa,
  Pagina: z.strictObject({ itens: z.array(Tarefa), proximo: z.string().nullable(), total: z.int().min(0) }),
  Problema: z.strictObject({
    type: z.string(), title: z.string(), status: z.int(), detail: z.string(), instance: z.string(),
    campos: z.array(z.strictObject({ campo: z.string(), mensagem: z.string() })).optional(),
    atual: Tarefa.optional(),
  }),
  Saude: z.strictObject({ estado: z.literal('ok'), versao: z.string(), agora: z.iso.datetime() }),
}

export type Tarefa = z.infer<typeof Tarefa>
export type Coluna = Tarefa['coluna']
export type Prioridade = Tarefa['prioridade']
export type NovaTarefa = z.input<typeof corpos.NovaTarefa>
export type MudancaTarefa = z.infer<typeof corpos.MudancaTarefa>
export type Pagina = z.infer<typeof esquemas.Pagina>
export type Problema = z.infer<typeof esquemas.Problema>
