import type { Valor } from './resultado'

/** Um texto que comece por estes sinais seria lido como fórmula ao abrir no Excel. */
const FORMULA = /^[=+\-@\t\r]/
export function celulaCsv(v: Valor): string {
  if (v === null) return ''
  if (typeof v === 'number') return String(v).replace('.', ',')
  const t = FORMULA.test(String(v)) ? `'${v}` : String(v)
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}
/** Ponto e vírgula, vírgula decimal e marca de UTF-8: abre bem no Excel em português. */
export const paraCsv = (cabecalho: string[], linhas: Valor[][]) => '\uFEFF' + [cabecalho, ...linhas].map((l) => l.map(celulaCsv).join(';')).join('\r\n') + '\r\n'
