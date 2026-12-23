import { describe, expect, it } from 'vitest'
import { semente } from '../../src/comum/ui'
import { LIMITES, celula, celulas, entregasCsv, lerEntregas, planoCsv } from '../../src/projetos/rotas/csv'
import { exemploCsv, inicial, rotasIniciais } from '../../src/projetos/rotas/dados'
import { POR_COLOCAR, otimizar, type Opcoes } from '../../src/projetos/rotas/otimizador'
import { linhaReta, maisProxima, matriz, melhorPosicao, minutos, motivos, ordemOriginal, plano } from '../../src/projetos/rotas/simulacao'
import type { Problema, Rotas } from '../../src/projetos/rotas/tipos'
import { verificar } from '../../src/projetos/rotas/verificador'

const correr = (pr: Problema, o: Partial<Opcoes> = {}) => { const g = otimizar(pr, { semente: 1, iteracoes: 3000, ...o }); let x = g.next(); while (!x.done) x = g.next(); return x.value }

/** Problemas pequenos e apertados, com janelas curtas e cargas grandes. */
function pequeno(r: () => number, n: number, carrinhas: number): Problema {
  const base = inicial()
  return {
    ...base, fixas: {},
    entregas: base.entregas.toSorted(() => r() - 0.5).slice(0, n).map((e) => { const abre = 480 + 30 * Math.floor(r() * 12); return { ...e, abre, fecha: abre + 30 + 30 * Math.floor(r() * 10), peso: 100 + 50 * Math.floor(r() * 6) } }),
    carrinhas: base.carrinhas.slice(0, carrinhas).map((c) => ({ ...c, capacidade: 500 + 50 * Math.floor(r() * 5) })),
  }
}
/** Todas as formas de distribuir e ordenar as entregas, incluindo deixar algumas de fora. */
function forcaBruta(pr: Problema): number {
  const n = pr.entregas.length, V = pr.carrinhas.length
  const melhorRota = pr.carrinhas.map((_, v) => Array.from({ length: 1 << n }, (_, s) => {
    const itens = pr.entregas.map((_, i) => i).filter((i) => s & (1 << i))
    let melhor = Infinity
    const permutar = (feito: number[], resto: number[]) => {
      if (!resto.length) { const x = verificar(pr, pr.carrinhas.map((_, k) => (k === v ? feito : []))); if (!x.erros.length && x.custo < melhor) melhor = x.custo; return }
      for (const i of resto) permutar([...feito, i], resto.filter((j) => j !== i))
    }
    permutar([], itens)
    return melhor
  }))
  let melhor = Infinity
  const ir = (v: number, livres: number, custo: number) => {
    if (v === V) { melhor = Math.min(melhor, custo + POR_COLOCAR * livres.toString(2).replaceAll('0', '').length); return }
    for (let s = livres; ; s = (s - 1) & livres) { if (melhorRota[v]![s]! < Infinity) ir(v + 1, livres & ~s, custo + melhorRota[v]![s]!); if (!s) break }
  }
  ir(0, (1 << n) - 1, 0)
  return melhor
}

describe('distâncias e tempos', () => {
  it('estima distâncias plausíveis e tempos sempre crescentes', () => {
    expect(linhaReta({ lat: 40.211, lng: -8.429 }, { lat: 40.64, lng: -8.654 })).toBeCloseTo(51.4, 0)
    expect(minutos(5)).toBeCloseTo(10)
    expect(minutos(25)).toBeCloseTo(10 + (20 / 55) * 60)
    for (let k = 0; k < 100; k++) expect(minutos(k + 1)).toBeGreaterThan(minutos(k))
  })
})

describe('otimizador de rotas', () => {
  it('o plano com que a página abre é válido, completo e melhor do que os pontos de partida', () => {
    const pr = inicial(), m = matriz(pr), v = verificar(pr, rotasIniciais), p = plano(pr, m, rotasIniciais)
    expect(pr.entregas).toHaveLength(45)
    expect(v.erros).toEqual([])
    expect(p).toMatchObject({ colocadas: 45, foraDeHorario: 0, problemas: 0 })
    expect(p.km).toBeCloseTo(v.km, 6)
    expect(p.custo).toBeCloseTo(v.custo, 6)
    expect(plano(pr, m, ordemOriginal(pr)).km).toBeGreaterThan(p.km)
    expect(verificar(pr, maisProxima(pr, m)).erros.length).toBeGreaterThan(0)
  })

  it('iguala o ótimo da força bruta em casos pequenos', () => {
    const r = semente(21)
    for (let caso = 0; caso < 60; caso++) {
      const pr = pequeno(r, 6, 2), x = correr(pr, { iteracoes: 1500 })
      expect(verificar(pr, x.rotas).erros, `caso ${caso}`).toEqual([])
      expect(x.custo, `caso ${caso}`).toBeCloseTo(forcaBruta(pr), 5)
    }
  }, 40_000)

  it('todas as rotas passam no verificador, com equipas e capacidades diferentes', () => {
    const r = semente(8)
    for (let k = 0; k < 12; k++) {
      const pr = inicial()
      pr.carrinhas = Array.from({ length: 1 + Math.floor(r() * 5) }, (_, i) => ({ nome: `C${i}`, capacidade: 300 + Math.floor(r() * 900), inicio: 420 + 30 * Math.floor(r() * 4), fim: 900 + 30 * Math.floor(r() * 8) }))
      pr.parametros.pausa = r() < 0.5 ? 0 : 45
      const x = correr(pr, { semente: k, iteracoes: 1000 }), v = verificar(pr, x.rotas), p = plano(pr, matriz(pr), x.rotas)
      expect(v.erros).toEqual([])
      expect(p.custo).toBeCloseTo(v.custo, 6)
      expect(x.custo).toBeCloseTo(v.custo + p.porColocar.length * POR_COLOCAR, 4)
    }
  }, 30_000)

  it('com a mesma semente dá sempre o mesmo resultado', () => {
    const a = correr(inicial(), { semente: 9 }), b = correr(inicial(), { semente: 9 })
    expect(a).toEqual(b)
  })

  it('respeita entregas presas e nunca devolve pior do que o plano de partida', () => {
    const pr = inicial(), preso = pr.entregas[rotasIniciais[0]![0]!]!
    pr.fixas = { [preso.id]: 3 }
    const x = correr(pr)
    expect(x.rotas[3]).toContain(pr.entregas.indexOf(preso))
    expect(verificar(pr, x.rotas).erros).toEqual([])
    expect(correr(inicial(), { iteracoes: 0, partida: rotasIniciais }).custo).toBeCloseTo(verificar(inicial(), rotasIniciais).custo, 6)
  })
})

describe('alterações à mão', () => {
  it('encontra a posição com menos problemas e mostra o que corre mal', () => {
    const pr = inicial(), m = matriz(pr), i = rotasIniciais[0]![0]!
    const { rota, percurso } = melhorPosicao(pr, m, rotasIniciais[1]!, 1, i)
    expect(rota.toSorted()).toEqual([...rotasIniciais[1]!, i].toSorted())
    expect(percurso.problemas.length === 0).toBe(!verificar(pr, [[], rota]).erros.length)
  })
  it('explica porque é que uma entrega não cabe', () => {
    const pr = inicial(), m = matriz(pr), nada: Rotas = [[], [], [], []]
    pr.entregas[0]!.peso = 2000
    Object.assign(pr.entregas[1]!, { abre: 470, fecha: 481 })
    expect(motivos(pr, m, nada, 0)[0]).toContain('nenhuma carrinha leva mais de 950 kg')
    expect(motivos(pr, m, nada, 1)[0]).toContain('só pode começar a descarga às')
    pr.carrinhas = pr.carrinhas.slice(0, 1)
    const cheia = [pr.entregas.map((_, i) => i).slice(2, 20)]
    expect(motivos(pr, m, cheia, 30)[0]).toContain('acima da capacidade')
  })
})

describe('ficheiros', () => {
  it('lê o que exporta', () => {
    const { entregas, erros } = lerEntregas(exemploCsv)
    expect(erros).toEqual([])
    expect(lerEntregas(entregasCsv(entregas))).toEqual({ entregas, erros: [] })
  })
  it('rejeita linhas inválidas e explica porquê', () => {
    const cab = exemploCsv.split('\n')[0]!
    const r = lerEntregas(`${cab}\n1;A;Soure;40.06;-8.62;50;10;09:00;12:00\n1;B;Soure;40.06;-8.62;50;10;09:00;12:00\n3;C;Paris;48.85;2.35;50;10;09:00;12:00\n4;D;Soure;40.06;-8.62;-5;10;09:00;12:00\n5;E;Soure;40.06;-8.62;5;10;13:00;12:00`)
    expect(r.entregas).toHaveLength(1)
    expect(r.erros).toEqual(['Linha 3: o id 1 está repetido.', 'Linha 4: as coordenadas não são de Portugal continental.', 'Linha 5: o peso não é válido.', 'Linha 6: o horário não é válido (use 09:00).'])
    expect(lerEntregas('a;b\n1;2').erros[0]).toContain('Faltam colunas')
    expect(lerEntregas('').entregas).toEqual([])
    expect(lerEntregas(`${cab}\n${Array.from({ length: 200 }, (_, i) => `x${i};A;Soure;40.06;-8.62;50;10;09:00;12:00`).join('\n')}`).entregas).toHaveLength(LIMITES.entregas)
  })
  it('trata aspas e neutraliza fórmulas', () => {
    expect(celulas('a;b\n"x;""y""";2')).toEqual([['a', 'b'], ['x;"y"', '2']])
    expect(celula('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(celula(-8.4)).toBe('-8,4')
    const pr = inicial()
    pr.entregas[0]!.destinatario = '+351'
    expect(planoCsv(pr, plano(pr, matriz(pr), rotasIniciais))).toContain(";'+351;")
  })
})
