import type { Coluna, MudancaTarefa, Tarefa } from '../../../server/esquemas'
import { comparar, ORDEM_MAX, PASSO } from '../../../server/tarefas'

export const COLUNAS: readonly Coluna[] = ['afazer', 'fazendo', 'feito']
/** Lugar no quadro: antes de outra tarefa, ou no fim da coluna (null). */
export interface Posicao { coluna: Coluna; antesDe: string | null }
export interface Alteracao { id: string; mudanca: MudancaTarefa }
export type Direcao = 'cima' | 'baixo' | 'esquerda' | 'direita'

const vizinhas = (tarefas: readonly Tarefa[], coluna: Coluna, semId: string) =>
  tarefas.filter((t) => t.coluna === coluna && t.id !== semId).sort(comparar)
const indiceDe = (lista: readonly Tarefa[], antesDe: string | null) => {
  const i = lista.findIndex((t) => t.id === antesDe)
  return i < 0 ? lista.length : i
}

/**
 * Traduz "solte aqui" em gravações. Quase sempre é uma só: a tarefa recebe um
 * número entre as vizinhas. Quando não cabe mais nenhum, a coluna é renumerada.
 */
export function planejar(tarefas: readonly Tarefa[], id: string, destino: Posicao): Alteracao[] {
  const atual = tarefas.find((t) => t.id === id)
  if (!atual || destino.antesDe === id) return []
  const lista = vizinhas(tarefas, destino.coluna, id)
  const i = indiceDe(lista, destino.antesDe)
  const mesma = atual.coluna === destino.coluna
  if (mesma && i === lista.filter((t) => comparar(t, atual) < 0).length) return []

  const coluna = mesma ? {} : { coluna: destino.coluna }
  const antes = lista[i - 1]?.ordem
  const depois = lista[i]?.ordem
  const ordem = antes === undefined ? (depois === undefined ? PASSO : depois - PASSO) : depois === undefined ? antes + PASSO : (antes + depois) / 2
  const cabe = (antes === undefined || ordem > antes) && (depois === undefined || ordem < depois) && Math.abs(ordem) <= ORDEM_MAX
  if (cabe) return [{ id, mudanca: { ...coluna, ordem } }]

  return lista.toSpliced(i, 0, atual).flatMap((t, k) => {
    const nova = (k + 1) * PASSO
    if (t.id === id) return [{ id, mudanca: { ...coluna, ordem: nova } }]
    return t.ordem === nova ? [] : [{ id: t.id, mudanca: { ordem: nova } }]
  })
}

/** Próxima posição pelas setas, ou null na borda. `tarefas` são as que estão à vista. */
export function passo(tarefas: readonly Tarefa[], id: string, de: Posicao, direcao: Direcao): Posicao | null {
  const lista = vizinhas(tarefas, de.coluna, id)
  const i = indiceDe(lista, de.antesDe)
  if (direcao === 'cima' || direcao === 'baixo') {
    const j = i + (direcao === 'cima' ? -1 : 1)
    return j < 0 || j > lista.length ? null : { coluna: de.coluna, antesDe: lista[j]?.id ?? null }
  }
  const coluna = COLUNAS[COLUNAS.indexOf(de.coluna) + (direcao === 'esquerda' ? -1 : 1)]
  return coluna ? { coluna, antesDe: vizinhas(tarefas, coluna, id)[i]?.id ?? null } : null
}

/** Onde a tarefa está agora, como posição. */
export function posicaoAtual(tarefas: readonly Tarefa[], id: string): Posicao | null {
  const atual = tarefas.find((t) => t.id === id)
  return atual ? { coluna: atual.coluna, antesDe: vizinhas(tarefas, atual.coluna, id).find((t) => comparar(t, atual) > 0)?.id ?? null } : null
}

export const alvoEm = (y: number, caixas: readonly { id: string; meio: number }[]) => caixas.find((c) => y < c.meio)?.id ?? null
