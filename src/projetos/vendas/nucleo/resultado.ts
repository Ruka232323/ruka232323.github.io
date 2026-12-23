export type Valor = string | number | boolean | null
export type Linha = Record<string, Valor>

interface Coluna { name: string; type: { toString(): string } }
/** O mínimo de uma tabela Arrow de que precisamos, igual no navegador e nos testes. */
export interface TabelaArrow { schema: { fields: Coluna[] }; numRows: number; getChildAt(i: number): { get(i: number): unknown } | null }

const iso = (v: unknown, comHora: boolean) => {
  const t = new Date(v instanceof Date ? v.getTime() : Number(v)).toISOString()
  return comHora ? t.slice(0, 19).replace('T', ' ') : t.slice(0, 10)
}
function simples(v: unknown, tipo: string): Valor {
  if (v === null || v === undefined) return null
  if (tipo.startsWith('Date')) return iso(v, false)
  if (tipo.startsWith('Timestamp')) return iso(v, true)
  if (typeof v === 'bigint') return Number(v)
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v
  return String(v)
}
export const colunas = (t: { schema: { fields: { name: string }[] } }) => t.schema.fields.map((f) => f.name)
/** Converte uma tabela Arrow em linhas com valores simples; datas passam a texto ISO. */
export function linhas(t: TabelaArrow): Linha[] {
  const cs = t.schema.fields.map((f, i) => ({ nome: f.name, tipo: String(f.type), v: t.getChildAt(i) }))
  return Array.from({ length: t.numRows }, (_, i) => Object.fromEntries(cs.map((c) => [c.nome, simples(c.v?.get(i), c.tipo)])))
}
