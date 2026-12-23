import type { Artigo } from './tipos'
import { escala, quantil, type Analise } from './validacao'

/** Gerador com semente (mulberry32). Vive aqui porque o worker não pode importar o módulo da interface. */
function semente(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Custo de fazer uma encomenda e custo anual de ter um euro parado em stock. */
export const CUSTO_ENCOMENDA = 12
export const CUSTO_STOCK = 0.2
export type Situacao = 'encomendar' | 'breve' | 'ok' | 'excesso'
export interface Plano {
  /** Prazo do fornecedor em semanas inteiras. */
  prazo: number
  procura: number
  seguranca: number
  ponto: number
  lote: number
  semanasLote: number
  nivel: number
  posicao: number
  /** Dias até a posição de stock chegar ao ponto de encomenda. Zero: encomendar hoje. */
  dias: number
  encomendar: number
  coberturaSemanas: number
  excesso: number
  /** Probabilidade de faltar stock antes de chegar uma encomenda feita hoje. */
  risco: number
  situacao: Situacao
  consumoAno: number
}
export const arredondar = (q: number, a: Pick<Artigo, 'minimo' | 'multiplo'>) => q <= 0 ? 0 : Math.ceil(Math.max(q, a.minimo) / a.multiplo - 1e-9) * a.multiplo
const soma = (v: number[], de: number, ate: number) => { let s = 0; for (let i = de; i < ate; i++) s += v[Math.min(i, v.length - 1)]!; return s }

export type Previsao = Pick<Analise, 'futuro' | 'relativos' | 'expoente'>
const semanasDe = (dias: number) => Math.min(13, Math.max(1, Math.ceil(dias / 7)))
/**
 * Quanto a posição já desceu abaixo do ponto quando se repara nisso, porque a lista é revista uma vez por semana.
 * Parte de uma encomenda acabada de fazer e desconta semanas de venda até gastar o lote: o que passa é o atraso. Com
 * lotes de poucas semanas não é meia semana em média, é quase zero ou quase uma semana inteira. Devolve cinco cenários.
 */
export function atrasoDeRevisao(percursos: number[][], lote: number): number[] {
  const atrasos = percursos.map((p, k) => {
    let gasto = 0, h = 0, atual = p
    for (let passos = 0; gasto < lote && passos < 200; passos++) {
      if (h >= atual.length) { h = 0; atual = percursos[(k * 7 + passos) % percursos.length]! }
      gasto += atual[h++]!
    }
    return Math.max(0, gasto - lote)
  })
  return [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => quantil(atrasos, p))
}
/** Procura prevista e reserva para uma encomenda decidida na semana i. A reserva acompanha a época do ano. */
export function necessidade(a: Artigo, an: Previsao, i: number, prazo: number, nivel: number, semanas: number): { procura: number; seguranca: number; ponto: number } {
  const f = an.futuro, em = (k: number) => f[Math.min(k, f.length - 1)]!
  const base = escala(em(i), an.expoente), lote = Math.max(soma(f, i + prazo, i + prazo + semanas) + a.multiplo / 2, a.minimo - em(i) / 2, 1)
  const espera = atrasoDeRevisao(an.relativos.map((e) => e.map((x) => Math.max(0, em(i) + x * base))), lote)
  const escalas = Array.from({ length: prazo }, (_, h) => escala(em(i + h), an.expoente))
  const meia = em(i) / 2
  const desvios = an.relativos.flatMap((e) => { const s = escalas.reduce((t, x, h) => t + x * (e[h] ?? 0), 0); return espera.map((u) => s + u - meia) })
  const procura = soma(f, i, i + prazo) + meia, seguranca = Math.max(0, quantil(desvios, nivel))
  return { procura, seguranca, ponto: Math.ceil(procura + seguranca) }
}
/** Semanas de venda que cada encomenda cobre: o lote económico, traduzido em tempo para acompanhar a época. */
function semanasPorLote(a: Artigo, consumoAno: number): number {
  const economico = Math.sqrt((2 * consumoAno * CUSTO_ENCOMENDA) / (CUSTO_STOCK * a.custo))
  // Um artigo barato teria um lote para anos; meio ano é o máximo que faz sentido guardar.
  return consumoAno ? Math.round(Math.min(26, Math.max(2, (economico / consumoAno) * 52))) : 2
}

export function planear(a: Artigo, an: Previsao, nivel: number, prazoDias = a.prazoDias): Plano {
  const prazo = semanasDe(prazoDias), f = an.futuro, consumoAno = soma(f, 0, 52), semanas = semanasPorLote(a, consumoAno)
  const { procura, seguranca, ponto } = necessidade(a, an, 0, prazo, nivel, semanas)
  const lote = arredondar(Math.max(1, soma(f, prazo, prazo + semanas)), a)
  const posicao = a.stock + a.encomendado
  let dias = 0
  if (posicao > ponto) {
    let resta = posicao, antes = posicao - ponto
    dias = f.length * 7
    for (let i = 1; i < f.length; i++) {
      resta -= f[i - 1]!
      const folga = resta - necessidade(a, an, i, prazo, nivel, semanas).ponto
      if (folga <= 0) { dias = Math.max(1, Math.floor((i - 1 + antes / (antes - folga)) * 7)); break }
      antes = folga
    }
  }
  let cobertura = f.length
  for (let i = 0, s = 0; i < f.length; i++) { if (s + f[i]! >= posicao) { cobertura = i + (f[i]! > 0 ? Math.max(0, posicao - s) / f[i]! : 0); break } s += f[i]! }
  const excesso = Math.max(0, posicao - ponto - lote)
  const riscos = an.relativos.map((e) => soma(f, 0, prazo) + e.slice(0, prazo).reduce((s, x, h) => s + x * escala(f[h]!, an.expoente), 0))
  const situacao: Situacao = dias === 0 ? 'encomendar' : excesso > (consumoAno / 52) * 8 && dias > 60 ? 'excesso' : dias <= 14 ? 'breve' : 'ok'
  return {
    prazo, procura, seguranca, ponto, lote, semanasLote: semanas, posicao, dias, nivel, encomendar: dias === 0 ? arredondar(ponto + lote - posicao, a) : 0,
    coberturaSemanas: cobertura, excesso, risco: riscos.filter((r) => r > posicao).length / Math.max(1, riscos.length), situacao, consumoAno,
  }
}

export interface Simulacao { corridas: number; ciclos: number; servico: number; satisfeita: number; stockMedio: number; capital: number; custoAno: number }
/**
 * Um ano de vendas repetido muitas vezes com a política calculada. A procura é a previsão mais um percurso de erros
 * que aconteceu mesmo nos ensaios, sorteado de novo em cada encomenda.
 */
export function simular(a: Artigo, an: Previsao, plano: Plano, corridas = 600, raiz = 2024): Simulacao {
  const r = semente(raiz), prazo = plano.prazo, f = an.futuro, SEMANAS = 52
  const pontos = Array.from({ length: SEMANAS + 1 }, (_, t) => necessidade(a, an, t, prazo, plano.nivel, plano.semanasLote).ponto)
  const lotes = pontos.map((_, t) => soma(f, t + prazo, t + prazo + plano.semanasLote))
  const sortear = () => an.relativos[Math.floor(r() * an.relativos.length)] ?? [0]
  let ciclos = 0, semFalha = 0, pedida = 0, servida = 0, stockTotal = 0
  for (let c = 0; c < corridas; c++) {
    let mao = plano.ponto + Math.floor(r() * plano.lote)
    const caminho: { chega: number; q: number; falhou: boolean }[] = []
    let percurso = sortear(), h = 0
    for (let t = 0; t < SEMANAS; t++) {
      while (caminho.length && caminho[0]!.chega === t) { const e = caminho.shift()!; mao += e.q; ciclos++; if (!e.falhou) semFalha++ }
      if (h >= percurso.length) { percurso = sortear(); h = 0 }
      const procura = Math.max(0, Math.round(f[t]! + (percurso[h++] ?? 0) * escala(f[t]!, an.expoente)))
      const sai = Math.min(mao, procura)
      if (sai < procura && caminho[0]) caminho[0].falhou = true
      pedida += procura; servida += sai; stockTotal += mao - sai / 2; mao -= sai
      const posicao = mao + caminho.reduce((s, e) => s + e.q, 0), ponto = pontos[t + 1]!
      if (posicao <= ponto) { caminho.push({ chega: t + 1 + prazo, q: arredondar(ponto + lotes[t + 1]! - posicao, a), falhou: false }); percurso = sortear(); h = 0 }
    }
  }
  const stockMedio = stockTotal / (corridas * SEMANAS)
  return { corridas, ciclos, servico: ciclos ? semFalha / ciclos : 1, satisfeita: pedida ? servida / pedida : 1, stockMedio, capital: stockMedio * a.custo, custoAno: stockMedio * a.custo * CUSTO_STOCK }
}

export interface Classe { abc: 'A' | 'B' | 'C'; xyz: 'X' | 'Y' | 'Z'; valorAno: number; erroRelativo: number }
/** ABC pelo valor consumido num ano (80% e 95%). XYZ pelo erro real da previsão face à venda média: mede o que é difícil de prever, não o que varia com a época. */
export function classificar(artigos: Artigo[], analises: Map<string, Analise>): Map<string, Classe> {
  const linhas = artigos.map((a) => {
    const ano = a.vendas.slice(-52), media = ano.reduce((s, v) => s + v, 0) / Math.max(1, ano.length), erros = analises.get(a.id)?.erros.flatMap((e) => e.slice(0, 4)) ?? []
    return { id: a.id, valorAno: media * 52 * a.custo, erroRelativo: media ? Math.sqrt(erros.reduce((s, e) => s + e * e, 0) / Math.max(1, erros.length)) / media : 9 }
  }).sort((x, y) => y.valorAno - x.valorAno)
  const total = linhas.reduce((s, l) => s + l.valorAno, 0) || 1
  let antes = 0
  return new Map(linhas.map((l) => {
    const abc = antes < 0.8 ? 'A' as const : antes < 0.95 ? 'B' as const : 'C' as const
    antes += l.valorAno / total
    return [l.id, { abc, xyz: l.erroRelativo <= 0.35 ? 'X' as const : l.erroRelativo <= 0.8 ? 'Y' as const : 'Z' as const, valorAno: l.valorAno, erroRelativo: l.erroRelativo }]
  }))
}
