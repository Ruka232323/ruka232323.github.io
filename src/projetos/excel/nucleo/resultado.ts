import type { Escolha, Grupo } from './duplicados'
import type { Alteracao, Limpeza, Pendente } from './limpar'
import { regra } from './regras'
import { iguais, letra, mostrar, vazia, type Celula, type Tabela, type TipoColuna } from './tipos'

export interface Decisao { acao: 'juntar' | 'separar'; /** Linhas retiradas do grupo por serem outra pessoa. */ fora: number[]; escolhas: Record<number, Escolha> }
export type Decisoes = Record<string, Decisao>
export interface Opcoes { /** Tipos cujos problemas mandam a linha para os rejeitados. */ rejeitar: TipoColuna[] }

export interface LinhaRegisto { celula: string; linha: number; coluna: string; antes: Celula; depois: Celula; regra: string }
export interface LinhaRejeitada { linha: number; motivo: string; valores: Celula[] }
export interface Resultado {
  cabecalhos: string[]; tipos: TipoColuna[]
  limpos: { linha: number; valores: Celula[]; porConfirmar: Pendente[] }[]
  registo: LinhaRegisto[]; rejeitados: LinhaRejeitada[]; gruposJuntos: number
}

/** Cada linha de entrada sai uma única vez: ou nos dados limpos, ou nos rejeitados com o motivo. */
export function construir(t: Tabela, l: Limpeza, tipos: TipoColuna[], grupos: Grupo[], decisoes: Decisoes, opcoes: Opcoes): Resultado {
  const numero = (i: number) => t.numeros[i]!
  const linhas = l.linhas.map((x) => [...x])
  const registo: LinhaRegisto[] = l.alteracoes.map((a: Alteracao) => ({
    celula: `${letra(a.coluna)}${numero(a.linha)}`, linha: numero(a.linha), coluna: t.cabecalhos[a.coluna]!, antes: a.antes, depois: a.depois,
    regra: a.regra === 'manual' ? 'Correção manual' : regra(a.regra)!.nome,
  }))
  const rejeitados = new Map<number, string>()
  const pendentes = Map.groupBy(l.pendentes, (p) => p.linha)
  const origem = new Map<string, number>()
  let gruposJuntos = 0

  for (const g of grupos) {
    const d = decisoes[g.id]
    if (d?.acao !== 'juntar') continue
    const membros = g.linhas.filter((x) => !d.fora.includes(x))
    if (membros.length < 2) continue
    gruposJuntos++
    const fica = membros[0]!
    for (const c of tipos.keys()) {
      const e = d.escolhas[c] ?? fica
      let v: Celula, nota: string
      if (e === 'soma') {
        const ns = membros.map((m) => l.linhas[m]![c]).filter((x): x is number => typeof x === 'number')
        v = Math.round(ns.reduce((a, b) => a + b, 0) * 100) / 100
        nota = `Duplicados: soma das linhas ${membros.map(numero).join(', ')}`
      } else {
        const de = membros.includes(e) ? e : fica
        v = l.linhas[de]![c]!
        nota = `Duplicados: valor da linha ${numero(de)}`
        origem.set(`${fica}:${c}`, de)
      }
      const antes = linhas[fica]![c]!
      if (!iguais(antes, v)) registo.push({ celula: `${letra(c)}${numero(fica)}`, linha: numero(fica), coluna: t.cabecalhos[c]!, antes, depois: v, regra: nota })
      linhas[fica]![c] = v
    }
    for (const m of membros.slice(1)) rejeitados.set(m, `Duplicado da linha ${numero(fica)}`)
  }

  const colunaNome = tipos.indexOf('nome')
  const limpos: Resultado['limpos'] = []
  linhas.forEach((valores, i) => {
    if (rejeitados.has(i)) return
    if (valores.every(vazia)) { rejeitados.set(i, 'Linha sem dados'); return }
    if (colunaNome >= 0 && vazia(valores[colunaNome]!)) { rejeitados.set(i, 'Sem nome'); return }
    // Depois de juntar, o problema de cada campo é o da linha de onde veio o valor.
    const porConfirmar = tipos.flatMap((_, c) => {
      const de = origem.get(`${i}:${c}`) ?? i
      return (pendentes.get(de) ?? []).filter((p) => p.coluna === c)
    })
    const grave = porConfirmar.find((p) => opcoes.rejeitar.includes(tipos[p.coluna]!))
    if (grave) { rejeitados.set(i, `${grave.problema}: ${mostrar(grave.valor)}`); return }
    limpos.push({ linha: numero(i), valores, porConfirmar })
  })
  registo.sort((a, b) => a.linha - b.linha)
  return {
    cabecalhos: t.cabecalhos, tipos, limpos, registo, gruposJuntos,
    rejeitados: [...rejeitados].sort((a, b) => a[0] - b[0]).map(([i, motivo]) => ({ linha: numero(i), motivo, valores: t.linhas[i]! })),
  }
}
