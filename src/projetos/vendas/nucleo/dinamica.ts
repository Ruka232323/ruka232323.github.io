import type { Linha } from './resultado'

export interface Dinamica { colunas: string[]; linhas: { nome: string; valores: (number | null)[]; total: number | null }[]; totais: (number | null)[]; geral: number | null; minimo: number; maximo: number }

/** Passa o resultado do CUBE (linha, coluna, valor) a grelha. Os totais vêm do motor, não são somados aqui. */
export function montarDinamica(resultado: Linha[]): Dinamica {
  const eTotal = (r: Linha, c: string) => r[c] === 1
  const colunas = [...new Set(resultado.filter((r) => 'coluna' in r && !eTotal(r, 'total_coluna')).map((r) => String(r.coluna)))].sort((a, b) => a.localeCompare(b, 'pt'))
  const mapa = new Map<string, Map<string, number | null>>()
  const totalLinha = new Map<string, number | null>(), totalColuna = new Map<string, number | null>()
  let geral: number | null = null
  for (const r of resultado) {
    const v = r.valor as number | null
    const semColuna = !('coluna' in r) || eTotal(r, 'total_coluna')
    if (eTotal(r, 'total_linha')) { if (semColuna) geral = v; else totalColuna.set(String(r.coluna), v); continue }
    const nome = String(r.linha)
    if (!mapa.has(nome)) mapa.set(nome, new Map())
    if (semColuna) totalLinha.set(nome, v)
    else mapa.get(nome)!.set(String(r.coluna), v)
  }
  const linhas = [...mapa].map(([nome, vs]) => ({ nome, valores: colunas.map((c) => vs.get(c) ?? null), total: totalLinha.get(nome) ?? null }))
  const todos = (colunas.length ? linhas.flatMap((l) => l.valores) : linhas.map((l) => l.total)).filter((v): v is number => v !== null)
  return { colunas, linhas, totais: colunas.map((c) => totalColuna.get(c) ?? null), geral, minimo: Math.min(...todos), maximo: Math.max(...todos) }
}
