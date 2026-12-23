import { describe, expect, it } from 'vitest'
import { gerar, pintar, classificar, type Ajustes } from '../../src/projects/relevo/mundo'

const base: Ajustes = { semente: 'teste', largura: 160, altura: 100, mar: 0.5, escala: 1, umidade: 0 }

describe('Relevo', () => {
  it('a mesma semente produz o mesmo mundo; outra semente, outro', () => {
    const a = gerar(base)
    expect(gerar(base).altitude).toEqual(a.altitude)
    expect(gerar({ ...base, semente: 'outra' }).altitude).not.toEqual(a.altitude)
  })
  it.each([0.2, 0.5, 0.85])('o controle de mar cobre a fração pedida (%s)', (mar) => {
    const m = gerar({ ...base, mar })
    const agua = m.altitude.filter((v) => v < 0).length / m.altitude.length
    expect(agua).toBeCloseTo(mar, 2)
  })
  it('todo rio chega ao mar ou à borda, sem laços', () => {
    const m = gerar(base)
    let rios = 0
    m.fluxo.forEach((f, i) => {
      if (f <= m.limiarRio || m.altitude[i]! < 0) return
      rios++
      let j = i
      let passos = 0
      while (m.jusante[j]! >= 0) {
        expect(m.fluxo[m.jusante[j]!]!).toBeGreaterThanOrEqual(m.fluxo[j]!)
        j = m.jusante[j]!
        if (++passos > m.fluxo.length) throw new Error('laço no rio')
      }
      const x = j % m.largura
      const y = Math.floor(j / m.largura)
      expect(m.altitude[j]! < 0 || x === 0 || y === 0 || x === m.largura - 1 || y === m.altura - 1).toBe(true)
    })
    expect(rios).toBeGreaterThan(20)
  })
  it('altitudes ficam nos limites e a imagem é opaca', () => {
    const m = gerar(base)
    expect(m.altitude.every((v) => v >= -1 && v <= 1)).toBe(true)
    const px = pintar(m, 'biomas')
    expect(px.length).toBe(160 * 100 * 4)
    expect(px.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true)
  })
  it('classifica extremos', () => {
    expect(classificar(-0.5, 0.5, 0)).toBe('oceano')
    expect(classificar(0.9, 0.5, 0)).toBe('neve')
    expect(classificar(0.2, 0.1, 0.1)).toBe('deserto')
  })
})
