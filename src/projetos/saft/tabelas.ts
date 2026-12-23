/** Tabelas oficiais usadas pelas regras. As fontes estão no estudo de caso (caso.ts). */

export type Regiao = 'PT' | 'PT-AC' | 'PT-MA'
export type CodigoTaxa = 'RED' | 'INT' | 'NOR'

export const NOME_REGIAO: Record<Regiao, string> = { PT: 'Continente', 'PT-AC': 'Açores', 'PT-MA': 'Madeira' }
export const NOME_TAXA: Record<string, string> = { RED: 'Reduzida', INT: 'Intermédia', NOR: 'Normal', ISE: 'Isenta', OUT: 'Outros regimes', NS: 'Não sujeita' }

interface Vigencia { desde: string; RED: number; INT: number; NOR: number }

/**
 * Taxas desde julho de 2015, o que cobre todo o período da versão 1.04_01 (julho de 2017 em diante).
 * Açores: Lei 63-A/2015 e Decreto Legislativo Regional 15-A/2021/A. Madeira: Lei 14-A/2012 e Decreto Legislativo Regional 6/2024/M.
 */
const VIGENCIAS: Record<Regiao, Vigencia[]> = {
  PT: [{ desde: '2015-07-01', RED: 6, INT: 13, NOR: 23 }],
  'PT-AC': [
    { desde: '2015-07-01', RED: 4, INT: 9, NOR: 18 },
    { desde: '2021-07-01', RED: 4, INT: 9, NOR: 16 },
  ],
  'PT-MA': [
    { desde: '2015-07-01', RED: 5, INT: 12, NOR: 22 },
    { desde: '2024-10-01', RED: 4, INT: 12, NOR: 22 },
  ],
}

export const ehRegiao = (r: string): r is Regiao => Object.hasOwn(VIGENCIAS, r)
export const ehCodigoTaxa = (c: string): c is CodigoTaxa => c === 'RED' || c === 'INT' || c === 'NOR'

/** Taxa em vigor numa data, ou undefined se a data for anterior à tabela. */
export function taxaEm(regiao: Regiao, codigo: CodigoTaxa, data: string): number | undefined {
  return VIGENCIAS[regiao].findLast((v) => v.desde <= data)?.[codigo]
}
/** Todas as taxas que já vigoraram até uma data. Uma nota de crédito usa a taxa da fatura que corrige. */
export function taxasAte(regiao: Regiao, codigo: CodigoTaxa, data: string): number[] {
  return VIGENCIAS[regiao].filter((v) => v.desde <= data).map((v) => v[codigo])
}

/** Códigos de motivo de isenção, tabela da AT na versão 4.0 (18 de junho de 2026). */
export const MOTIVOS_ISENCAO = new Set([
  'M01', 'M02', 'M04', 'M05', 'M06', 'M07', 'M09', 'M10', 'M11', 'M12', 'M13', 'M14', 'M15', 'M16', 'M19', 'M20', 'M21', 'M25', 'M26',
  'M30', 'M31', 'M32', 'M33', 'M34', 'M35', 'M40', 'M41', 'M42', 'M43', 'M44', 'M45', 'M46', 'M99',
])

export const TIPOS_DOCUMENTO: Record<string, string> = {
  FT: 'Fatura', FS: 'Fatura simplificada', FR: 'Fatura-recibo', ND: 'Nota de débito', NC: 'Nota de crédito',
  VD: 'Venda a dinheiro', TV: 'Talão de venda', TD: 'Talão de devolução', AA: 'Alienação de ativos', DA: 'Devolução de ativos',
  RP: 'Prémio ou recibo de prémio', RE: 'Estorno ou recibo de estorno', CS: 'Imputação a co-seguradoras', LD: 'Imputação a co-seguradora líder', RA: 'Resseguro aceite',
}
export const ESTADOS: Record<string, string> = { N: 'Normal', S: 'Autofaturação', A: 'Anulado', R: 'Resumo de outros documentos', F: 'Faturado' }

/** O ATCUD passou a ser obrigatório nesta data. Até aí o campo levava um zero. */
export const INICIO_ATCUD = '2023-01-01'
export const VERSAO = '1.04_01'
