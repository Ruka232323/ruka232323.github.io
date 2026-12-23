import { assinatura } from './motor'
import type { Correspondencia, Definicoes, Extrato, Fatura } from './tipos'
import type { EmTransito } from './saldos'

interface Decisoes { sugestoes: Correspondencia[]; confirmadas: Correspondencia[]; recusadas: string[]; avisos: Record<string, string> }
export interface Trabalho extends Decisoes {
  extrato: Extrato
  faturas: Fatura[]
  /** Saldo contabilístico antes de lançar este extrato. */
  partida: number
  transito: EmTransito[]
  definicoes: Definicoes
  avisosLeitura: string[]
  /** Fotografias das decisões anteriores, para desfazer. */
  historico: { decisoes: Decisoes; acao: string }[]
  /** Última ação, lida em voz alta pelos leitores de ecrã. */
  mensagem: string
}
export type Acao =
  | { tipo: 'abrir'; trabalho: Trabalho }
  | { tipo: 'confirmar'; ids: string[] }
  | { tipo: 'recusar'; id: string }
  | { tipo: 'reabrir'; id: string }
  | { tipo: 'manual'; correspondencia: Correspondencia }
  | { tipo: 'sugestoes'; sugestoes: Correspondencia[]; avisos: Record<string, string>; definicoes: Definicoes }
  | { tipo: 'desfazer' }
  | { tipo: 'partida'; valor: number }
  | { tipo: 'transito'; itens: EmTransito[] }

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function reduzir(t: Trabalho | null, a: Acao): Trabalho | null {
  if (a.tipo === 'abrir') return a.trabalho
  if (!t) return t
  const mudar = (d: Partial<Decisoes>, acao: string): Trabalho => {
    const { sugestoes, confirmadas, recusadas, avisos } = t
    return { ...t, ...d, mensagem: acao, historico: [...t.historico.slice(-99), { decisoes: { sugestoes, confirmadas, recusadas, avisos }, acao }] }
  }
  switch (a.tipo) {
    case 'confirmar': {
      const ids = new Set(a.ids), novas = t.sugestoes.filter((s) => ids.has(s.id))
      return novas.length ? mudar({ sugestoes: t.sugestoes.filter((s) => !ids.has(s.id)), confirmadas: [...t.confirmadas, ...novas] }, `${plural(novas.length, 'correspondência confirmada', 'correspondências confirmadas')}`) : t
    }
    case 'recusar': {
      const s = t.sugestoes.find((x) => x.id === a.id)
      return s ? mudar({ sugestoes: t.sugestoes.filter((x) => x !== s), recusadas: [...t.recusadas, assinatura(s)], avisos: { ...t.avisos, ...Object.fromEntries(s.movimentos.map((m) => [m, 'Sugestão recusada.'])) } }, 'Sugestão recusada. O movimento passou para os que estão por resolver') : t
    }
    case 'reabrir': {
      const c = t.confirmadas.find((x) => x.id === a.id)
      if (!c) return t
      const confirmadas = t.confirmadas.filter((x) => x !== c)
      return c.etapa === 'manual' ? mudar({ confirmadas }, 'Correspondência anulada. Os movimentos estão por resolver') : mudar({ confirmadas, sugestoes: [...t.sugestoes, c] }, 'Correspondência reaberta. Voltou para os que estão a confirmar')
    }
    case 'manual': {
      // O que se faz à mão prevalece: as sugestões que usem as mesmas faturas ou movimentos deixam de valer.
      const c = a.correspondencia, ms = new Set(c.movimentos)
      const avisos = { ...t.avisos }
      for (const m of c.movimentos) delete avisos[m]
      return mudar({ confirmadas: [...t.confirmadas, c], sugestoes: t.sugestoes.filter((s) => !s.movimentos.some((m) => ms.has(m))), avisos }, 'Correspondência feita à mão e confirmada')
    }
    case 'sugestoes': return { ...mudar({ sugestoes: a.sugestoes, avisos: a.avisos }, `${plural(a.sugestoes.length, 'sugestão encontrada', 'sugestões encontradas')}`), definicoes: a.definicoes }
    case 'desfazer': {
      const u = t.historico[t.historico.length - 1]
      return u ? { ...t, ...u.decisoes, historico: t.historico.slice(0, -1), mensagem: `Desfeito: ${u.acao.toLowerCase()}` } : t
    }
    case 'partida': return { ...t, partida: a.valor }
    case 'transito': return { ...t, transito: a.itens }
  }
}
