/** Tipos e horários partilhados. Os dias vão de 0 (segunda) a 6 (domingo). */
export const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'] as const
export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const
export const SEMANA = [0, 1, 2, 3, 4, 5, 6] as const

export type Turno = 'manha' | 'tarde' | 'fecho'
export const TURNOS: Turno[] = ['manha', 'tarde', 'fecho']
export const NOME_TURNO: Record<Turno, string> = { manha: 'Manhã', tarde: 'Tarde', fecho: 'Fecho' }

export type Funcao = 'responsavel' | 'caixa' | 'atendimento'
/** Por ordem de importância: a falta de um responsável pesa mais do que a falta de alguém no atendimento. */
export const FUNCOES: Funcao[] = ['responsavel', 'caixa', 'atendimento']
export const NOME_FUNCAO: Record<Funcao, [singular: string, plural: string]> = {
  responsavel: ['responsável', 'responsáveis'],
  caixa: ['pessoa na caixa', 'pessoas na caixa'],
  atendimento: ['pessoa no atendimento', 'pessoas no atendimento'],
}

export type Contrato = 40 | 30 | 20
/** Horas de trabalho por dia. Cada contrato reparte-se por cinco dias. */
export const horasDia = (c: Contrato): 8 | 6 | 4 => (c === 40 ? 8 : c === 30 ? 6 : 4)

/**
 * Entrada e saída, em horas, conforme as horas diárias do contrato.
 * Os períodos de 8 e 6 horas incluem uma pausa de uma hora (artigo 213.º do Código do Trabalho).
 */
export const HORARIOS: Record<Turno, Record<8 | 6 | 4, [entrada: number, saida: number]>> = {
  manha: { 8: [8, 17], 6: [8, 15], 4: [8, 12] },
  tarde: { 8: [11, 20], 6: [12, 19], 4: [14, 18] },
  fecho: { 8: [13, 22], 6: [15, 22], 4: [18, 22] },
}
/** Período em que todas as pessoas do turno estão presentes; é nele que a necessidade é contada. */
export const NUCLEO: Record<Turno, [number, number]> = { manha: [8, 12], tarde: [14, 18], fecho: [18, 22] }

export interface Pessoa {
  id: string
  nome: string
  contrato: Contrato
  /** Retribuição mensal ilíquida, em euros, para as horas do contrato. */
  mensal: number
  /** Além do atendimento, que todos fazem. */
  competencias: Exclude<Funcao, 'atendimento'>[]
  /** Dias de férias ou baixa. Contam como cumpridos no contrato. */
  ausente: number[]
  /** Combinado com a pessoa: não pode trabalhar nestes dias e turnos. */
  indisponivel: { dia: number; turno: Turno }[]
  prefere: Turno | null
  /** Folgas pedidas; cumprem-se se for possível. */
  folgaPedida: number[]
  /** Fim da semana anterior, para o descanso e os dias seguidos contarem na passagem de semana. */
  anterior: { turnoDomingo: Turno | null; diasSeguidos: number }
}

/** Pessoas necessárias por dia, turno e função. */
export type Necessidade = Record<Turno, Record<Funcao, number>>[]

export interface Regras {
  /** Regra da empresa; a lei exige pelo menos um dia de descanso por semana. */
  maxSeguidos: 5 | 6
  /** Artigo 221.º, n.º 4: mudar de turno só depois da folga. Aplica-se a equipas em regime de turnos. */
  turnoSoMudaAposFolga: boolean
  horasExtra: boolean
}

export type Criterio = 'horasExtra' | 'horasPorDar' | 'folgaPedida' | 'preferencia' | 'fimDeSemana' | 'fechos' | 'excesso'
export const CRITERIOS: Record<Criterio, { nome: string; unidade: string; pontos: number }> = {
  horasPorDar: { nome: 'Dias de contrato por atribuir', unidade: 'por dia', pontos: 40 },
  horasExtra: { nome: 'Dias de trabalho suplementar', unidade: 'por dia', pontos: 30 },
  folgaPedida: { nome: 'Folgas pedidas e não dadas', unidade: 'por folga', pontos: 12 },
  fimDeSemana: { nome: 'Sábado e domingo trabalhados', unidade: 'por pessoa', pontos: 6 },
  fechos: { nome: 'Fechos acima de dois', unidade: 'por fecho', pontos: 5 },
  preferencia: { nome: 'Turnos fora da preferência', unidade: 'por turno', pontos: 2 },
  excesso: { nome: 'Segunda pessoa a mais no turno', unidade: 'por pessoa', pontos: 4 },
}
/** 0 ignora, 1 é o normal, 3 dá prioridade. */
export type Pesos = Record<Criterio, number>
export const PESOS: Pesos = { horasExtra: 1, horasPorDar: 1, folgaPedida: 1, preferencia: 1, fimDeSemana: 1, fechos: 1, excesso: 1 }

export interface Problema {
  /** Segunda-feira da semana, em AAAA-MM-DD. */
  inicio: string
  equipa: Pessoa[]
  necessidade: Necessidade
  regras: Regras
  pesos: Pesos
}

/** Turno de cada pessoa em cada dia; null é folga, férias ou ausência. */
export type Escala = Record<string, (Turno | null)[]>
/** Células que a pessoa responsável fixou à mão, no formato "id:dia". */
export type Fixos = ReadonlySet<string>
export const chave = (id: string, dia: number) => `${id}:${dia}`

export const escalaVazia = (equipa: Pessoa[]): Escala => Object.fromEntries(equipa.map((p) => [p.id, Array<Turno | null>(7).fill(null)]))
export const comTurno = (e: Escala, id: string, dia: number, t: Turno | null): Escala => ({ ...e, [id]: e[id]!.map((x, d) => (d === dia ? t : x)) })
/** Dias de trabalho previstos no contrato para esta semana; os dias de férias ou baixa contam como cumpridos. */
export const diasContrato = (p: Pessoa) => Math.max(0, 5 - p.ausente.length)
export const hora = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
export const horario = (t: Turno, c: Contrato) => { const [a, b] = HORARIOS[t][horasDia(c)]; return `${hora(a)} às ${hora(b)}` }
