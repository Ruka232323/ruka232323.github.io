import { categorias, FIM, INICIO, lojas, produtos, vendedores } from './modelo'

export type Medida = 'vendas' | 'margem'
export type Vista = 'painel' | 'variacao' | 'tabela' | 'sql'
export type Dimensao = 'loja' | 'categoria' | 'produto' | 'vendedor' | 'mes'
export type Filtros = Record<Dimensao, number[]>
export interface Estado { de: string; ate: string; medida: Medida; vista: Vista; filtros: Filtros }

export const DIMENSOES: Dimensao[] = ['loja', 'categoria', 'produto', 'vendedor', 'mes']
export const semFiltros = (): Filtros => ({ loja: [], categoria: [], produto: [], vendedor: [], mes: [] })
export const inicial = (): Estado => ({ de: '2026-01', ate: FIM, medida: 'vendas', vista: 'painel', filtros: semFiltros() })

const nomesMes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeMes = (m: number) => nomesMes[m - 1]!
export const mesCurto = (anoMes: string) => nomesMes[Number(anoMes.slice(5)) - 1]!.slice(0, 3)
export const mesLongo = (anoMes: string) => `${nomesMes[Number(anoMes.slice(5)) - 1]} de ${anoMes.slice(0, 4)}`

const opcoes: Record<Dimensao, { id: number; nome: string }[]> = {
  loja: [...lojas], categoria: [...categorias], produto: produtos, vendedor: vendedores,
  mes: nomesMes.map((nome, i) => ({ id: i + 1, nome })),
}
export const nomeDe = (d: Dimensao, id: number) => opcoes[d].find((x) => x.id === id)?.nome ?? ''
export const idDe = (d: Dimensao, nome: string) => opcoes[d].find((x) => x.nome === nome)?.id

export function somarMeses(anoMes: string, n: number): string {
  const t = Number(anoMes.slice(0, 4)) * 12 + Number(anoMes.slice(5)) - 1 + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
export const distancia = (de: string, ate: string) => (Number(ate.slice(0, 4)) - Number(de.slice(0, 4))) * 12 + Number(ate.slice(5)) - Number(de.slice(5))
export const mesesEntre = (de: string, ate: string) => Array.from({ length: distancia(de, ate) + 1 }, (_, i) => somarMeses(de, i))
export const todosOsMeses = mesesEntre(INICIO, FIM)

/** O período tem de caber nos dados, estar por ordem e não passar de 12 meses, para o homólogo não se sobrepor. */
export function acertarPeriodo(de: string, ate: string, mudou: 'de' | 'ate' = 'ate'): { de: string; ate: string } {
  const dentro = (m: string) => (m < INICIO ? INICIO : m > FIM ? FIM : m)
  let a = dentro(de), b = dentro(ate)
  if (a > b) { if (mudou === 'de') b = a; else a = b }
  if (distancia(a, b) > 11) { if (mudou === 'de') b = somarMeses(a, 11); else a = somarMeses(b, -11) }
  return { de: a, ate: b }
}
export const temHomologo = (e: Pick<Estado, 'de'>) => somarMeses(e.de, -12) >= INICIO

export const periodos: { id: string; nome: string; de: string; ate: string }[] = [
  { id: 'ano', nome: '2026 até novembro', de: '2026-01', ate: '2026-11' },
  { id: '12m', nome: 'Últimos 12 meses', de: '2025-12', ate: '2026-11' },
  { id: '3m', nome: 'Últimos 3 meses', de: '2026-09', ate: '2026-11' },
  { id: '2025', nome: 'Ano de 2025', de: '2025-01', ate: '2025-12' },
]

/** Clicar numa barra junta-a ao filtro; clicar outra vez retira-a. */
export function alternar(e: Estado, d: Dimensao, id: number): Estado {
  const v = e.filtros[d]
  return { ...e, filtros: { ...e.filtros, [d]: v.includes(id) ? v.filter((x) => x !== id) : [...v, id].sort((a, b) => a - b) } }
}

const mesValido = (s: string | null): s is string => !!s && todosOsMeses.includes(s)
/** O endereço pode ter sido escrito à mão: só passa o que existe. */
export function lerEndereco(pesquisa: string): Estado {
  const p = new URLSearchParams(pesquisa)
  const base = inicial()
  const de = p.get('de'), ate = p.get('ate')
  const periodo = mesValido(de) && mesValido(ate) ? acertarPeriodo(de, ate) : { de: base.de, ate: base.ate }
  const filtros = semFiltros()
  for (const d of DIMENSOES) {
    const ids = (p.get(d) ?? '').split('.').filter((x) => /^\d{1,3}$/.test(x)).map(Number)
    filtros[d] = [...new Set(ids)].filter((id) => opcoes[d].some((o) => o.id === id)).sort((a, b) => a - b)
  }
  const vista = p.get('vista')
  return {
    ...periodo, filtros,
    medida: p.get('medida') === 'margem' ? 'margem' : 'vendas',
    vista: vista === 'variacao' || vista === 'tabela' || vista === 'sql' ? vista : 'painel',
  }
}
export function escreverEndereco(e: Estado): string {
  const base = inicial()
  const p = new URLSearchParams()
  if (e.de !== base.de || e.ate !== base.ate) { p.set('de', e.de); p.set('ate', e.ate) }
  for (const d of DIMENSOES) if (e.filtros[d].length) p.set(d, e.filtros[d].join('.'))
  if (e.medida !== base.medida) p.set('medida', e.medida)
  if (e.vista !== base.vista) p.set('vista', e.vista)
  const s = p.toString()
  return s ? `?${s}` : ''
}
