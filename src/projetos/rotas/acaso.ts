/**
 * Gerador com semente (mulberry32), igual ao de comum/ui. Está aqui à parte porque o Web Worker
 * não deve carregar componentes React só para sortear números.
 */
export function gerador(semente: number): () => number {
  let a = semente
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
