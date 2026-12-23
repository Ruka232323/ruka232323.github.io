import type { Escolha, Par } from './nucleo/duplicados'
import type { OpcoesLeitura } from './nucleo/ficheiro'
import type { Pendente, PerfilColuna, Plano } from './nucleo/limpar'
import type { Reconhecimento } from './nucleo/reconhecer'
import type { IdRegra } from './nucleo/regras'
import type { Decisoes, Opcoes } from './nucleo/resultado'
import type { Celula, TipoColuna } from './nucleo/tipos'

export interface Aberto {
  nome: string; folha: string; folhas: string[]; cabecalhos: string[]; cabecalho: number; separador?: string; codificacao?: string
  total: number; inicio: Celula[][]; avisos: string[]; reconhecidos: Reconhecimento[]
}
export interface GrupoVista { id: string; pontos: number; certeza: 'alta' | 'media'; pares: Par[]; linhas: { indice: number; numero: number; valores: Celula[] }[]; sugestao: Record<number, Escolha> }
export interface Analise {
  perfis: PerfilColuna[]; porRegra: Partial<Record<IdRegra | 'manual', number>>; corrigidas: number
  pendentes: (Pendente & { numero: number; nome: string })[]; totalPendentes: number
  grupos: GrupoVista[]; comparacoes: number; possiveis: number
}
export interface ItemAlteracao { linha: number; numero: number; coluna: number; antes: Celula; depois: Celula; desfeita: boolean }
export interface Previa { limpas: number; rejeitadas: number; registo: number; juntos: number; tipos: TipoColuna[]; amostra: { linha: number; valores: Celula[]; porConfirmar: number[] }[]; motivos: { motivo: string; n: number }[] }

export type Pedido =
  | { tipo: 'exemplo' }
  | { tipo: 'abrir'; nome: string; bytes?: Uint8Array; opcoes: OpcoesLeitura }
  | { tipo: 'analisar'; plano: Plano }
  | { tipo: 'alteracoes'; regra: IdRegra | 'manual'; coluna: number | null; pagina: number }
  | { tipo: 'previa'; decisoes: Decisoes; opcoes: Opcoes }
  | { tipo: 'gerar'; decisoes: Decisoes; opcoes: Opcoes }
  | { tipo: 'ficheiroExemplo' }
export interface Respostas {
  exemplo: Aberto; abrir: Aberto; analisar: Analise; alteracoes: { total: number; itens: ItemAlteracao[] }
  previa: Previa; gerar: { bytes: Uint8Array; verificado: boolean }; ficheiroExemplo: Uint8Array
}
export const POR_PAGINA = 50
