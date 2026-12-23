import { describe, expect, it } from 'vitest'
import { semente } from '../../src/comum/ui'
import { celula, exportarEncomenda, exportarVendas, importar, lerNumero } from '../../src/projetos/stock/csv'
import { completar, propor } from '../../src/projetos/stock/encomendas'
import { criarExemplo } from '../../src/projetos/stock/exemplo'
import { lerSimulacao, sugestao, veredicto } from '../../src/projetos/stock/explicar'
import { ANO, candidatos, croston, indicesSazonais, minimizar, modelos } from '../../src/projetos/stock/modelos'
import { arredondar, atrasoDeRevisao, classificar, necessidade, planear, simular } from '../../src/projetos/stock/politica'
import { segunda, semanasEntre, somarSemanas, type Artigo } from '../../src/projetos/stock/tipos'
import { analisar, dividir, FUTURO, H, indexar, limpar, medirExpoente, normalInversa, origens, preverCom, quantil, validar } from '../../src/projetos/stock/validacao'

const serie = <T = number>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))
const onda = (i: number) => 40 * Math.sin((2 * Math.PI * i) / ANO)
const ruido = (raiz: number) => { const r = semente(raiz); return () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()) }
const erroRelativo = (p: number[], v: number[]) => p.reduce((s, x, i) => s + Math.abs(x - v[i]!), 0) / v.reduce((s, x) => s + x, 0)
const artigo = (x: Partial<Artigo> = {}): Artigo => ({ id: 'A1', nome: 'Artigo', fornecedor: 'f', custo: 10, prazoDias: 14, minimo: 1, multiplo: 1, stock: 50, encomendado: 0, vendas: [], ...x })

describe('modelos recuperam séries conhecidas', () => {
  it('Holt-Winters segue tendência e época', () => {
    const y = serie(156 + 26, (i) => 100 + 0.2 * i + onda(i))
    expect(erroRelativo(modelos.sazonal.prever(y.slice(0, 156), 26), y.slice(156))).toBeLessThan(0.04)
    const { indices, tendencia } = indicesSazonais(y.slice(0, 156))
    expect(tendencia).toBeCloseTo(0.2, 6)
    expect(Math.max(...indices.map((v, i) => Math.abs(v - onda(i))))).toBeLessThan(2)
  })
  it('com ruído, o Holt-Winters fica perto da curva verdadeira e melhor do que o ingénuo', () => {
    const z = ruido(11), real = serie(156 + H, (i) => 120 + onda(i)), y = real.slice(0, 156).map((v) => v + 12 * z())
    const hw = erroRelativo(modelos.sazonal.prever(y, H), real.slice(156)), ing = erroRelativo(modelos.ingenuo.prever(y, H), real.slice(156))
    expect(hw).toBeLessThan(0.07)
    expect(hw).toBeLessThan(ing)
  })
  it('Holt recupera um nível constante e acompanha uma subida', () => {
    expect(modelos.holt.prever(serie(60, () => 25), 5).every((v) => Math.abs(v - 25) < 1e-6)).toBe(true)
    const y = serie(120 + 8, (i) => 50 + i)
    expect(erroRelativo(modelos.holt.prever(y.slice(0, 120), 8), y.slice(120))).toBeLessThan(0.03)
  })
  it('Croston recupera a taxa e a correção reduz o excesso', () => {
    expect(croston(serie(80, (i) => i % 4 === 3 ? 10 : 0), false)).toBeCloseTo(2.5, 1)
    const r = semente(5), ys = serie(200, () => serie(156, () => r() < 0.25 ? 8 : 0)), media = (c: boolean) => ys.reduce((s, y) => s + croston(y, c), 0) / ys.length
    expect(Math.abs(media(true) - 2)).toBeLessThan(0.1)
    expect(Math.abs(media(true) - 2)).toBeLessThan(Math.abs(media(false) - 2))
    expect(croston(serie(30, () => 0), false)).toBe(0)
  })
  it('o ingénuo repete a semana homóloga e o otimizador encontra um mínimo', () => {
    expect(modelos.ingenuo.prever(serie(104, (i) => i), 3)).toEqual([52, 53, 54])
    const [a, b] = minimizar(([x, y]) => (x! - 0.3) ** 2 + (y! - 0.7) ** 2, [0.5, 0.5], [[0, 1], [0, 1]])
    expect(a).toBeCloseTo(0.3, 2); expect(b).toBeCloseTo(0.7, 2)
  })
  it('escolhe os candidatos pelo padrão de vendas', () => {
    expect(candidatos(serie(104, (i) => i % 3 ? 0 : 4))).toContain('sba')
    expect(candidatos(serie(104, () => 9))).toEqual(['ingenuo', 'holt', 'sazonal'])
    expect(candidatos(serie(60, () => 9))).not.toContain('sazonal')
  })
})

describe('validação sem olhar para o futuro', () => {
  const z = ruido(3), y = serie(156, (i) => Math.max(0, Math.round(60 + onda(i) + 6 * z())))
  const eventos = [{ i: 60, tipo: 'promocao' as const, efeito: 2 }, { i: 130, tipo: 'promocao' as const, efeito: 2 }]
  it('trocar as vendas a partir de uma semana não muda nenhuma previsão feita até lá', () => {
    const antes = validar(y, eventos)
    for (const corte of [120, 140, 143]) {
      const depois = validar(y.map((v, i) => i >= corte ? 9999 : v), eventos)
      expect(depois.previsoes.size).toBe(antes.previsoes.size)
      let mudou = false
      for (const [id, p] of antes.previsoes) antes.os.forEach((o, k) => { if (o <= corte) expect(depois.previsoes.get(id)![k]).toEqual(p[k]); else mudou ||= depois.previsoes.get(id)![k]!.some((v, h) => v !== p[k]![h]) })
      expect(mudou).toBe(corte < 143)
    }
  })
  it('cada modelo só recebe o passado', () => {
    const vistos: number[] = [], original = modelos.holt.prever
    modelos.holt.prever = (p, h) => { vistos.push(p.length); return original(p, h) }
    try { validar(y, [], ['holt']) } finally { modelos.holt.prever = original }
    expect(vistos).toEqual(origens(156))
    expect(Math.max(...vistos) + H).toBe(156)
  })
  it.each([60, 80, 117, 132, 156, 208])('com %i semanas, escolha e prova não partilham semanas previstas', (n) => {
    const os = origens(n), d = dividir(os.length)
    expect(os.length).toBeGreaterThan(d.prova)
    expect(os[d.escolha - 1]! + H).toBeLessThanOrEqual(os[d.prova]!)
    expect(os.at(-1)! + H).toBe(n)
  })
  it('a unidade do MASE dá 1 a um passeio em que o ingénuo erra sempre o mesmo', () => {
    const r = validar(serie(156, (i) => 100 + Math.floor(i / 52) * 10), [], ['ingenuo'])
    expect(r.ensaios[0]!.mase).toBeCloseTo(1, 6)
  })
  it('diz a verdade quando o modelo não ganha', () => {
    const r = semente(9), padrao = serie(52, () => 20 + Math.floor(r() * 80)), a = analisar({ id: 'x', vendas: serie(156, (i) => padrao[i % 52]!) }, [])
    expect(a.escolhido).toBe('ingenuo')
    expect(a.ganhou).toBe(false)
    expect(veredicto(a).texto).toContain('Nenhum modelo')
  })
  it('escolhe o sazonal numa série sazonal e nunca prevê negativos', () => {
    const a = analisar({ id: 'x', vendas: y }, [])
    expect(a).toMatchObject({ escolhido: 'sazonal', ganhou: true, ensaiosFeitos: 40 })
    expect(a.futuro).toHaveLength(FUTURO)
    expect([...a.futuro, ...a.baixo].every((v) => v >= 0)).toBe(true)
    expect(a.alto.every((v, h) => v >= a.baixo[h]!)).toBe(true)
  })
})

describe('promoções, ruturas e quantis', () => {
  it('limpa a promoção, mede o efeito e aplica-o ao futuro', () => {
    const y = serie(80, (i) => i === 30 || i === 50 ? 200 : 100), ev = [30, 50, 82].map((i) => ({ i, tipo: 'promocao' as const, efeito: 3 }))
    expect(limpar(y, ev)).toMatchObject({ efeito: 2 })
    expect(limpar(y, ev).y.every((v) => v === 100)).toBe(true)
    expect(preverCom(y, ev, 'holt', 4).map(Math.round)).toEqual([100, 100, 200, 100])
    expect(preverCom(serie(80, () => 100), [ev[2]!], 'holt', 4).map(Math.round)).toEqual([100, 100, 300, 100])
  })
  it('uma rutura marcada não baixa a previsão', () => {
    const y = serie(80, (i) => i >= 70 && i < 74 ? 0 : 50)
    expect(preverCom(y, [70, 71, 72, 73].map((i) => ({ i, tipo: 'rutura' as const, efeito: 1 })), 'holt', 1)[0]).toBeCloseTo(50, 6)
  })
  it('quantis empíricos e cauda', () => {
    const v = serie(99, (i) => i + 1)
    expect(quantil(v, 0.5)).toBeCloseTo(50, 6)
    expect(quantil(v, 0.9)).toBeCloseTo(90, 6)
    expect(quantil(v, 0.999)).toBeGreaterThan(99)
    expect(normalInversa(0.975)).toBeCloseTo(1.959964, 5)
    expect(normalInversa(0.01)).toBeCloseTo(-2.326348, 5)
  })
  it('mede como o erro cresce com o volume', () => {
    const z = ruido(8), p = serie(3000, (i) => 5 + (i % 300))
    expect(medirExpoente(p, p.map((v) => 0.2 * v * z()))).toBeGreaterThan(0.9)
    expect(medirExpoente(p, p.map((v) => Math.sqrt(v) * z()))).toBeLessThan(0.65)
    expect(medirExpoente(serie(50, () => 10), serie(50, () => z()))).toBe(0.5)
  })
})

describe('política de encomenda', () => {
  const regular = (raiz: number, media = 40) => { const z = ruido(raiz); return serie(156, () => Math.max(0, Math.round(media + Math.sqrt(media) * z()))) }
  it.each([0.8, 0.9, 0.95, 0.98])('o serviço simulado fica perto dos %f pedidos', (nivel) => {
    const obtidos = [1, 2, 3, 4, 5, 6].map((k) => { const a = artigo({ vendas: regular(k, 20 + k * 12), minimo: 60, multiplo: 1 }), an = analisar(a, []); return simular(a, an, planear(a, an, nivel)).servico })
    const media = obtidos.reduce((s, v) => s + v, 0) / obtidos.length
    expect(Math.abs(media - nivel)).toBeLessThan(0.03)
    for (const o of obtidos) expect(Math.abs(o - nivel)).toBeLessThan(0.08)
  })
  it('nos 40 artigos do exemplo, o serviço médio também bate certo', () => {
    const { dados, eventos } = criarExemplo('2026-12-23')
    const s = dados.artigos.map((a) => { const an = analisar(a, indexar(eventos, a.id, dados.inicio)); return simular(a, an, planear(a, an, 0.9), 200).servico })
    expect(Math.abs(s.reduce((x, y) => x + y, 0) / s.length - 0.9)).toBeLessThan(0.04)
  }, 20_000)
  it('mais serviço ou mais prazo pedem mais stock; a simulação é repetível', () => {
    const a = artigo({ vendas: regular(4) }), an = analisar(a, [])
    const p = (n: number, d = 14) => planear(a, an, n, d)
    expect(p(0.99).ponto).toBeGreaterThan(p(0.9).ponto)
    expect(p(0.95, 42).ponto).toBeGreaterThan(p(0.95, 14).ponto)
    expect(simular(a, an, p(0.95))).toEqual(simular(a, an, p(0.95)))
    expect(simular(a, an, p(0.99)).capital).toBeGreaterThan(simular(a, an, p(0.8)).capital)
    expect(necessidade(a, an, 0, 2, 0.95, p(0.95).semanasLote).ponto).toBe(p(0.95).ponto)
  })
  it('conta os dias até encomendar e reconhece o excesso', () => {
    const an = { futuro: Array<number>(78).fill(7), relativos: Array.from({ length: 40 }, () => Array<number>(13).fill(0)), expoente: 0.5 }
    const p = planear(artigo({ stock: 100, prazoDias: 14 }), an, 0.95)
    // 14 dias a 1 por dia, mais a espera média pela revisão semanal.
    expect(p.procura).toBeCloseTo(17.5, 6)
    expect(p.dias).toBe(100 - p.ponto)
    expect(planear(artigo({ stock: 5 }), an, 0.95)).toMatchObject({ dias: 0, situacao: 'encomendar', risco: 1 })
    expect(planear(artigo({ stock: 5000 }), an, 0.95).situacao).toBe('excesso')
    // Gasta 25 a 10 por semana: à terceira semana passou 5.
    expect(atrasoDeRevisao([[10, 10, 10, 10]], 25)).toEqual([5, 5, 5, 5, 5])
    expect(planear(artigo({ stock: 0 }), { futuro: Array<number>(78).fill(0), relativos: [Array<number>(13).fill(0)], expoente: 0.5 }, 0.95).consumoAno).toBe(0)
  })
  it('respeita mínimos e múltiplos', () => {
    expect(arredondar(1, { minimo: 10, multiplo: 6 })).toBe(12)
    expect(arredondar(24, { minimo: 10, multiplo: 6 })).toBe(24)
    expect(arredondar(0, { minimo: 10, multiplo: 6 })).toBe(0)
  })
})

describe('exemplo, classes e proposta', () => {
  const { dados, eventos } = criarExemplo('2026-12-23')
  const analises = new Map(dados.artigos.map((a) => [a.id, analisar(a, indexar(eventos, a.id, dados.inicio))]))
  const planos = new Map(dados.artigos.map((a) => [a.id, planear(a, analises.get(a.id)!, 0.95)]))
  it('tem 40 artigos, três anos, e casos em que o modelo não ganha', () => {
    expect(dados.artigos).toHaveLength(40)
    expect(dados.artigos.every((a) => a.vendas.length === 156)).toBe(true)
    expect(somarSemanas(dados.inicio, 156)).toBe(segunda('2026-12-23'))
    const ganham = [...analises.values()].filter((a) => a.ganhou).length
    expect(ganham).toBeGreaterThan(24); expect(ganham).toBeLessThan(40)
    expect(new Set([...planos.values()].map((p) => p.situacao)).size).toBe(4)
  })
  it('as explicações não têm falhas de texto', () => {
    for (const a of dados.artigos) {
      const p = planos.get(a.id)!, s = sugestao(a, p, 0.95, a.prazoDias)
      expect(`${s.titulo} ${s.texto} ${veredicto(analises.get(a.id)!).texto} ${lerSimulacao(simular(a, analises.get(a.id)!, p, 5), 0.95).texto}`).not.toMatch(/NaN|undefined|null|Infinity| -\d/)
    }
  })
  it('classifica por valor e por dificuldade', () => {
    const c = [...classificar(dados.artigos, analises).values()], total = c.reduce((s, x) => s + x.valorAno, 0)
    expect(c.filter((x) => x.abc === 'A').reduce((s, x) => s + x.valorAno, 0) / total).toBeGreaterThanOrEqual(0.8)
    expect(new Set(c.map((x) => x.xyz)).size).toBe(3)
  })
  it('completa o mínimo do fornecedor sem partir múltiplos', () => {
    const caro = dados.fornecedores.map((f) => ({ ...f, minimo: 6000 })), lista = propor(dados.artigos, planos, caro, {})
    expect(lista.length).toBeGreaterThan(2)
    for (const e of lista.filter((x) => x.falta > 0)) {
      const depois = propor(dados.artigos, planos, caro, completar(e, dados.artigos, planos)).find((x) => x.fornecedor.id === e.fornecedor.id)!
      expect(depois.total).toBeGreaterThan(e.total)
      for (const l of depois.linhas) { expect(l.quantidade % l.artigo.multiplo).toBe(0); expect(l.quantidade).toBeGreaterThanOrEqual(l.artigo.minimo) }
    }
  })
})

describe('CSV', () => {
  const { dados } = criarExemplo('2026-12-23')
  it('o ficheiro de exemplo volta a entrar igual', () => {
    const r = importar(exportarVendas(dados))
    expect(r.erro).toBeUndefined()
    expect(r.dados!.inicio).toBe(dados.inicio)
    r.dados!.artigos.forEach((a, i) => { const { fornecedor: _a, ...x } = a, { fornecedor: _b, ...y } = dados.artigos[i]!; expect(x).toEqual(y) })
  })
  it('soma dias na mesma semana, preenche semanas vazias e aceita formatos portugueses', () => {
    const linhas = ['Artigo,Data,Quantidade', 'P1,05/01/2026,"1,5"', 'P1,07/01/2026,2', `P1,${somarSemanas('2026-01-05', 69)},-3`, 'P1,31/02/2026,9', ',05/01/2026,1']
    const r = importar(linhas.join('\n'))
    expect(r.dados!.artigos[0]!.vendas).toHaveLength(70)
    expect(r.dados!.artigos[0]!.vendas.slice(0, 2)).toEqual([3.5, 0])
    expect(r.avisos.join(' ')).toContain('2 linhas ignoradas')
    expect(r.avisos.join(' ')).toContain('devoluções')
    expect(semanasEntre('2026-01-05', '2026-01-12')).toBe(1)
    expect(['1.234,5', '1234.5', '12 €', ''].map(lerNumero)).toEqual([1234.5, 1234.5, 12, NaN])
  })
  it('explica o que falta', () => {
    expect(importar('').erro).toContain('vazio')
    expect(importar('a;b\n1;2').erro).toContain('Faltam colunas')
    expect(importar('artigo;semana;quantidade\nA;2026-01-05;3').erro).toContain('São precisas pelo menos 60')
  })
  it('neutraliza fórmulas ao exportar', () => {
    expect(celula('=CMD()')).toBe("'=CMD()")
    const e = exportarEncomenda([{ fornecedor: { id: 'f', nome: '@forn', minimo: 0 }, total: 1, falta: 0, linhas: [{ artigo: artigo({ nome: '+1;2' }), plano: {} as never, quantidade: 3, valor: 30 }] }])
    expect(e).toContain(`'@forn;A1;"'+1;2";3;10;30`)
  })
})
