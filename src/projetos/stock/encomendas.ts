import type { Artigo, Fornecedor } from './tipos'
import type { Plano } from './politica'

export interface LinhaEncomenda { artigo: Artigo; plano: Plano; quantidade: number; valor: number }
export interface Encomenda { fornecedor: Fornecedor; linhas: LinhaEncomenda[]; total: number; falta: number }
const centimos = (v: number) => Math.round(v * 100) / 100

/** Junta o que há a encomendar por fornecedor. `ajustes` são quantidades escritas pela pessoa e mandam sobre a sugestão. */
export function propor(artigos: Artigo[], planos: Map<string, Plano>, fornecedores: Fornecedor[], ajustes: Record<string, number>): Encomenda[] {
  return fornecedores.map((fornecedor) => {
    const linhas = artigos.filter((a) => a.fornecedor === fornecedor.id && planos.has(a.id)).map((artigo) => {
      const plano = planos.get(artigo.id)!, quantidade = ajustes[artigo.id] ?? plano.encomendar
      return { artigo, plano, quantidade, valor: centimos(quantidade * artigo.custo) }
    }).filter((l) => l.quantidade > 0 || l.artigo.id in ajustes).sort((a, b) => a.plano.dias - b.plano.dias || b.valor - a.valor)
    const total = centimos(linhas.reduce((s, l) => s + l.valor, 0))
    return { fornecedor, linhas, total, falta: total > 0 ? centimos(Math.max(0, fornecedor.minimo - total)) : 0 }
  }).filter((e) => e.linhas.length)
}
/** Chega ao mínimo do fornecedor antecipando os artigos que acabariam primeiro, sem passar de meio ano de vendas em nenhum. */
export function completar(e: Encomenda, artigos: Artigo[], planos: Map<string, Plano>): Record<string, number> {
  const q: Record<string, number> = Object.fromEntries(e.linhas.map((l) => [l.artigo.id, l.quantidade]))
  const meus = artigos.filter((a) => a.fornecedor === e.fornecedor.id && planos.has(a.id))
  let total = e.total
  for (let volta = 0; total < e.fornecedor.minimo && volta < 5000; volta++) {
    const cobertura = (a: Artigo) => { const p = planos.get(a.id)!; return (p.posicao + (q[a.id] ?? 0)) / Math.max(p.consumoAno, 1e-6) }
    const a = meus.filter((x) => cobertura(x) < 0.5).sort((x, y) => cobertura(x) - cobertura(y))[0]
    if (!a) break
    const antes = q[a.id] ?? 0, passo = antes ? a.multiplo : Math.ceil(a.minimo / a.multiplo) * a.multiplo
    q[a.id] = antes + passo
    total += passo * a.custo
  }
  return q
}
