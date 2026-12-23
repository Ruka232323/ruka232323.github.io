export type ModeloId = 'ingenuo' | 'holt' | 'sazonal' | 'croston' | 'sba'
export const ANO = 52
export interface Modelo {
  id: ModeloId
  nome: string
  explica: string
  /** Semanas de histórico necessárias. */
  minimo: number
  /** Recebe só o passado. Devolve a previsão das h semanas seguintes. */
  prever: (y: number[], h: number) => number[]
}
const media = (y: number[]) => y.reduce((a, b) => a + b, 0) / (y.length || 1)
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Nelder-Mead dentro de uma caixa. Suficiente para os 3 ou 4 parâmetros destes modelos. */
export function minimizar(f: (x: number[]) => number, inicio: number[], caixa: [number, number][], passos = 90): number[] {
  const dentro = (x: number[]) => x.map((v, i) => limitar(v, caixa[i]![0], caixa[i]![1]))
  const n = inicio.length
  let s = [inicio, ...inicio.map((_, i) => inicio.map((v, k) => k === i ? v + (caixa[k]![1] - caixa[k]![0]) * 0.25 * (v > (caixa[k]![0] + caixa[k]![1]) / 2 ? -1 : 1) : v))].map(dentro).map((x) => ({ x, v: f(x) }))
  for (let p = 0; p < passos; p++) {
    s.sort((a, b) => a.v - b.v)
    const pior = s[n]!, centro = inicio.map((_, i) => media(s.slice(0, n).map((q) => q.x[i]!)))
    if (Math.abs(pior.v - s[0]!.v) < 1e-7 * (Math.abs(s[0]!.v) + 1e-12)) break
    const tentar = (k: number) => { const x = dentro(centro.map((c, i) => c + k * (pior.x[i]! - c))); return { x, v: f(x) } }
    const r = tentar(-1)
    if (r.v < s[0]!.v) { const e = tentar(-2); s[n] = e.v < r.v ? e : r } else if (r.v < s[n - 1]!.v) s[n] = r
    else { const c = tentar(0.5); if (c.v < pior.v) s[n] = c; else s = s.map((q, i) => { if (!i) return q; const x = q.x.map((v, k) => (v + s[0]!.x[k]!) / 2); return { x, v: f(x) } }) }
  }
  return s.reduce((a, b) => b.v < a.v ? b : a).x
}

const ingenuo: Modelo = {
  id: 'ingenuo', nome: 'Ingénuo', explica: 'Repete o que se vendeu na mesma semana do ano anterior.', minimo: 1,
  prever: (y, h) => Array.from({ length: h }, (_, k) => y.length >= ANO ? y[y.length - ANO + (k % ANO)]! : y.at(-1) ?? 0),
}

/** Holt com tendência amortecida: nível e tendência atualizados por erro, sem sazonalidade. */
const holt: Modelo = {
  id: 'holt', nome: 'Holt', explica: 'Segue o nível recente e a tendência, sem época do ano.', minimo: 12,
  prever(y, h) {
    const n0 = media(y.slice(0, 8))
    const correr = ([a, b, phi]: number[]) => {
      let n = n0, t = 0, sq = 0
      for (let i = 0; i < y.length; i++) { const e = y[i]! - (n + phi! * t); if (i >= 8) sq += e * e; n += phi! * t + a! * e; t = phi! * t + a! * b! * e }
      return { n, t, sq }
    }
    const x = minimizar((p) => correr(p).sq, [0.15, 0.05, 0.95], [[0.01, 0.8], [0, 0.5], [0.8, 0.98]])
    const { n, t } = correr(x)
    let soma = 0
    return Array.from({ length: h }, (_, k) => { soma += x[2]! ** (k + 1); return Math.max(0, n + soma * t) })
  },
}

/** Índices iniciais: desvio médio de cada semana face à reta anual, suavizado com as vizinhas porque há poucos anos. */
export function indicesSazonais(y: number[]): { nivel: number; tendencia: number; indices: number[] } {
  const ciclos = Math.floor(y.length / ANO)
  const medias = Array.from({ length: ciclos }, (_, c) => media(y.slice(c * ANO, (c + 1) * ANO)))
  const tendencia = ciclos > 1 ? (medias.at(-1)! - medias[0]!) / ((ciclos - 1) * ANO) : 0
  const nivel = medias[0]! - tendencia * (ANO - 1) / 2
  const bruto = Array.from({ length: ANO }, (_, s) => media(Array.from({ length: ciclos }, (_, c) => y[c * ANO + s]! - (nivel + tendencia * (c * ANO + s)))))
  const pesos = [1, 2, 3, 2, 1]
  const liso = bruto.map((_, s) => pesos.reduce((t, p, k) => t + p * bruto[(s + k - 2 + ANO) % ANO]!, 0) / 9)
  const m = media(liso)
  return { nivel, tendencia, indices: liso.map((v) => v - m) }
}
/** Holt-Winters aditivo com tendência amortecida e época anual. */
const sazonal: Modelo = {
  id: 'sazonal', nome: 'Holt-Winters', explica: 'Junta nível, tendência e época do ano.', minimo: 2 * ANO,
  prever(y, h) {
    const ini = indicesSazonais(y)
    const correr = ([a, b, g, phi]: number[], indices: Float64Array) => {
      let n = ini.nivel, t = ini.tendencia, sq = 0
      indices.set(ini.indices)
      for (let i = 0; i < y.length; i++) {
        const s = i % ANO, e = y[i]! - (n + phi! * t + indices[s]!)
        sq += e * e
        n += phi! * t + a! * e; t = phi! * t + a! * b! * e; indices[s]! += g! * (1 - a!) * e
      }
      return { n, t, sq }
    }
    const area = new Float64Array(ANO)
    const x = minimizar((p) => correr(p, area).sq, [0.1, 0.03, 0.05, 0.95], [[0.005, 0.6], [0, 0.3], [0, 0.4], [0.8, 0.995]])
    const { n, t } = correr(x, area)
    let soma = 0
    return Array.from({ length: h }, (_, k) => { soma += x[3]! ** (k + 1); return Math.max(0, n + soma * t + area[(y.length + k) % ANO]!) })
  },
}

/** Croston: suaviza em separado o tamanho das vendas e o intervalo entre elas. */
export function croston(y: number[], corrigir: boolean): number {
  const correr = (a: number) => {
    let z = 0, p = 1, espera = 1, sq = 0, visto = false
    for (const v of y) {
      if (visto) sq += (v - z / p) ** 2
      if (v > 0) { if (!visto) { z = v; p = espera; visto = true } else { z += a * (v - z); p += a * (espera - p) } espera = 1 } else espera++
    }
    return { taxa: visto ? z / p : 0, sq }
  }
  let melhor = { taxa: 0, sq: Infinity }, alfa = 0.1
  for (let a = 0.04; a <= 0.3; a += 0.02) { const r = correr(a); if (r.sq < melhor.sq) { melhor = r; alfa = a } }
  return melhor.taxa * (corrigir ? 1 - alfa / 2 : 1)
}
const fixo = (corrigir: boolean) => (y: number[], h: number) => Array<number>(h).fill(croston(y, corrigir))

export const modelos: Record<ModeloId, Modelo> = {
  ingenuo, holt, sazonal,
  croston: { id: 'croston', nome: 'Croston', explica: 'Para vendas ocasionais: estima quanto se vende de cada vez e de quanto em quanto tempo.', minimo: 12, prever: fixo(false) },
  sba: { id: 'sba', nome: 'Croston corrigido (SBA)', explica: 'O mesmo, sem a tendência do Croston para prever a mais.', minimo: 12, prever: fixo(true) },
}
/** Intervalo médio entre semanas com vendas. Acima de 1,32 a procura é tratada como intermitente (Syntetos e Boylan). */
export const intervaloMedio = (y: number[]) => y.length / Math.max(1, y.filter((v) => v > 0).length)
export const candidatos = (passado: number[]): ModeloId[] => (intervaloMedio(passado) > 1.32 ? ['ingenuo', 'croston', 'sba', 'holt'] as ModeloId[] : ['ingenuo', 'holt', 'sazonal'] as ModeloId[]).filter((m) => modelos[m].minimo <= passado.length)
