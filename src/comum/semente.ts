/** Gerador determinístico: os dados fictícios são iguais em todas as visitas e nos testes. */
export function semente(n: number): () => number {
  let a = n
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
