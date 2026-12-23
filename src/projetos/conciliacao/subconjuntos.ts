import type { Centimos } from './tipos'

export interface Limites { maxItens: number; maxTamanho: number; maxPassos: number; maxSolucoes: number }
export const LIMITES: Limites = { maxItens: 24, maxTamanho: 10, maxPassos: 60_000, maxSolucoes: 12 }
export interface Solucoes {
  /** Posições na lista recebida, por ordem crescente. */
  solucoes: { indices: number[]; soma: Centimos }[]
  /** Falso quando se atingiu um limite: podem existir outras combinações. */
  completa: boolean
}

/**
 * Combinações de dois ou mais valores cuja soma cai entre minimo e maximo. Os valores podem ser negativos (notas de crédito).
 * A procura corta um ramo quando nem somando tudo o que falta se chega ao intervalo, e para ao fim de um número fixo de passos:
 * sem isso, 40 faturas dariam mais de um bilião de combinações.
 */
export function combinacoes(valores: Centimos[], minimo: Centimos, maximo: Centimos, limites: Partial<Limites> = {}): Solucoes {
  const l = { ...LIMITES, ...limites }
  // Primeiro os maiores: a soma aproxima-se depressa do alvo e os cortes acontecem mais cedo.
  const ordem = valores.map((_, i) => i).slice(0, l.maxItens).sort((a, b) => Math.abs(valores[b]!) - Math.abs(valores[a]!))
  const n = ordem.length
  const positivo = new Array<number>(n + 1).fill(0), negativo = new Array<number>(n + 1).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    const v = valores[ordem[i]!]!
    positivo[i] = positivo[i + 1]! + Math.max(0, v)
    negativo[i] = negativo[i + 1]! + Math.min(0, v)
  }
  const solucoes: Solucoes['solucoes'] = [], escolhidos: number[] = []
  let passos = 0, completa = valores.length <= l.maxItens
  const descer = (i: number, soma: Centimos) => {
    if (solucoes.length >= l.maxSolucoes || ++passos > l.maxPassos) { completa = false; return }
    if (escolhidos.length >= 2 && soma >= minimo && soma <= maximo) solucoes.push({ indices: [...escolhidos].sort((a, b) => a - b), soma })
    if (escolhidos.length === l.maxTamanho) return
    for (let j = i; j < n; j++) {
      if (soma + positivo[j]! < minimo || soma + negativo[j]! > maximo) return
      escolhidos.push(ordem[j]!)
      descer(j + 1, soma + valores[ordem[j]!]!)
      escolhidos.pop()
      if (solucoes.length >= l.maxSolucoes || passos > l.maxPassos) return
    }
  }
  descer(0, 0)
  return { solucoes, completa }
}
