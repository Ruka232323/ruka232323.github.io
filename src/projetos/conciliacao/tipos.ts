/** Todo o dinheiro anda em cêntimos inteiros. */
export type Centimos = number

export interface Movimento {
  id: string
  /** AAAA-MM-DD */
  data: string
  /** Positivo entra na conta, negativo sai. */
  valor: Centimos
  descricao: string
  /** TRNTYPE do OFX, ou vazio quando vem de CSV. */
  tipo: string
}
export interface Fatura {
  id: string
  lado: 'cliente' | 'fornecedor'
  entidade: string
  nif: string
  data: string
  vencimento: string
  total: Centimos
  /**
   * Valor em aberto com o sinal que terá no banco: fatura a cliente positiva, fatura de fornecedor negativa,
   * notas de crédito ao contrário. Assim um pagamento é sempre a soma simples dos documentos que liquida.
   */
  aberto: Centimos
}
export interface Extrato {
  banco: string; conta: string; moeda: string
  inicio: string; fim: string
  saldoFinal: Centimos | null
  movimentos: Movimento[]
  /** O que foi corrigido ou ignorado ao ler. */
  avisos: string[]
}
export interface Definicoes {
  /** Diferença de cêntimos que se aceita como arredondamento. */
  tolerancia: Centimos
  /** Valor máximo que o banco pode ter descontado num recebimento. */
  comissaoMaxima: Centimos
}
export const DEFINICOES: Definicoes = { tolerancia: 5, comissaoMaxima: 250 }

export type Etapa = 'referencia' | 'pontuacao' | 'grupo' | 'prestacoes' | 'parcial' | 'estorno' | 'despesa' | 'manual'
export type Destino = 'nenhum' | 'arredondamento' | 'comissao' | 'adiantamento' | 'despesa'

/** Regra que nunca se quebra: soma dos movimentos = soma das afetações + diferença. */
export interface Correspondencia {
  id: string
  movimentos: string[]
  faturas: { fatura: string; valor: Centimos }[]
  diferenca: Centimos
  destino: Destino
  /** Só para lançamentos sem fatura: comissões, impostos, ordenados. */
  categoria?: string
  etapa: Etapa
  /** De 0 a 100. */
  confianca: number
  motivos: string[]
  avisos: string[]
}
export type Nivel = 'alta' | 'media' | 'baixa'
export const nivel = (c: number): Nivel => (c >= 85 ? 'alta' : c >= 60 ? 'media' : 'baixa')

export const ETAPAS: Record<Etapa, string> = {
  referencia: 'Referência no texto', pontuacao: 'Valor, nome e data', grupo: 'Pagamento de várias faturas', prestacoes: 'Fatura paga em prestações',
  parcial: 'Pagamento parcial', estorno: 'Movimento e estorno', despesa: 'Lançamento sem fatura', manual: 'Feita à mão',
}
export const DESTINOS: Record<Destino, string> = { nenhum: '', arredondamento: 'Arredondamento', comissao: 'Comissão bancária', adiantamento: 'Adiantamento', despesa: 'Lançamento sem fatura' }

/** Erro de leitura com uma frase pronta a mostrar. */
export class ErroImportacao extends Error {}
