const DIA = 86_400_000
export const maisDias = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r }
const pad = (n: number) => String(n).padStart(2, '0')
export const diaISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Domingo de Páscoa pelo algoritmo de Meeus, do qual dependem dois feriados. */
export function pascoa(ano: number): Date {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return new Date(ano, Math.floor(n / 31) - 1, (n % 31) + 1)
}
const FIXOS = ['01-01', '04-25', '05-01', '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25']
const moveis = new Map<number, string[]>()
/** Feriados nacionais. Os municipais ficam de fora. */
export function feriado(d: Date): boolean {
  const ano = d.getFullYear()
  if (!moveis.has(ano)) { const p = pascoa(ano); moveis.set(ano, [diaISO(maisDias(p, -2)), diaISO(maisDias(p, 60))]) }
  return FIXOS.includes(diaISO(d).slice(5)) || moveis.get(ano)!.includes(diaISO(d))
}
export const diaUtil = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !feriado(d)
export function maisDiasUteis(de: Date, n: number): Date {
  let d = new Date(de)
  for (let falta = Math.abs(n); falta > 0;) { d = maisDias(d, Math.sign(n)); if (diaUtil(d)) falta-- }
  return d
}
export const diasEntre = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DIA)
