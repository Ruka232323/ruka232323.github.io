export interface Aresta { linha: number; coluna: number; pontos: number }

/**
 * Atribuição de peso máximo num grafo bipartido (algoritmo húngaro com potenciais).
 * Cada linha fica com uma coluna, no máximo, e ficar sem par é permitido. Recebe só as ligações possíveis e
 * resolve cada componente à parte: na prática são pequenos, e o custo cúbico deixa de contar.
 */
export function atribuir(arestas: Aresta[]): Aresta[] {
  const pai = new Map<string, string>()
  const raiz = (x: string): string => { let r = x; while (pai.get(r) !== r) r = pai.get(r)!; while (pai.get(x) !== r) { const s = pai.get(x)!; pai.set(x, r); x = s } return r }
  for (const a of arestas) {
    const l = `l${a.linha}`, c = `c${a.coluna}`
    if (!pai.has(l)) pai.set(l, l)
    if (!pai.has(c)) pai.set(c, c)
    pai.set(raiz(l), raiz(c))
  }
  const grupos = Map.groupBy(arestas, (a) => raiz(`l${a.linha}`))
  return [...grupos.values()].flatMap(componente)
}

function componente(arestas: Aresta[]): Aresta[] {
  if (arestas.length === 1) return arestas
  const linhas = [...new Set(arestas.map((a) => a.linha))], colunas = [...new Set(arestas.map((a) => a.coluna))]
  const n = linhas.length, m = colunas.length + n
  // As últimas n colunas são "sem par", com zero pontos.
  const custo = linhas.map(() => new Float64Array(m))
  const mapa = new Map<number, Aresta>()
  const iL = new Map(linhas.map((l, i) => [l, i])), iC = new Map(colunas.map((c, i) => [c, i]))
  for (const a of arestas) {
    const i = iL.get(a.linha)!, j = iC.get(a.coluna)!
    if (-a.pontos < custo[i]![j]!) { custo[i]![j] = -a.pontos; mapa.set(i * m + j, a) }
  }
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), par = new Int32Array(m + 1), caminho = new Int32Array(m + 1)
  for (let i = 1; i <= n; i++) {
    par[0] = i
    let j0 = 0
    const minimo = new Float64Array(m + 1).fill(Infinity), usado = new Uint8Array(m + 1)
    do {
      usado[j0] = 1
      const i0 = par[j0]!
      let delta = Infinity, j1 = 0
      for (let j = 1; j <= m; j++) {
        if (usado[j]) continue
        const c = custo[i0 - 1]![j - 1]! - u[i0]! - v[j]!
        if (c < minimo[j]!) { minimo[j] = c; caminho[j] = j0 }
        if (minimo[j]! < delta) { delta = minimo[j]!; j1 = j }
      }
      for (let j = 0; j <= m; j++) if (usado[j]) { u[par[j]!]! += delta; v[j]! -= delta } else minimo[j]! -= delta
      j0 = j1
    } while (par[j0] !== 0)
    do { const j1 = caminho[j0]!; par[j0] = par[j1]!; j0 = j1 } while (j0)
  }
  const saida: Aresta[] = []
  for (let j = 1; j <= m; j++) if (par[j]) { const a = mapa.get((par[j]! - 1) * m + j - 1); if (a) saida.push(a) }
  return saida
}
