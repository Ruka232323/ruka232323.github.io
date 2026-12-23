import { somarUteis, uteisEntre, type Dia } from './datas'
import { peca, type Modelo } from './catalogo'

export type Estado = 'rascunho' | 'submetido' | 'em_analise' | 'pedido_info' | 'aprovado_parcial' | 'aprovado_total' | 'recusado' | 'pago'
export type Quem = 'oficina' | 'marca'
export type TipoLinha = 'peca' | 'mao_de_obra' | 'consumivel'
export interface Linha { id: string; tipo: TipoLinha; ref: string; descricao: string; quantidade: number; preco: number }
export interface Revisao { data: Dia; km: number }
/** `desenho` é uma ilustração do exemplo; `url` é a imagem escolhida pela pessoa, reduzida e guardada no navegador. */
export type Foto = { id: string; legenda: string } & ({ desenho: 'quilometros' | 'peca'; texto: string } | { url: string })
export interface Passo { data: Dia; para: Estado; quem: Quem; autor: string; nota?: string }
export interface Decisao { linhas: Record<string, number>; total: number; nota: string }
export interface Pedido {
  numero: string
  oficina: string
  vin: string
  modelo: Modelo
  matricula: string
  dataVenda: Dia
  km: number
  revisoes: Revisao[]
  dataAvaria: Dia
  ref: string
  descricao: string
  relatorio: string
  linhas: Linha[]
  fotos: Foto[]
  estado: Estado
  historico: Passo[]
  decisao: Decisao | null
}

export const estados: Record<Estado, { nome: string; tom: '' | 'bom' | 'atencao' | 'mau' | 'info' }> = {
  rascunho: { nome: 'Rascunho', tom: '' },
  submetido: { nome: 'Submetido', tom: 'info' },
  em_analise: { nome: 'Em análise', tom: 'info' },
  pedido_info: { nome: 'Falta informação', tom: 'atencao' },
  aprovado_parcial: { nome: 'Aprovado em parte', tom: 'bom' },
  aprovado_total: { nome: 'Aprovado', tom: 'bom' },
  recusado: { nome: 'Recusado', tom: 'mau' },
  pago: { nome: 'Pago', tom: 'bom' },
}
export interface Transicao { de: Estado; para: Estado; quem: Quem; acao: string; exigeNota?: boolean }
/** Tudo o que não está nesta lista é proibido. */
export const transicoes: Transicao[] = [
  { de: 'rascunho', para: 'submetido', quem: 'oficina', acao: 'Submeter à marca' },
  { de: 'submetido', para: 'rascunho', quem: 'oficina', acao: 'Retirar para corrigir' },
  { de: 'submetido', para: 'em_analise', quem: 'marca', acao: 'Iniciar análise' },
  { de: 'em_analise', para: 'pedido_info', quem: 'marca', acao: 'Pedir informação', exigeNota: true },
  { de: 'pedido_info', para: 'em_analise', quem: 'oficina', acao: 'Responder à marca', exigeNota: true },
  { de: 'em_analise', para: 'aprovado_total', quem: 'marca', acao: 'Aprovar' },
  { de: 'em_analise', para: 'aprovado_parcial', quem: 'marca', acao: 'Aprovar em parte' },
  { de: 'em_analise', para: 'recusado', quem: 'marca', acao: 'Recusar' },
  { de: 'recusado', para: 'em_analise', quem: 'oficina', acao: 'Contestar', exigeNota: true },
  { de: 'aprovado_total', para: 'pago', quem: 'marca', acao: 'Registar pagamento' },
  { de: 'aprovado_parcial', para: 'pago', quem: 'marca', acao: 'Registar pagamento' },
]
export const permitidas = (e: Estado, quem?: Quem) => transicoes.filter((t) => t.de === e && (!quem || t.quem === quem))

/** Prazo de cada estado em dias úteis e quem tem de agir. */
export const prazos: Partial<Record<Estado, { dias: number; quem: Quem; oQue: string }>> = {
  rascunho: { dias: 20, quem: 'oficina', oQue: 'submeter' },
  submetido: { dias: 3, quem: 'marca', oQue: 'iniciar a análise' },
  em_analise: { dias: 10, quem: 'marca', oQue: 'decidir' },
  pedido_info: { dias: 5, quem: 'oficina', oQue: 'responder' },
  aprovado_total: { dias: 15, quem: 'marca', oQue: 'pagar' },
  aprovado_parcial: { dias: 15, quem: 'marca', oQue: 'pagar' },
  recusado: { dias: 10, quem: 'oficina', oQue: 'contestar' },
}
export interface Prazo { data: Dia; faltam: number; quem: Quem; oQue: string; nivel: 'vencido' | 'hoje' | 'proximo' | 'normal' }
export function prazoDe(p: Pedido, hoje: Dia): Prazo | null {
  const r = prazos[p.estado]
  if (!r) return null
  // O rascunho conta desde a entrada da mota na oficina, não desde que foi escrito.
  const inicio = p.estado === 'rascunho' ? p.dataAvaria : p.historico.at(-1)!.data
  const data = somarUteis(inicio, r.dias)
  const faltam = uteisEntre(hoje, data)
  if (p.estado === 'recusado' && data < hoje) return null
  return { data, faltam, quem: r.quem, oQue: r.oQue, nivel: data < hoje ? 'vencido' : data === hoje ? 'hoje' : faltam <= 2 ? 'proximo' : 'normal' }
}

export function mudarEstado(p: Pedido, para: Estado, quem: Quem, autor: string, dia: Dia, nota = '', decisao?: Decisao): Pedido {
  const t = transicoes.find((x) => x.de === p.estado && x.para === para)
  if (!t) throw new Error(`Um pedido no estado "${estados[p.estado].nome}" não pode passar a "${estados[para].nome}".`)
  if (t.quem !== quem) throw new Error(`Esta ação pertence à ${t.quem}.`)
  if (t.exigeNota && !nota.trim()) throw new Error('Escreva uma nota para o outro lado perceber o motivo.')
  const decide = p.estado === 'em_analise' && para !== 'pedido_info'
  if (decide && !decisao) throw new Error('Falta o valor decidido por linha.')
  return {
    ...p, estado: para,
    decisao: decide ? decisao! : para === 'em_analise' || para === 'rascunho' ? null : p.decisao,
    historico: [...p.historico, { data: dia, para, quem, autor, ...(nota.trim() ? { nota: nota.trim() } : {}) }],
  }
}

export const centimos = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
export const valorLinha = (l: Linha) => centimos(l.quantidade * l.preco)
export const valorPedido = (p: Pedido) => centimos(p.linhas.reduce((s, l) => s + valorLinha(l), 0))
export const nomePeca = (ref: string) => peca(ref)?.nome ?? ref
export const ultimo = (p: Pedido, e: Estado) => p.historico.findLast((h) => h.para === e)?.data ?? null
/** Dia em que a marca decidiu, ou null enquanto não há decisão. */
export const dataDecisao = (p: Pedido) => p.decisao ? p.historico.findLast((h) => h.para === 'aprovado_total' || h.para === 'aprovado_parcial' || h.para === 'recusado')?.data ?? null : null
