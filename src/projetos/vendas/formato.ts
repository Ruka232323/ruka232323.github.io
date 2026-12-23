import { euros, numero } from '../../comum/ui'

export const eur0 = (v: number) => euros(v, 0)
/** Valores curtos para eixos e barras estreitas. */
export function curto(v: number): string {
  if (v < 0) return `−${curto(-v)}`
  const a = v
  if (a >= 1e6) return `${numero(v / 1e6, 2)} M€`
  if (a >= 1e4) return `${numero(v / 1e3, 0)} mil €`
  return eur0(v)
}
const sinal = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')
export const comSinal = (v: number, f: (n: number) => string = eur0) => sinal(v) + f(Math.abs(v))
export const pct = (v: number, casas = 1) => `${numero(v, casas)}%`
export const variacaoTexto = (v: number | null) => (v === null ? 'sem homólogo' : comSinal(Math.abs(v) < 0.05 ? 0 : v, pct))
export const pontos = (v: number) => comSinal(Math.abs(v) < 0.05 ? 0 : v, (x) => `${numero(x, 1)} p.p.`)
export const tom = (v: number | null, subirEBom = true) => (v === null || Math.abs(v) < 0.05 ? '' : v > 0 === subirEBom ? 'vendas-bom' : 'vendas-mau')
/** Três ou quatro marcas redondas entre zero e o máximo. */
export function marcas(max: number, n = 4): number[] {
  if (!(max > 0)) return [0]
  const bruto = max / n, base = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * base).find((p) => p >= bruto)!
  return Array.from({ length: Math.ceil(max / passo) + 1 }, (_, i) => i * passo)
}
/** Numa linha interessa a mudança: o eixo só parte de zero quando os valores andam perto dele. */
export function escalaLinha(valores: number[]): { eixo: number[]; chao: number; teto: number } {
  const max = Math.max(...valores, 0), min = Math.min(...valores)
  const perto = min > max * 0.5
  const m = marcas(perto ? max - min : max, 4)
  const passo = m[1] ?? 1
  const chao = perto ? Math.max(0, Math.floor(min / passo - 0.5) * passo) : Math.min(0, Math.floor(min / passo) * passo)
  const teto = Math.max(chao + passo, Math.ceil(max / passo) * passo)
  return { eixo: Array.from({ length: Math.round((teto - chao) / passo) + 1 }, (_, i) => chao + i * passo), chao, teto }
}
