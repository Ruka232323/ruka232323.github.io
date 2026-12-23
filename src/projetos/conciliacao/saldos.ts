import { DESTINOS, ETAPAS, nivel, type Centimos, type Correspondencia, type Extrato, type Fatura } from './tipos'

/** Registo que já está na contabilidade e ainda não passou no banco: cheque emitido, depósito por creditar. */
export interface EmTransito { id: string; descricao: string; valor: Centimos }

export interface Saldos {
  extrato: Centimos
  /** Saldo contabilístico depois de lançar o que já foi confirmado. */
  contabilistico: Centimos
  diferenca: Centimos
  aConfirmar: Centimos
  porResolver: Centimos
  transito: Centimos
  /** Tem de ser zero. Se não for, falta um movimento ou o saldo de partida está errado. */
  inexplicada: Centimos
}

/**
 * Extrato = contabilístico + movimentos por lançar - registos ainda não passados no banco + o que não se explica.
 * As faturas não entram nesta conta: o que muda o saldo são os movimentos, e cada um é lançado por inteiro ao ser confirmado.
 */
export function calcularSaldos(e: Extrato, partida: Centimos, transito: EmTransito[], confirmadas: Correspondencia[], sugestoes: Correspondencia[]): Saldos {
  const valor = new Map(e.movimentos.map((m) => [m.id, m.valor]))
  const soma = (cs: Correspondencia[]) => cs.reduce((s, c) => s + c.movimentos.reduce((t, m) => t + (valor.get(m) ?? 0), 0), 0)
  const total = e.movimentos.reduce((s, m) => s + m.valor, 0)
  const lancado = soma(confirmadas), aConfirmar = soma(sugestoes)
  const porResolver = total - lancado - aConfirmar
  const emTransito = transito.reduce((s, t) => s + t.valor, 0)
  const contabilistico = partida + lancado
  const extrato = e.saldoFinal ?? partida + total - emTransito
  const diferenca = extrato - contabilistico
  return { extrato, contabilistico, diferenca, aConfirmar, porResolver, transito: emTransito, inexplicada: diferenca - aConfirmar - porResolver + emTransito }
}

/** Quanto falta pagar de cada fatura depois das correspondências dadas. */
export function restos(faturas: Fatura[], correspondencias: Correspondencia[]): Map<string, Centimos> {
  const r = new Map(faturas.map((f) => [f.id, f.aberto]))
  for (const c of correspondencias) for (const f of c.faturas) if (r.has(f.fatura)) r.set(f.fatura, r.get(f.fatura)! - f.valor)
  return r
}

const valorCsv = (c: Centimos) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`
/** O texto do banco é escrito por terceiros: uma célula que comece por =, +, - ou @ correria como fórmula na folha de cálculo. */
const celula = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) && !/^-?\d+,\d{2}$/.test(v) ? `'${v}` : v; return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }

export function mapaCsv(e: Extrato, faturas: Fatura[], s: Saldos, transito: EmTransito[], confirmadas: Correspondencia[], sugestoes: Correspondencia[], avisos: Record<string, string>): string {
  const porId = new Map(faturas.map((f) => [f.id, f]))
  const dataPt = (d: string) => d.split('-').reverse().join('/')
  const linhas: string[][] = [
    ['Mapa de conciliação bancária'], ['Conta', e.conta], ['Período', `${dataPt(e.inicio)} a ${dataPt(e.fim)}`], [],
    ['Saldo do extrato', valorCsv(s.extrato)], ['Saldo contabilístico depois da conciliação', valorCsv(s.contabilistico)], ['Diferença', valorCsv(s.diferenca)],
    ['Movimentos com sugestão por confirmar', valorCsv(s.aConfirmar)], ['Movimentos por resolver', valorCsv(s.porResolver)],
    ...transito.map((t) => [`Em trânsito: ${t.descricao}`, valorCsv(-t.valor)]), ['Diferença sem explicação', valorCsv(s.inexplicada)], [],
    ['Estado', 'Data', 'Descrição do banco', 'Valor do movimento', 'Documento', 'Entidade', 'Valor afetado', 'Diferença', 'Destino da diferença', 'Método', 'Confiança', 'Porquê'],
  ]
  const de = new Map<string, { c: Correspondencia; estado: string }>()
  for (const c of sugestoes) for (const m of c.movimentos) de.set(m, { c, estado: 'A confirmar' })
  for (const c of confirmadas) for (const m of c.movimentos) de.set(m, { c, estado: 'Conciliado' })
  const vistas = new Set<string>()
  for (const m of e.movimentos) {
    const x = de.get(m.id)
    if (!x) { linhas.push(['Por resolver', dataPt(m.data), m.descricao, valorCsv(m.valor), '', '', '', '', '', '', '', avisos[m.id] ?? '']); continue }
    const { c, estado } = x
    const cauda = [c.categoria ?? DESTINOS[c.destino], ETAPAS[c.etapa], c.etapa === 'manual' ? '' : `${c.confianca}% (${{ alta: 'alta', media: 'média', baixa: 'baixa' }[nivel(c.confianca)]})`, c.motivos.join(' ')]
    // Numa fatura paga por vários movimentos, o valor afetado só se escreve uma vez, para a coluna se poder somar.
    const primeira = !vistas.has(c.id)
    vistas.add(c.id)
    const docs = primeira ? c.faturas : []
    if (!docs.length) linhas.push([estado, dataPt(m.data), m.descricao, valorCsv(m.valor), primeira ? '' : c.faturas.map((f) => f.fatura).join(', '), '', '', primeira && c.diferenca ? valorCsv(c.diferenca) : '', ...cauda])
    docs.forEach((f, i) => linhas.push([estado, dataPt(m.data), m.descricao, i ? '' : valorCsv(m.valor), f.fatura, porId.get(f.fatura)?.entidade ?? '', valorCsv(f.valor), !i && c.diferenca ? valorCsv(c.diferenca) : '', ...(i ? ['', '', '', ''] : cauda)]))
  }
  return '\ufeff' + linhas.map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n'
}
