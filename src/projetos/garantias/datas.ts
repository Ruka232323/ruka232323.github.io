/** Datas civis em texto ISO (AAAA-MM-DD). Contas em UTC para a hora de verão não mexer no dia. */
export type Dia = string

const MS = 86_400_000
const num = (d: Dia) => Date.parse(`${d}T00:00:00Z`) / MS
const dia = (n: number): Dia => new Date(n * MS).toISOString().slice(0, 10)

export const diaValido = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(num(d)) && dia(num(d)) === d
export const somarDias = (d: Dia, n: number): Dia => dia(num(d) + n)
export const diasEntre = (a: Dia, b: Dia) => num(b) - num(a)
/** Soma meses; 31 de janeiro mais um mês dá o último dia de fevereiro. */
export function somarMeses(d: Dia, meses: number): Dia {
  const [a, m, x] = d.split('-').map(Number) as [number, number, number]
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate()
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(x, ultimo))).toISOString().slice(0, 10)
}
export function hojeLocal(): Dia {
  const d = new Date()
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10)
}

/** Domingo de Páscoa no calendário gregoriano (algoritmo de Meeus). */
export function pascoa(ano: number): Dia {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), x = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(Date.UTC(ano, mes - 1, x)).toISOString().slice(0, 10)
}

const cache = new Map<number, Map<Dia, string>>()
/** Os 13 feriados nacionais obrigatórios. Carnaval e feriados municipais não entram. */
export function feriados(ano: number): Map<Dia, string> {
  let f = cache.get(ano)
  if (!f) {
    const p = pascoa(ano)
    f = new Map([
      [`${ano}-01-01`, 'Ano Novo'], [somarDias(p, -2), 'Sexta-feira Santa'], [p, 'Páscoa'],
      [`${ano}-04-25`, 'Dia da Liberdade'], [`${ano}-05-01`, 'Dia do Trabalhador'], [somarDias(p, 60), 'Corpo de Deus'],
      [`${ano}-06-10`, 'Dia de Portugal'], [`${ano}-08-15`, 'Assunção de Nossa Senhora'], [`${ano}-10-05`, 'Implantação da República'],
      [`${ano}-11-01`, 'Todos os Santos'], [`${ano}-12-01`, 'Restauração da Independência'], [`${ano}-12-08`, 'Imaculada Conceição'], [`${ano}-12-25`, 'Natal'],
    ])
    cache.set(ano, f)
  }
  return f
}
export function diaUtil(d: Dia): boolean {
  const semana = new Date(num(d) * MS).getUTCDay()
  return semana !== 0 && semana !== 6 && !feriados(Number(d.slice(0, 4))).has(d)
}
/** Avança (ou recua, com n negativo) n dias úteis. O próprio dia não conta. */
export function somarUteis(d: Dia, n: number): Dia {
  const passo = Math.sign(n)
  let r = d
  for (let falta = Math.abs(n); falta > 0;) { r = somarDias(r, passo); if (diaUtil(r)) falta-- }
  return r
}
/** Dias úteis depois de `a` até `b`, inclusive. Negativo quando `b` é anterior. */
export function uteisEntre(a: Dia, b: Dia): number {
  if (b < a) return -uteisEntre(b, a)
  let n = 0
  for (let r = a; r < b;) { r = somarDias(r, 1); if (diaUtil(r)) n++ }
  return n
}
