import { euros } from './motor'
import type { Centimos, Correspondencia, Destino, Fatura, Movimento } from './tipos'

export type Tratamento = 'parcial' | 'comissao' | 'adiantamento'
export const TRATAMENTOS: Record<Tratamento, string> = { parcial: 'Fica em aberto na fatura', comissao: 'Lançar como comissão ou despesa', adiantamento: 'Registar como adiantamento' }
export const CATEGORIAS = ['Comissões bancárias', 'Imposto do selo', 'Juros', 'Ordenados', 'Segurança Social', 'Impostos', 'Transferência entre contas', 'Outro']

/** O que se pode fazer à diferença entre os movimentos e as faturas escolhidos. Lista vazia: não há nada que faça sentido. */
export function tratamentos(movimento: Centimos, faturas: Centimos[]): Tratamento[] {
  const soma = faturas.reduce((s, v) => s + v, 0)
  if (movimento === soma || !faturas.length || Math.sign(movimento) !== Math.sign(soma)) return []
  if (Math.abs(movimento) > Math.abs(soma)) return ['adiantamento', 'comissao']
  // Com notas de crédito pelo meio não se sabe que parte ficou por pagar.
  return faturas.every((v) => Math.sign(v) === Math.sign(movimento)) ? ['parcial', 'comissao'] : ['comissao']
}

export function corresponder(ms: Movimento[], fs: Fatura[], resto: Map<string, Centimos>, tratamento?: Tratamento): Correspondencia {
  const valor = ms.reduce((s, m) => s + m.valor, 0)
  const abertos = fs.map((f) => resto.get(f.id)!)
  const soma = abertos.reduce((s, v) => s + v, 0)
  const possiveis = tratamentos(valor, abertos)
  if (!ms.length || !fs.length) throw new Error('Escolha pelo menos um movimento e uma fatura.')
  if (valor !== soma && (!tratamento || !possiveis.includes(tratamento))) throw new Error('Diga o que fazer à diferença.')
  let faturas = fs.map((f) => ({ fatura: f.id, valor: resto.get(f.id)! }))
  if (valor !== soma && tratamento === 'parcial') {
    // Paga por ordem de vencimento até o dinheiro acabar.
    let sobra = valor
    faturas = [...fs].sort((a, b) => a.vencimento.localeCompare(b.vencimento)).flatMap((f) => {
      const v = Math.sign(sobra) * Math.min(Math.abs(sobra), Math.abs(resto.get(f.id)!))
      sobra -= v
      return v ? [{ fatura: f.id, valor: v }] : []
    })
  }
  const diferenca = valor - faturas.reduce((s, f) => s + f.valor, 0)
  const destino: Destino = diferenca === 0 ? 'nenhum' : tratamento === 'adiantamento' ? 'adiantamento' : 'comissao'
  return { id: `manual:${ms.map((m) => m.id).join('+')}`, movimentos: ms.map((m) => m.id), faturas, diferenca, destino, etapa: 'manual', confianca: 100, avisos: [], motivos: ['Correspondência feita à mão.', ...(diferenca ? [`Diferença de ${euros(diferenca)}: ${TRATAMENTOS[tratamento!].toLowerCase()}.`] : [])] }
}

export function semFatura(ms: Movimento[], categoria: string): Correspondencia {
  return { id: `manual:${ms.map((m) => m.id).join('+')}`, movimentos: ms.map((m) => m.id), faturas: [], diferenca: ms.reduce((s, m) => s + m.valor, 0), destino: 'despesa', categoria, etapa: 'manual', confianca: 100, avisos: [], motivos: ['Lançado à mão, sem fatura.'] }
}
