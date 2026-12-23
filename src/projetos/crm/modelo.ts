export type Perfil = 'direcao' | 'chefe' | 'comercial'
export const PERFIS: Record<Perfil, string> = { direcao: 'Direção', chefe: 'Chefe de vendas', comercial: 'Comercial' }

export type Etapa = 'contacto' | 'qualificada' | 'proposta' | 'negociacao' | 'ganha' | 'perdida'
export const ETAPAS: { id: Etapa; nome: string; probabilidade: number }[] = [
  { id: 'contacto', nome: 'Primeiro contacto', probabilidade: 10 },
  { id: 'qualificada', nome: 'Qualificada', probabilidade: 30 },
  { id: 'proposta', nome: 'Proposta enviada', probabilidade: 50 },
  { id: 'negociacao', nome: 'Negociação', probabilidade: 75 },
  { id: 'ganha', nome: 'Ganha', probabilidade: 100 },
  { id: 'perdida', nome: 'Perdida', probabilidade: 0 },
]
export const nomeEtapa = (e: string) => ETAPAS.find((x) => x.id === e)?.nome ?? e
export const probabilidadeDe = (e: Etapa) => ETAPAS.find((x) => x.id === e)!.probabilidade
export const aberta = (e: Etapa) => e !== 'ganha' && e !== 'perdida'
export const MOTIVOS = ['Preço', 'Prazo de entrega', 'Escolheu outro fornecedor', 'Projeto cancelado', 'Sem resposta'] as const

export type TipoAtividade = 'chamada' | 'reuniao' | 'email' | 'nota'
export const TIPOS: Record<TipoAtividade, string> = { chamada: 'Chamada', reuniao: 'Reunião', email: 'E-mail', nota: 'Nota' }

export interface Utilizador { empresa_id: number; id: number; nome: string; perfil: Perfil; chefe_id: number | null; empresa: string }
export interface Oportunidade {
  id: number; cliente_id: number; cliente: string; titulo: string; valor: number; etapa: Etapa; probabilidade: number
  fecho_previsto: string; responsavel_id: number; responsavel: string; motivo_perda: string | null; versao: number
  fechada_em: string | null; dias_parada: number
}
export interface Cliente { id: number; nome: string; nif: string; setor: string; localidade: string; responsavel_id: number; responsavel: string; em_aberto: number; ganho_ano: number; ultimo_contacto: string | null }
export interface Contacto { id: number; nome: string; cargo: string; email: string; telefone: string }
export interface Atividade { id: number; tipo: TipoAtividade; resumo: string; autor: string; quando: Date; oportunidade: string | null }
export interface Condicoes { prazo_pagamento: number; desconto_maximo: number; limite_credito: number }
export interface Ficha { cliente: Cliente; contactos: Contacto[]; oportunidades: Oportunidade[]; atividades: Atividade[]; condicoes: Condicoes }
export interface Mudanca { id: number; tabela: string; linha_id: number; operacao: 'INSERT' | 'UPDATE' | 'DELETE'; antes: Record<string, unknown> | null; depois: Record<string, unknown> | null; autor: string; quando: Date; alvo: string }
export interface Previsao {
  meses: { mes: string; ganho: number; ponderado: number; aberto: number }[]
  pessoas: { id: number; nome: string; ganho: number; aberto: number; ponderado: number; objetivo: number }[]
  perdas: { motivo: string; negocios: number; valor: number }[]
}

export interface DadosOportunidade { id?: number; versao?: number; cliente_id: number; titulo: string; valor: number; etapa: Etapa; probabilidade: number; fecho_previsto: string; responsavel_id: number; motivo_perda: string | null }
export interface DadosCliente { id?: number; nome: string; nif: string; setor: string; localidade: string; responsavel_id: number }

const pad = (n: number) => String(n).padStart(2, '0')
/** Data civil local, sem passar por UTC: à meia-noite em Lisboa no verão, toISOString daria o dia anterior. */
export const diaISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const maisDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)
