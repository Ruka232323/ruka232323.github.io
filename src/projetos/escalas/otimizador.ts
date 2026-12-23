import type { Highs } from 'highs'
import { construir } from './modelo'
import type { Escala, Fixos, Problema } from './tipos'

export interface Progresso { fase: 'cobertura' | 'qualidade'; escala: Escala }
export interface Resultado { escala: Escala; faltas: number; pontos: number; otimo: boolean; diferenca: number; segundos: number; variaveis: number; restricoes: number }

/**
 * Resolve em duas fases. Primeiro encontra o menor número de lugares vazios que as regras permitem;
 * depois, sem os aumentar, procura a escala com menos pontos. Assim nunca há um simples "impossível".
 * Devolve null só quando os turnos fixados à mão já violam uma regra.
 */
export function otimizar(highs: Highs, pr: Problema, atual: Escala, fixos: Fixos, limite = 20, progresso?: (p: Progresso) => void): Resultado | null {
  const modelo = construir(pr, atual, fixos)
  const inicio = Date.now()
  const { modelStatus, callbackType } = highs.constants
  const resolver = (dados: ReturnType<typeof modelo.qualidade>, fase: Progresso['fase'], segundos: number, partida?: ArrayLike<number>) =>
    highs.withModel(dados, (m) => {
      m.options.set({ output_flag: false, time_limit: segundos, mip_rel_gap: 0, mip_abs_gap: 0.9, random_seed: 1 })
      if (partida) m.setSolution({ colValue: Float64Array.from(partida) })
      m.run(progresso && { [callbackType.mipImprovingSolution]: (e: { data: { mip_solution?: Float64Array } }) => { if (e.data.mip_solution) progresso({ fase, escala: modelo.ler(e.data.mip_solution) }) } })
      const estado = m.getModelStatus()
      if (estado === modelStatus.infeasible) return null
      const valor = m.getObjectiveValue()
      if (!Number.isFinite(valor) || (estado !== modelStatus.optimal && estado !== modelStatus.timeLimit)) return null
      return { valor, otimo: estado === modelStatus.optimal, colunas: m.getSolution().colValue, diferenca: Number(m.info.get('mip_gap')) }
    })

  const a = resolver(modelo.cobertura, 'cobertura', limite / 2)
  if (!a) return null
  const faltas = Math.round(a.valor)
  const dados = modelo.qualidade(faltas)
  const b = resolver(dados, 'qualidade', Math.max(1, limite - (Date.now() - inicio) / 1000), a.colunas)
  const fim = b ?? a
  return { escala: modelo.ler(fim.colunas), faltas, pontos: b ? Math.round(b.valor * 100) / 100 : Infinity, otimo: a.otimo && !!b?.otimo, diferenca: b?.diferenca ?? 1, segundos: (Date.now() - inicio) / 1000, variaveis: dados.numCols, restricoes: dados.numRows }
}
