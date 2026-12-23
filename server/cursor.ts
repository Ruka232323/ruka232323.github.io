import { z } from 'zod'
import { COLUNAS, id } from './esquemas'
import type { Chave } from './tarefas'

const formato = z.tuple([z.enum(COLUNAS), z.number(), id])

/** O cursor guarda a posição da última tarefa entregue, não um número de página. */
export const cifrar = (t: Chave) => btoa(JSON.stringify([t.coluna, t.ordem, t.id])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function decifrar(cursor: string): Chave | null {
  try {
    const [coluna, ordem, id] = formato.parse(JSON.parse(atob(cursor.replace(/-/g, '+').replace(/_/g, '/'))))
    return { coluna, ordem, id }
  } catch { return null }
}
