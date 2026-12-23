/** Comparação de nomes entre o texto do banco, muitas vezes cortado e sem acentos, e a ficha do cliente. */

export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
const IGNORAR = new Set(['LDA', 'LIMITADA', 'SA', 'UNIPESSOAL', 'UNIP', 'SU', 'EIRELI', 'DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'A', 'O', 'S', 'L', 'TRF', 'TRANSF', 'TRANSFERENCIA', 'SEPA', 'CRED', 'PARA', 'PAGAMENTO', 'PAG'])
export const palavras = (t: string) => normalizar(t).split(' ').filter((p) => p.length > 1 && !IGNORAR.has(p) && !/^\d+$/.test(p))

/** Verdadeiro se as palavras diferem no máximo numa letra trocada, a mais ou a menos. */
export function quaseIguais(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  let x = a.length - 1, y = b.length - 1
  while (x >= i && y >= i && a[x] === b[y]) { x--; y-- }
  return Math.max(x, y) <= i
}

/** Índice dos nomes: uma palavra rara (Montalvor) vale mais do que uma que se repete (Padaria). */
export class IndiceNomes {
  private porPalavra = new Map<string, Set<string>>()
  private peso = new Map<string, number>()
  private total = new Map<string, number>()
  private semelhantes = new Map<string, [string, number][]>()

  constructor(entidades: Iterable<string>) {
    const nomes = [...new Set(entidades)]
    for (const n of nomes) for (const p of new Set(palavras(n))) {
      let s = this.porPalavra.get(p)
      if (!s) this.porPalavra.set(p, (s = new Set()))
      s.add(n)
    }
    for (const [p, s] of this.porPalavra) this.peso.set(p, Math.log(1 + nomes.length / s.size))
    for (const n of nomes) this.total.set(n, [...new Set(palavras(n))].reduce((t, p) => t + this.peso.get(p)!, 0))
  }

  private parecidas(p: string): [string, number][] {
    let r = this.semelhantes.get(p)
    if (r) return r
    r = []
    if (this.porPalavra.has(p)) r.push([p, 1])
    else for (const q of this.porPalavra.keys()) {
      if (p.length >= 4 && q.startsWith(p)) r.push([q, 0.85])
      else if (p.length >= 5 && q.length >= 5 && quaseIguais(p, q)) r.push([q, 0.8])
    }
    this.semelhantes.set(p, r)
    return r
  }

  /** Entidades que aparecem no texto, com a parte do nome que se reconheceu (0 a 1). */
  procurar(texto: string): Map<string, number> {
    const achadas = new Map<string, number>()
    for (const p of new Set(palavras(texto))) for (const [q, qualidade] of this.parecidas(p)) achadas.set(q, Math.max(achadas.get(q) ?? 0, qualidade))
    const pontos = new Map<string, number>()
    for (const [q, qualidade] of achadas) for (const n of this.porPalavra.get(q)!) pontos.set(n, (pontos.get(n) ?? 0) + this.peso.get(q)! * qualidade)
    for (const [n, v] of pontos) pontos.set(n, v / this.total.get(n)!)
    return pontos
  }
}
