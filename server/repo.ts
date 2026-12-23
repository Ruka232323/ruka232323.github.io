import type { Tarefa } from './esquemas'

export interface Mudanca<T> { salvar?: Tarefa[]; apagar?: string[]; valor: T }

/**
 * Armazenamento mínimo. `mudar` é atômico: ninguém escreve entre a leitura e a
 * gravação, e se `decidir` lançar um erro nada é gravado. As regras ficam na app.
 */
export interface Repositorio {
  ler(): Promise<Tarefa[]>
  mudar<T>(decidir: (todas: readonly Tarefa[]) => Mudanca<T>): Promise<T>
}

export function aplicar(todas: readonly Tarefa[], { salvar = [], apagar = [] }: Mudanca<unknown>): Tarefa[] {
  const mapa = new Map(todas.map((t) => [t.id, t]))
  for (const id of apagar) mapa.delete(id)
  for (const t of salvar) mapa.set(t.id, t)
  return [...mapa.values()]
}

export function memoria(inicial: Tarefa[]): Repositorio {
  let todas = inicial
  return {
    ler: async () => todas,
    mudar: async (decidir) => {
      const m = decidir(todas)
      todas = aplicar(todas, m)
      return m.valor
    },
  }
}
