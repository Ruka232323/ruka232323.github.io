export interface Fornecedor { id: string; nome: string; minimo: number }
export interface Artigo {
  id: string
  nome: string
  fornecedor: string
  custo: number
  prazoDias: number
  minimo: number
  multiplo: number
  stock: number
  encomendado: number
  /** Vendas por semana, da mais antiga para a mais recente. */
  vendas: number[]
}
export interface Evento { artigo: string; semana: string; tipo: 'promocao' | 'rutura'; efeito: number }
/** Uma coleção de artigos partilha o mesmo calendário: `inicio` é a segunda-feira da primeira semana. */
export interface Dados { inicio: string; artigos: Artigo[]; fornecedores: Fornecedor[] }

const MS = 86_400_000
export const somarSemanas = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 7 * MS).toISOString().slice(0, 10)
export const semanasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / (7 * MS))
export function segunda(d: string): string {
  const t = Date.parse(`${d}T00:00:00Z`)
  return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * MS).toISOString().slice(0, 10)
}
export const hojeLocal = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10) }
