import type { Coluna, Tarefa } from './esquemas'

/** Regras que o servidor e a tela do Quadro compartilham. Sem zod aqui: este arquivo vai para a página. */
export const PASSO = 1024
export const ORDEM_MAX = 1e9
const posicao: Record<Coluna, number> = { afazer: 0, fazendo: 1, feito: 2 }

export type Chave = Pick<Tarefa, 'coluna' | 'ordem' | 'id'>
/** Ordem total: coluna, ordem e, em empate, id. A paginação depende de não haver empates. */
export const comparar = (a: Chave, b: Chave) =>
  posicao[a.coluna] - posicao[b.coluna] || a.ordem - b.ordem || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export function combina(t: Pick<Tarefa, 'titulo' | 'descricao'>, q: string) {
  const alvo = normalizar(q.trim())
  return !alvo || normalizar(`${t.titulo}\n${t.descricao}`).includes(alvo)
}

export const fimDaColuna = (tarefas: readonly Tarefa[], coluna: Coluna) =>
  tarefas.reduce((m, t) => (t.coluna === coluna ? Math.max(m, t.ordem) : m), 0) + PASSO
