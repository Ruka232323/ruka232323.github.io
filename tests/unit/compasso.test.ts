import { describe, expect, it } from 'vitest'
import { LINHAS, PASSOS, PRONTOS, agendar, alternar, codificar, decodificar, duracaoPasso, ligado, vazio } from '../../src/projects/compasso/ritmo'

describe('Compasso', () => {
  it('ligar e desligar uma casa volta ao início', () => {
    const p = alternar(vazio(), 2, 15)
    expect(ligado(p, 2, 15)).toBe(true)
    expect(alternar(p, 2, 15)).toEqual(vazio())
  })
  it('o link reproduz o ritmo e rejeita códigos inválidos', () => {
    for (const { padrao } of PRONTOS) {
      expect(padrao.linhas).toHaveLength(LINHAS)
      expect(decodificar(codificar(padrao))).toEqual(padrao)
    }
    for (const ruim of ['', 'abc', '1.2.3', `${codificar(vazio())}.0`, codificar({ ...vazio(), linhas: Array(LINHAS).fill(0x10000) }), '<script>']) expect(decodificar(ruim)).toBeUndefined()
    expect(decodificar(codificar({ ...vazio(), bpm: 999 }))?.bpm).toBe(180)
  })
  it('agenda sem buracos nem repetições, seja qual for o ritmo das chamadas', () => {
    const p = { ...vazio(), bpm: 120 }
    const tudo = agendar({ passo: 0, proximo: 0 }, p, 4).eventos
    let r = { passo: 0, proximo: 0 }
    const partes = []
    for (let t = 0; t < 4; t += 0.037) { const x = agendar(r, p, Math.min(4, t + 0.037)); partes.push(...x.eventos); r = x.relogio }
    expect(partes).toEqual(tudo)
    expect(tudo).toHaveLength(32)
    expect(tudo[17]!.passo).toBe(17 % PASSOS)
  })
  it('o suingue atrasa só os passos ímpares e não muda a duração do compasso', () => {
    const p = { ...vazio(), bpm: 100, suingue: 50 }
    const { eventos, relogio } = agendar({ passo: 0, proximo: 0 }, p, 16 * duracaoPasso(100) - 1e-6)
    expect(eventos[2]!.quando).toBeCloseTo(2 * duracaoPasso(100))
    expect(eventos[1]!.quando).toBeCloseTo(1.25 * duracaoPasso(100))
    expect(relogio.proximo).toBeCloseTo(16 * duracaoPasso(100))
  })
})
