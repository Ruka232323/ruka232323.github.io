import type { Avaliacao } from './avaliacao'
import { DIAS_CURTOS, SEMANA, horario, type Escala, type Problema } from './tipos'

/** Uma célula que comece por =, +, - ou @ seria lida como fórmula pelo Excel. */
export const celula = (v: string | number) => {
  const s = typeof v === 'number' ? String(v).replace('.', ',') : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
export const diaDaSemana = (inicio: string, d: number) => { const x = new Date(`${inicio}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x }
export const dataCurta = (inicio: string, d: number) => diaDaSemana(inicio, d).toISOString().slice(5, 10).split('-').reverse().join('/')

export function escalaCsv(pr: Problema, e: Escala, a: Avaliacao): string {
  const linhas: (string | number)[][] = [['Pessoa', 'Contrato (horas)', ...SEMANA.map((d) => `${DIAS_CURTOS[d]} ${dataCurta(pr.inicio, d)}`), 'Horas', 'Horas suplementares']]
  for (const p of pr.equipa) {
    const r = a.pessoas.find((x) => x.id === p.id)!
    linhas.push([p.nome, p.contrato, ...e[p.id]!.map((t, d) => (t ? horario(t, p.contrato) : p.ausente.includes(d) ? 'Ausente' : 'Folga')), r.horas, r.extra])
  }
  return '\ufeff' + linhas.map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n'
}
