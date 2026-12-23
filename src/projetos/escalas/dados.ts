import { PESOS, type Contrato, type Escala, type Funcao, type Necessidade, type Pessoa, type Problema, type Turno } from './tipos'

type Extra = Partial<Pick<Pessoa, 'ausente' | 'indisponivel' | 'prefere' | 'folgaPedida'>>
const pessoa = (id: string, nome: string, contrato: Contrato, mensal: number, competencias: Pessoa['competencias'], turnoDomingo: Turno | null, diasSeguidos: number, x: Extra = {}): Pessoa =>
  ({ id, nome, contrato, mensal, competencias, ausente: [], indisponivel: [], prefere: null, folgaPedida: [], anterior: { turnoDomingo, diasSeguidos }, ...x })
const todos = (dias: number[], turnos: Turno[]) => dias.flatMap((dia) => turnos.map((turno) => ({ dia, turno })))

export const equipa: Pessoa[] = [
  pessoa('p01', 'Marta Lopes', 40, 1450, ['responsavel', 'caixa'], null, 0, { prefere: 'manha' }),
  pessoa('p02', 'Rui Antunes', 40, 1420, ['responsavel', 'caixa'], 'fecho', 2),
  pessoa('p03', 'Inês Carvalho', 40, 1380, ['responsavel'], null, 0, { folgaPedida: [5] }),
  pessoa('p04', 'Paulo Simões', 40, 1380, ['responsavel', 'caixa'], 'manha', 3, { prefere: 'fecho' }),
  pessoa('p05', 'Carla Nunes', 40, 1120, ['caixa'], 'manha', 1, { prefere: 'manha' }),
  pessoa('p06', 'Tiago Moura', 40, 1080, ['caixa'], null, 0, { folgaPedida: [6] }),
  pessoa('p07', 'Beatriz Pinho', 40, 1080, [], 'tarde', 2),
  pessoa('p08', 'André Falcão', 40, 1060, [], null, 0, { ausente: [0, 1, 2, 3, 4, 5, 6] }),
  pessoa('p09', 'Sofia Reis', 40, 1060, [], 'fecho', 4, { prefere: 'tarde' }),
  pessoa('p10', 'Helena Dias', 30, 840, ['caixa'], null, 0, { indisponivel: todos([0, 1, 2, 3, 4], ['fecho']), prefere: 'manha' }),
  pessoa('p11', 'Nuno Prata', 30, 820, [], 'tarde', 1, { folgaPedida: [2] }),
  pessoa('p12', 'Catarina Vaz', 30, 820, ['caixa'], null, 0),
  pessoa('p13', 'Diogo Neves', 20, 540, [], null, 0, { indisponivel: todos([0, 1, 2, 3, 4], ['manha', 'tarde']) }),
  pessoa('p14', 'Joana Brito', 20, 540, ['caixa'], 'fecho', 2, { indisponivel: todos([1, 3], ['fecho']) }),
]

const precisa = (responsavel: number, caixa: number, atendimento: number): Record<Funcao, number> => ({ responsavel, caixa, atendimento })
const util = () => ({ manha: precisa(1, 1, 1), tarde: precisa(0, 1, 1), fecho: precisa(1, 1, 1) })
export const necessidadeNormal = (): Necessidade => [
  util(), util(), util(), util(),
  { manha: precisa(1, 1, 1), tarde: precisa(0, 1, 2), fecho: precisa(1, 1, 2) },
  { manha: precisa(1, 1, 2), tarde: precisa(0, 1, 2), fecho: precisa(1, 1, 2) },
  { manha: precisa(1, 1, 1), tarde: precisa(0, 1, 1), fecho: precisa(1, 1, 1) },
]

export const INICIO = '2027-01-11'
const base = (): Problema => ({ inicio: INICIO, equipa: structuredClone(equipa), necessidade: necessidadeNormal(), regras: { maxSeguidos: 5, turnoSoMudaAposFolga: true, horasExtra: true }, pesos: { ...PESOS } })

export type Cenario = 'normal' | 'baixas' | 'promocao'
export const CENARIOS: Record<Cenario, string> = { normal: 'Semana normal', baixas: 'Dois responsáveis ausentes', promocao: 'Sábado de promoção' }
export function cenario(c: Cenario): Problema {
  const p = base()
  if (c === 'baixas') for (const id of ['p03', 'p04']) p.equipa.find((x) => x.id === id)!.ausente = [0, 1, 2, 3, 4, 5, 6]
  if (c === 'promocao') p.necessidade[5] = { manha: precisa(1, 2, 2), tarde: precisa(1, 2, 3), fecho: precisa(1, 2, 2) }
  return p
}

const M: Turno = 'manha', T: Turno = 'tarde', F: Turno = 'fecho', o = null
export const deLinhas = (linhas: Record<string, string>): Escala =>
  Object.fromEntries(Object.entries(linhas).map(([id, l]) => [id, [...l].map((c) => ({ M, T, F })[c] ?? o)]))

/** Rascunho feito à mão, por rotação simples: serve de termo de comparação. */
export const rascunho: Escala = deLinhas({
  p01: 'MMMMM..', p02: 'FFFFF..', p03: '..MMTMM', p04: 'MMFF.FF', p05: 'MMMMM..', p06: '.FFFFM.', p07: 'TTTTT..',
  p08: '.......', p09: 'TTTT.FF', p10: 'TTT..MM', p11: 'MMMM.T.', p12: '..TTTTT', p13: 'FFF.FF.', p14: 'F.F.F.T',
})

/** Resultado do otimizador para a semana normal, para a página abrir já com uma escala. Um teste confirma que continua ótimo. */
export const otimizadaNormal: Escala = deLinhas({
  p01: 'F..MMMM', p02: '.FF.TTT', p03: 'MMM.F.F', p04: 'MM.FFF.', p05: 'M.FF.MM', p06: 'FF.TTT.', p07: 'TTT.FF.', p08: '.......', p09: '..TTTTT', p10: 'MMM.MM.', p11: 'TT.M.FF', p12: 'TTT.FF.', p13: '.FFF.MM', p14: 'F.MMM.F',
})
