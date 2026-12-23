import { ANO, candidatos, intervaloMedio, modelos, type ModeloId } from './modelos'
import { semanasEntre, type Artigo, type Evento } from './tipos'

/** Semanas previstas em cada ensaio e semanas de previsão para o futuro. */
export const H = 13
export const FUTURO = 78
const MAX_ORIGENS = 40
export const MINIMO_SEMANAS = 60

export interface EventoIndice { i: number; tipo: Evento['tipo']; efeito: number }
export const indexar = (eventos: Evento[], artigo: string, inicio: string): EventoIndice[] => eventos.filter((e) => e.artigo === artigo).map((e) => ({ i: semanasEntre(inicio, e.semana), tipo: e.tipo, efeito: e.efeito })).filter((e) => e.i >= 0)

const mediana = (v: number[]) => { const s = v.toSorted((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2 }
/**
 * Troca as semanas com evento pelo nível das vizinhas, para uma promoção não parecer procura normal.
 * Também mede quanto as promoções passadas multiplicaram as vendas. Só vê o que recebe.
 */
export function limpar(passado: number[], eventos: EventoIndice[]): { y: number[]; efeito: number | null } {
  const y = [...passado], marcadas = new Set(eventos.map((e) => e.i))
  let vendido = 0, normal = 0, promocoes = 0
  for (const e of eventos) {
    if (e.i >= y.length) continue
    const vizinhas: number[] = []
    for (let d = 1; vizinhas.length < 6 && d <= 12; d++) for (const k of [e.i - d, e.i + d]) if (k >= 0 && k < passado.length && !marcadas.has(k)) vizinhas.push(passado[k]!)
    if (!vizinhas.length) continue
    y[e.i] = mediana(vizinhas)
    if (e.tipo === 'promocao') { vendido += passado[e.i]!; normal += y[e.i]!; promocoes++ }
  }
  return { y, efeito: promocoes && normal > 0 ? Math.min(6, Math.max(1, vendido / normal)) : null }
}
/** Previsão a partir de um passado. O calendário de promoções futuras é conhecido; o resultado delas não. */
export function preverCom(passado: number[], eventos: EventoIndice[], modelo: ModeloId, h: number) {
  const { y, efeito } = limpar(passado, eventos)
  const p = modelos[modelo].prever(y, h)
  for (const e of eventos) { const k = e.i - passado.length; if (e.tipo === 'promocao' && k >= 0 && k < h) p[k]! *= efeito ?? e.efeito }
  return p
}

export interface Ensaio { modelo: ModeloId; mase: number; rmsse: number; maseEscolha: number; rmsseEscolha: number }
export interface Analise {
  id: string
  intermitente: boolean
  ensaios: Ensaio[]
  escolhido: ModeloId
  /** Falso quando, nas semanas de prova, o método ingénuo errou menos do que o modelo escolhido. */
  ganhou: boolean
  /** Redução do erro face ao ingénuo nas semanas de prova (0,2 = menos 20%). */
  melhoria: number
  futuro: number[]
  baixo: number[]
  alto: number[]
  /** Erros reais (vendido menos previsto) do modelo escolhido: um percurso de 13 semanas por ensaio. */
  erros: number[][]
  /** Os mesmos erros divididos pela escala da previsão, para um erro do pico do verão não inflacionar a reserva de inverno. */
  relativos: number[][]
  expoente: number
  efeito: number | null
  ensaiosFeitos: number
}

export function origens(n: number): number[] {
  // Dois anos completos antes do primeiro ensaio, se houver dados para isso, para o modelo sazonal poder concorrer.
  const primeira = Math.max(n - H - MAX_ORIGENS + 1, n >= 2 * ANO + H + 15 ? 2 * ANO : 26)
  return Array.from({ length: n - H - primeira + 1 }, (_, k) => primeira + k)
}
/** Os ensaios que escolhem o modelo e os que o põem à prova não partilham nenhuma semana prevista. */
export function dividir(total: number): { escolha: number; prova: number } {
  const escolha = Math.max(1, Math.floor((total - H + 1) / 2))
  return { escolha, prova: escolha - 1 + H }
}

export function validar(vendas: number[], eventos: EventoIndice[], ids?: ModeloId[]) {
  const os = origens(vendas.length)
  const lista = ids ?? candidatos(limpar(vendas.slice(0, os[0]), eventos).y)
  const semDados = new Set(eventos.filter((e) => e.tipo === 'rutura').map((e) => e.i))
  const escalas = os.map((o) => {
    // Erro do ingénuo dentro do passado de cada ensaio: é a unidade do MASE.
    const { y } = limpar(vendas.slice(0, o), eventos), m = o > ANO + 8 ? ANO : 1
    let abs = 0, sq = 0
    for (let i = m; i < o; i++) { const e = y[i]! - y[i - m]!; abs += Math.abs(e); sq += e * e }
    return { abs: abs / (o - m) || 1, sq: sq / (o - m) || 1 }
  })
  const previsoes = new Map(lista.map((id) => [id, os.map((o) => preverCom(vendas.slice(0, o), eventos, id, H))]))
  const { escolha, prova } = dividir(os.length)
  const medir = (id: ModeloId, de: number, ate: number) => {
    let abs = 0, sq = 0, n = 0
    for (let k = de; k < ate; k++) for (let h = 0; h < H; h++) {
      const i = os[k]! + h
      if (semDados.has(i)) continue
      const e = vendas[i]! - previsoes.get(id)![k]![h]!
      abs += Math.abs(e) / escalas[k]!.abs; sq += (e * e) / escalas[k]!.sq; n++
    }
    return { mase: n ? abs / n : NaN, rmsse: n ? Math.sqrt(sq / n) : NaN }
  }
  const ensaios: Ensaio[] = lista.map((id) => { const e = medir(id, 0, escolha), p = medir(id, prova, os.length); return { modelo: id, mase: p.mase, rmsse: p.rmsse, maseEscolha: e.mase, rmsseEscolha: e.rmsse } })
  return { os, previsoes, ensaios, semDados }
}

/** Quantil dos erros observados. Para lá do maior erro visto, prolonga com a dispersão normal em vez de fingir certeza. */
export function quantil(valores: number[], p: number): number {
  const s = Float64Array.from(valores).sort(), n = s.length
  if (!n) return 0
  const pos = p * (n + 1) - 1
  if (pos >= 0 && pos <= n - 1) { const i = Math.floor(pos); return s[i]! + (pos - i) * ((s[i + 1] ?? s[i]!) - s[i]!) }
  const m = s.reduce((a, b) => a + b, 0) / n, dp = Math.sqrt(s.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1))
  const limite = pos < 0 ? 1 / (n + 1) : n / (n + 1)
  return (pos < 0 ? s[0]! : s[n - 1]!) + dp * (normalInversa(p) - normalInversa(limite))
}
/** Inversa da normal (aproximação de Acklam, erro relativo abaixo de 1,2e-9). */
export function normalInversa(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1) }
  if (p > 1 - 0.02425) return -normalInversa(1 - p)
  const q = p - 0.5, r = q * q
  return ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) / (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
}

export const escala = (previsto: number, expoente: number) => (Math.max(0, previsto) + 1) ** expoente
/**
 * Quanto cresce o erro com o volume: 0,5 é o acaso puro (raiz do volume), 1 é erro proporcional. Ajustado por mínimos
 * quadrados em logaritmos; sem variação de volume suficiente para o medir, fica 0,5.
 */
export function medirExpoente(previstos: number[], erros: number[]): number {
  const x = previstos.map((p) => Math.log(Math.max(0, p) + 1)), y = erros.map((e) => Math.log(Math.abs(e) + 0.5)), n = x.length
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0
  for (let i = 0; i < n; i++) { sxy += (x[i]! - mx) * (y[i]! - my); sxx += (x[i]! - mx) ** 2 }
  return Math.sqrt(sxx / n) < 0.3 ? 0.5 : Math.min(1, Math.max(0.5, sxy / sxx))
}

export function analisar(artigo: Pick<Artigo, 'id' | 'vendas'>, eventos: EventoIndice[]): Analise {
  const v = artigo.vendas
  const { os, previsoes, ensaios, semDados } = validar(v, eventos)
  const intermitente = intervaloMedio(limpar(v.slice(0, os[0]), eventos).y) > 1.32
  // Com muitas semanas a zero, o erro absoluto premeia quem prevê sempre zero; o quadrático não.
  const naEscolha = (e: Ensaio) => intermitente ? e.rmsseEscolha : e.maseEscolha, naProva = (e: Ensaio) => intermitente ? e.rmsse : e.mase
  const melhor = ensaios.reduce((a, b) => naEscolha(b) < naEscolha(a) ? b : a), base = ensaios.find((e) => e.modelo === 'ingenuo')!
  const feitas = previsoes.get(melhor.modelo)!
  const erros = feitas.map((p, k) => p.map((x, h) => semDados.has(os[k]! + h) ? 0 : v[os[k]! + h]! - x))
  const expoente = medirExpoente(feitas.flat(), erros.flat())
  const relativos = erros.map((e, k) => e.map((x, h) => x / escala(feitas[k]![h]!, expoente)))
  const futuro = preverCom(v, eventos, melhor.modelo, FUTURO)
  const faixa = (p: number) => Array.from({ length: H }, (_, h) => Math.max(0, futuro[h]! + quantil(relativos.flatMap((e) => e.slice(Math.max(0, h - 1), h + 2)), p) * escala(futuro[h]!, expoente)))
  return {
    id: artigo.id, intermitente, ensaios, escolhido: melhor.modelo, ganhou: melhor.modelo !== 'ingenuo' && naProva(melhor) < naProva(base), melhoria: 1 - naProva(melhor) / naProva(base),
    futuro, baixo: faixa(0.1), alto: faixa(0.9), erros, relativos, expoente, efeito: limpar(v, eventos).efeito, ensaiosFeitos: os.length,
  }
}
