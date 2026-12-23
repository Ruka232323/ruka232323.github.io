/**
 * Escreve a escala como um modelo inteiro misto. Não conhece o HiGHS: devolve uma matriz por linhas.
 *
 * Variáveis principais: x[pessoa, dia, turno] = 1 se a pessoa trabalha nesse turno.
 * Regras legais e indisponibilidades são restrições. O resto entra no objetivo, com pontos.
 */
import type { ModelData, VariableType } from 'highs'
import { CRITERIOS, FUNCOES, HORARIOS, SEMANA, TURNOS, chave, diasContrato, horasDia, type Criterio, type Escala, type Fixos, type Funcao, type Problema, type Turno } from './tipos'

const INF = Infinity
/** Quanto pesa cada lugar vazio na primeira fase. Decrescente, como a ordem de preenchimento da cobertura. */
export const PESO_FALTA: Record<Funcao, number> = { responsavel: 5, caixa: 3, atendimento: 2 }

class Construtor {
  custo: number[] = []; min: number[] = []; max: number[] = []; inteira: number[] = []
  linhaMin: number[] = []; linhaMax: number[] = []
  inicios: number[] = [0]; indices: number[] = []; valores: number[] = []
  variavel(min: number, max: number, inteira: boolean, custo = 0) {
    this.min.push(min); this.max.push(max); this.inteira.push(inteira ? 1 : 0); this.custo.push(custo)
    return this.custo.length - 1
  }
  restricao(min: number, termos: [variavel: number, coeficiente: number][], max: number) {
    for (const [v, c] of termos) { this.indices.push(v); this.valores.push(c) }
    this.inicios.push(this.indices.length); this.linhaMin.push(min); this.linhaMax.push(max)
  }
  dados(custo: number[]): ModelData {
    return {
      numCols: this.custo.length, numRows: this.linhaMin.length, colCost: custo, colLower: this.min, colUpper: this.max,
      rowLower: this.linhaMin, rowUpper: this.linhaMax, integrality: this.inteira as VariableType[],
      matrix: { format: 'csr', numRows: this.linhaMin.length, numCols: this.custo.length, starts: this.inicios, indices: this.indices, values: this.valores },
    }
  }
}

export interface Modelo {
  /** Fase 1: preencher o máximo de lugares. */
  cobertura: ModelData
  /** Fase 2: com as faltas no mínimo encontrado, reduzir os pontos. */
  qualidade: (faltasMinimas: number) => ModelData
  ler: (solucao: ArrayLike<number>) => Escala
}

export function construir(pr: Problema, atual: Escala, fixos: Fixos): Modelo {
  const m = new Construtor()
  const peso = (c: Criterio) => CRITERIOS[c].pontos * pr.pesos[c]
  const x = new Map<string, Record<Turno, number>>()
  const de = (id: string, d: number) => x.get(chave(id, d))!
  const presenca = (id: string, d: number): [number, number][] => TURNOS.map((t) => [de(id, d)[t], 1])

  for (const p of pr.equipa) {
    const h = horasDia(p.contrato)
    for (const d of SEMANA) {
      const fixo = fixos.has(chave(p.id, d))
      const vars = Object.fromEntries(TURNOS.map((t) => {
        const proibido = p.ausente.includes(d) || p.indisponivel.some((i) => i.dia === d && i.turno === t)
        const escolhido = atual[p.id]![d] === t
        return [t, m.variavel(fixo && escolhido ? 1 : 0, proibido || (fixo && !escolhido) ? 0 : 1, true, p.prefere && p.prefere !== t ? peso('preferencia') : 0)]
      })) as Record<Turno, number>
      x.set(chave(p.id, d), vars)
      if (p.folgaPedida.includes(d)) for (const t of TURNOS) m.custo[vars[t]]! += peso('folgaPedida')
      m.restricao(0, presenca(p.id, d), 1)
    }

    // Transições entre dias seguidos: 11 horas de descanso e mudança de turno só depois da folga.
    const incompativel = (a: Turno, b: Turno) => 24 + HORARIOS[b][h][0] - HORARIOS[a][h][1] < 11 || (pr.regras.turnoSoMudaAposFolga && a !== b)
    for (const a of TURNOS) {
      const maus = TURNOS.filter((b) => incompativel(a, b))
      if (!maus.length) continue
      if (p.anterior.turnoDomingo === a) for (const b of maus) m.max[de(p.id, 0)[b]] = 0
      for (let d = 0; d < 6; d++) m.restricao(-INF, [[de(p.id, d)[a], 1], ...maus.map((b): [number, number] => [de(p.id, d + 1)[b], 1])], 1)
    }
    // As mesmas regras vistas do dia seguinte: redundantes para inteiros, mas apertam a relaxação linear.
    for (const b of TURNOS) {
      const maus = TURNOS.filter((a) => incompativel(a, b))
      if (maus.length > 1) for (let d = 0; d < 6; d++) m.restricao(-INF, [[de(p.id, d + 1)[b], 1], ...maus.map((a): [number, number] => [de(p.id, d)[a], 1])], 1)
    }

    // Folga semanal: pelo menos um dia livre com 35 horas seguidas à volta.
    const folgas = SEMANA.map((d) => {
      const f = m.variavel(0, 1, true)
      m.restricao(-INF, [[f, 1], ...presenca(p.id, d)], 1)
      for (const a of TURNOS) for (const b of TURNOS) {
        if (d === 6 || 48 + HORARIOS[b][h][0] - HORARIOS[a][h][1] >= 35) continue
        if (d > 0) m.restricao(-INF, [[f, 1], [de(p.id, d - 1)[a], 1], [de(p.id, d + 1)[b], 1]], 2)
        else if (p.anterior.turnoDomingo === a) m.restricao(-INF, [[f, 1], [de(p.id, 1)[b], 1]], 1)
      }
      return f
    })
    m.restricao(1, folgas.map((f) => [f, 1]), INF)

    // Dias seguidos: em cada janela de K+1 dias há pelo menos uma folga, contando com a semana anterior.
    const K = pr.regras.maxSeguidos
    for (let fim = 0; fim < 7; fim++) {
      const antes = Math.max(0, K - fim)
      if (antes > p.anterior.diasSeguidos) continue
      const janela = SEMANA.filter((d) => d <= fim && d >= fim - K)
      m.restricao(-INF, janela.flatMap((d) => presenca(p.id, d)), K - antes)
    }

    // Horas do contrato, trabalho suplementar e horas por atribuir.
    const extra = m.variavel(0, pr.regras.horasExtra ? 1 : 0, false, peso('horasExtra'))
    const porDar = m.variavel(0, INF, false, peso('horasPorDar'))
    m.restricao(diasContrato(p), [...SEMANA.flatMap((d) => presenca(p.id, d)), [extra, -1], [porDar, 1]], diasContrato(p))

    const fds = m.variavel(0, 1, false, peso('fimDeSemana'))
    m.restricao(-INF, [...presenca(p.id, 5), ...presenca(p.id, 6), [fds, -1]], 1)
    const fechos = m.variavel(0, INF, false, peso('fechos'))
    m.restricao(-INF, [...SEMANA.map((d): [number, number] => [de(p.id, d).fecho, 1]), [fechos, -1]], 2)
  }

  // Cobertura: cada pessoa presente ocupa uma só função, entre as que sabe fazer. Quem sabe o mesmo conta em conjunto.
  const grupos = Map.groupBy(pr.equipa, (p) => p.competencias.join())
  const faltas: [variavel: number, peso: number][] = []
  for (const d of SEMANA) for (const t of TURNOS) {
    const precisa = pr.necessidade[d]![t]
    const porFuncao: Record<Funcao, [number, number][]> = { responsavel: [], caixa: [], atendimento: [] }
    for (const [competencias, grupo] of grupos) {
      const presentes = grupo.map((p) => de(p.id, d)[t]).filter((v) => m.max[v] === 1)
      const sabe = [...competencias.split(',').filter(Boolean), 'atendimento'] as Funcao[]
      // Com turnos inteiros, a repartição por funções é um problema de transporte: não precisa de variáveis inteiras.
      const y = sabe.map((f) => { const u = m.variavel(0, INF, false); porFuncao[f].push([u, 1]); return u })
      m.restricao(0, [...presentes.map((v): [number, number] => [v, -1]), ...y.map((u): [number, number] => [u, 1])], 0)
    }
    for (const f of FUNCOES) {
      if (!precisa[f]) continue
      const falta = m.variavel(0, precisa[f], false)
      faltas.push([falta, PESO_FALTA[f]])
      m.restricao(precisa[f], [...porFuncao[f], [falta, 1]], INF)
    }
    const excesso = m.variavel(0, INF, false, peso('excesso'))
    m.restricao(-INF, [...pr.equipa.map((p): [number, number] => [de(p.id, d)[t], 1]), [excesso, -1]], FUNCOES.reduce((s, f) => s + precisa[f], 0) + 1)
  }

  const custoFaltas = m.custo.map(() => 0)
  for (const [v, p] of faltas) custoFaltas[v] = p
  return {
    cobertura: m.dados(custoFaltas),
    qualidade: (minimo) => {
      const n = m.linhaMin.length, k = m.indices.length
      if (faltas.length) m.restricao(-INF, faltas, minimo)
      const dados = m.dados([...m.custo])
      const copia = { ...dados, rowLower: [...m.linhaMin], rowUpper: [...m.linhaMax], matrix: { ...dados.matrix, starts: [...m.inicios], indices: [...m.indices], values: [...m.valores] } } as ModelData
      m.linhaMin.length = n; m.linhaMax.length = n; m.inicios.length = n + 1; m.indices.length = k; m.valores.length = k
      return copia
    },
    ler: (s) => Object.fromEntries(pr.equipa.map((p) => [p.id, SEMANA.map((d) => TURNOS.find((t) => s[de(p.id, d)[t]]! > 0.5) ?? null)])),
  }
}
