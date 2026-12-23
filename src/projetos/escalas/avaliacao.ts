import { CRITERIOS, DIAS, FUNCOES, NOME_FUNCAO, NOME_TURNO, SEMANA, TURNOS, chave, comTurno, diasContrato, horasDia, type Criterio, type Escala, type Funcao, type Pessoa, type Problema, type Turno } from './tipos'
import { noDia, verificarPessoa } from './verificador'

export interface Cobertura {
  dia: number
  turno: Turno
  pessoas: string[]
  funcoes: Record<string, Funcao>
  precisas: number
  falta: Record<Funcao, number>
  totalFalta: number
}

/**
 * Reparte as pessoas de um turno pelas funções. É um emparelhamento por caminhos de aumento:
 * quem tem duas competências passa para outra função se isso preencher mais um lugar.
 * Como as funções entram por ordem de importância, o que falta recai sempre na menos importante.
 */
export function repartir(pessoas: Pessoa[], precisa: Record<Funcao, number>): Pick<Cobertura, 'funcoes' | 'falta'> {
  const lugares = FUNCOES.flatMap((f) => Array<Funcao>(precisa[f]).fill(f))
  const ocupa = new Map<string, number>()
  const sabe = (p: Pessoa, f: Funcao) => f === 'atendimento' || p.competencias.includes(f)
  const falta: Record<Funcao, number> = { responsavel: 0, caixa: 0, atendimento: 0 }
  const tentar = (lugar: number, vistas: Set<string>): boolean => {
    for (const p of pessoas) {
      if (vistas.has(p.id) || !sabe(p, lugares[lugar]!)) continue
      vistas.add(p.id)
      const atual = ocupa.get(p.id)
      if (atual === undefined || tentar(atual, vistas)) { ocupa.set(p.id, lugar); return true }
    }
    return false
  }
  lugares.forEach((f, i) => { if (!tentar(i, new Set())) falta[f]++ })
  return { falta, funcoes: Object.fromEntries(pessoas.map((p) => [p.id, ocupa.has(p.id) ? lugares[ocupa.get(p.id)!]! : 'atendimento'])) }
}

export function cobertura(pr: Problema, e: Escala): Cobertura[] {
  return SEMANA.flatMap((dia) => TURNOS.map((turno) => {
    const presentes = pr.equipa.filter((p) => e[p.id]![dia] === turno)
    const precisa = pr.necessidade[dia]![turno]
    const r = repartir(presentes, precisa)
    return { dia, turno, pessoas: presentes.map((p) => p.id), ...r, precisas: FUNCOES.reduce((s, f) => s + precisa[f], 0), totalFalta: FUNCOES.reduce((s, f) => s + r.falta[f], 0) }
  }))
}

/** Valor da hora: retribuição mensal vezes 12, a dividir por 52 semanas vezes as horas do contrato (artigo 271.º). */
export const valorHora = (p: Pessoa) => (p.mensal * 12) / (52 * p.contrato)
/** Acréscimo em dia de descanso, até 100 horas por ano (artigo 268.º, n.º 1). */
export const ACRESCIMO = 0.5

export interface ResumoPessoa { id: string; dias: number; horas: number; extra: number; porDar: number; fechos: number; fimDeSemana: number; pontos: number; custoExtra: number; quebras: string[] }
export interface Avaliacao {
  pessoas: ResumoPessoa[]
  criterios: Record<Criterio, { vezes: number; pontos: number }>
  pontos: number
  horas: number
  horasExtra: number
  custoBase: number
  custoExtra: number
  faltas: number
  cobertura: Cobertura[]
}

export function avaliar(pr: Problema, e: Escala): Avaliacao {
  const vezes = Object.fromEntries(Object.keys(CRITERIOS).map((c) => [c, 0])) as Record<Criterio, number>
  const peso = (c: Criterio) => CRITERIOS[c].pontos * pr.pesos[c]
  const pessoas = pr.equipa.map((p): ResumoPessoa => {
    const linha = e[p.id]!
    const dias = linha.filter(Boolean).length
    const h = horasDia(p.contrato)
    const extra = Math.max(0, dias - diasContrato(p)), porDar = Math.max(0, diasContrato(p) - dias)
    const fechos = linha.filter((t) => t === 'fecho').length
    const fds = Number(!!linha[5]) + Number(!!linha[6])
    const fora = p.prefere ? linha.filter((t) => t && t !== p.prefere).length : 0
    const pedidas = p.folgaPedida.filter((d) => linha[d])
    const parcelas: [Criterio, number, string][] = [
      ['horasExtra', extra, `${extra * h} horas suplementares`],
      ['horasPorDar', porDar, `${porDar * h} horas de contrato por atribuir`],
      ['folgaPedida', pedidas.length, `folga pedida e não dada ${pedidas.map(noDia).join(' e ')}`],
      ['fimDeSemana', fds === 2 ? 1 : 0, 'trabalha sábado e domingo'],
      ['fechos', Math.max(0, fechos - 2), `${fechos} fechos na semana`],
      ['preferencia', fora, `${fora} ${fora === 1 ? 'turno' : 'turnos'} fora da preferência`],
    ]
    let pontos = 0
    for (const [c, n] of parcelas) { vezes[c] += n; pontos += n * peso(c) }
    return { id: p.id, dias, horas: dias * h, extra: extra * h, porDar: porDar * h, fechos, fimDeSemana: fds, pontos, custoExtra: extra * h * valorHora(p) * (1 + ACRESCIMO), quebras: parcelas.filter((x) => x[1] > 0 && peso(x[0]) > 0).map((x) => x[2]) }
  })
  const cob = cobertura(pr, e)
  for (const c of cob) vezes.excesso += Math.max(0, c.pessoas.length - c.precisas - 1)
  const criterios = Object.fromEntries(Object.entries(vezes).map(([c, n]) => [c, { vezes: n, pontos: n * peso(c as Criterio) }])) as Avaliacao['criterios']
  return {
    pessoas, criterios, cobertura: cob,
    pontos: Object.values(criterios).reduce((s, c) => s + c.pontos, 0),
    horas: pessoas.reduce((s, p) => s + p.horas, 0),
    horasExtra: pessoas.reduce((s, p) => s + p.extra, 0),
    // As horas de contrato pagam-se mesmo quando ficam por atribuir.
    custoBase: pr.equipa.reduce((s, p) => s + p.contrato * valorHora(p), 0),
    custoExtra: pessoas.reduce((s, p) => s + p.custoExtra, 0),
    faltas: cob.reduce((s, c) => s + c.totalFalta, 0),
  }
}

export interface Falta { dia: number; turno: Turno; funcao: Funcao; quantas: number; texto: string; porque: string[] }

/** Diz o que falta em cada turno e porque é que nenhuma pessoa com essa função o pode preencher. */
export function explicarFaltas(pr: Problema, e: Escala, cob = cobertura(pr, e)): Falta[] {
  return cob.flatMap((c) => FUNCOES.filter((f) => c.falta[f] > 0).map((funcao): Falta => {
    const n = c.falta[funcao]
    const candidatos = pr.equipa.filter((p) => (funcao === 'atendimento' || p.competencias.includes(funcao)) && !c.pessoas.includes(p.id))
    const motivos = new Map<string, string[]>()
    for (const p of candidatos) {
      const m = motivoAusencia(pr, e, p, c.dia, c.turno)
      motivos.set(m, [...(motivos.get(m) ?? []), p.nome])
    }
    return { dia: c.dia, turno: c.turno, funcao, quantas: n, texto: `${n === 1 ? 'Falta' : 'Faltam'} ${n} ${NOME_FUNCAO[funcao][n === 1 ? 0 : 1]} ${turnoDe(c.turno)} ${deDia(c.dia)}`, porque: [...motivos].map(([m, nomes]) => `${m}: ${lista(nomes)}`) }
  }))
}
const turnoDe = (t: Turno) => (t === 'fecho' ? 'no fecho' : t === 'manha' ? 'na manhã' : 'na tarde')
const deDia = (d: number) => `de ${DIAS[d]}`
export const lista = (n: string[]) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} e ${n.at(-1)}`)

function motivoAusencia(pr: Problema, e: Escala, p: Pessoa, dia: number, turno: Turno): string {
  if (p.ausente.includes(dia)) return 'férias ou baixa'
  if (p.indisponivel.some((i) => i.dia === dia && i.turno === turno)) return 'indisponibilidade combinada'
  const outro = e[p.id]![dia]
  if (outro) return `já faz ${NOME_TURNO[outro].toLowerCase()} nesse dia`
  const novas = verificarPessoa(p, comTurno(e, p.id, dia, turno)[p.id]!, pr.regras)
  const antes = verificarPessoa(p, e[p.id]!, pr.regras).map((v) => chave(v.regra, v.dia))
  const v = novas.find((x) => !antes.includes(chave(x.regra, x.dia)))
  if (!v) return 'pode ser chamada, mas deixaria outra falta ou outra pessoa por colocar'
  return { 'descanso-diario': 'ficaria com menos de 11 horas de descanso', 'descanso-semanal': 'ficaria sem a folga semanal completa', 'dias-seguidos': 'passaria o máximo de dias seguidos', 'mudanca-turno': 'teria de mudar de turno sem folga', 'horas-semana': 'passaria as 48 horas semanais', suplementar: 'já tem os dias do contrato e o limite de trabalho suplementar', ausente: 'férias ou baixa', indisponivel: 'indisponibilidade combinada' }[v.regra]
}
