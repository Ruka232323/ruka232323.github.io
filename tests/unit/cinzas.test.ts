import { describe, expect, it } from 'vitest'
import { PASSO, RAIO_ARENA, avancar, composicao, escolher, novo, type Entrada, type Jogo } from '../../src/projects/cinzas/regras'

const parado: Entrada = { mx: 0, mz: 0, atirar: true, esquivar: false }
const pacifico: Entrada = { ...parado, atirar: false }
/** Foge em círculo, como faria uma pessoa razoável. */
const fugir = (j: Jogo, k: number): Entrada => {
  let fx = -j.x * 0.12
  let fz = -j.z * 0.12
  for (const i of [...j.inimigos, ...j.projeteis.filter((p) => p.inimigo)]) { const d = Math.hypot(j.x - i.x, j.z - i.z) || 1; fx += (j.x - i.x) / d ** 2.2; fz += (j.z - i.z) / d ** 2.2 }
  const m = Math.hypot(fx, fz) || 1
  return { mx: fx / m + (-j.z / RAIO_ARENA) * 0.5, mz: fz / m + (j.x / RAIO_ARENA) * 0.5, atirar: true, esquivar: k % 90 === 0 }
}
function jogar(semente: number, minutos: number) {
  const j = novo(semente)
  for (let k = 0; k < minutos * 60 / PASSO && j.fase !== 'fim'; k++) {
    if (j.fase === 'melhoria') escolher(j, j.opcoes[0]!)
    avancar(j, fugir(j, k))
  }
  return j
}

describe('Cinzas', () => {
  it('a mesma semente e a mesma entrada dão a mesma partida', () => {
    expect(jogar(7, 1)).toEqual(jogar(7, 1))
  })
  // Faixa de equilíbrio: um robô que só foge passa do começo, mas não joga para sempre.
  it.each([1, 2, 3, 4, 5, 6])('partida equilibrada com a semente %i', (semente) => {
    const j = jogar(semente, 15)
    expect(j.fase).toBe('fim')
    expect(j.onda).toBeGreaterThanOrEqual(4)
    expect(j.onda).toBeLessThanOrEqual(20)
  })
  it('ficar parado sem atirar leva ao fim da partida', () => {
    const j = novo(3)
    for (let k = 0; k < 60 * 60 && j.fase === 'jogando'; k++) avancar(j, pacifico)
    expect(j.fase).toBe('fim')
    expect(j.vida).toBe(0)
  })
  it('ninguém sai da arena e a esquiva dá invulnerabilidade com recarga', () => {
    const j = novo(5)
    avancar(j, { ...pacifico, mx: 1, esquivar: true })
    expect(j.invencivel).toBeGreaterThan(0.2)
    const espera = j.esquivaEspera
    avancar(j, { ...pacifico, mx: 1, esquivar: true })
    expect(j.esquivaEspera).toBeLessThan(espera)
    for (let k = 0; k < 400; k++) avancar(j, { ...pacifico, mx: 1 })
    expect(Math.hypot(j.x, j.z)).toBeLessThanOrEqual(RAIO_ARENA)
  })
  it('só aceita melhoria oferecida, e só entre ondas', () => {
    const j = novo(9)
    escolher(j, 'tiros')
    expect(j.tiros).toBe(1)
    j.aNascer = []
    j.inimigos = []
    avancar(j, parado)
    expect(j.fase).toBe('melhoria')
    expect(new Set(j.opcoes).size).toBe(3)
    escolher(j, j.opcoes[0]!)
    expect(j.onda).toBe(2)
  })
  it('as ondas crescem', () => {
    const total = (o: number) => Object.values(composicao(o)).reduce((a, b) => a + b)
    for (let o = 1; o < 15; o++) expect(total(o + 1)).toBeGreaterThan(total(o))
  })
})
