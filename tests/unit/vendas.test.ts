import { statSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { abrir } from './vendas-motor'
import * as q from '../../src/projetos/vendas/nucleo/consultas'
import { decompor, EFEITOS, efeitosDaCelula, repartir, type Celula } from '../../src/projetos/vendas/nucleo/decomposicao'
import { acertarPeriodo, alternar, escreverEndereco, inicial, lerEndereco, somarMeses, type Estado } from '../../src/projetos/vendas/nucleo/estado'
import { limitar, mensagemDoMotor, validarLeitura } from '../../src/projetos/vendas/nucleo/leitura'
import { detetarSinais, type Falha, type Parado, type PorNome } from '../../src/projetos/vendas/nucleo/sinais'
import { montarDinamica } from '../../src/projetos/vendas/nucleo/dinamica'
import { paraCsv } from '../../src/projetos/vendas/nucleo/csv'
import { TAMANHO_MOTOR } from '../../src/projetos/vendas/nucleo/tamanho'
import { semente } from '../../src/comum/ui'

let motor: Awaited<ReturnType<typeof abrir>>
beforeAll(async () => { motor = await abrir() }, 60_000)
const com = (parte: Partial<Estado>): Estado => ({ ...inicial(), ...parte })
const filtro = (f: Partial<Estado['filtros']>) => com({ filtros: { ...inicial().filtros, ...f } })

describe('dados gerados', () => {
  it('são sempre os mesmos e coerentes', () => {
    const [r] = motor.consulta(`SELECT count(*) AS n, sum(valor_liquido) AS v, min(data) AS de, max(data) AS ate,
      count(*) FILTER (valor_liquido <> valor_bruto - valor_desconto OR valor_bruto <> quantidade * preco_unitario) AS errados,
      count(*) FILTER (quantidade < 1 OR preco_unitario <= 0) AS invalidos FROM fct_venda`)
    expect(r).toEqual({ n: 505548, v: 19464462.42, de: '2024-01-01', ate: '2026-11-30', errados: 0, invalidos: 0 })
  })
  it('respeitam o modelo em estrela: sem chaves órfãs, vendedor sempre da própria loja', () => {
    const [r] = motor.consulta(`SELECT count(*) AS n FROM fct_venda v
      LEFT JOIN dim_loja l USING (loja_id) LEFT JOIN dim_produto p USING (produto_id) LEFT JOIN dim_data d USING (data)
      LEFT JOIN dim_vendedor s ON s.vendedor_id = v.vendedor_id AND s.loja_id = v.loja_id
      WHERE l.loja_id IS NULL OR p.produto_id IS NULL OR d.data IS NULL OR s.vendedor_id IS NULL`)
    expect(r!.n).toBe(0)
  })
  it('o tamanho do motor usado na barra de progresso é o do ficheiro instalado', () => {
    expect(statSync('node_modules/@duckdb/duckdb-wasm/dist/duckdb-eh.wasm').size).toBe(TAMANHO_MOTOR)
  })
})

describe('decomposição', () => {
  const soma = (e: Record<string, number>) => EFEITOS.reduce((s, k) => s + e[k]!, 0)
  it('soma exatamente a diferença, ao cêntimo, com e sem filtros', () => {
    for (const e of [inicial(), filtro({ loja: [4] }), filtro({ categoria: [2], loja: [1, 3] }), filtro({ produto: [49], mes: [9, 10] }), com({ de: '2025-02', ate: '2025-02' }), filtro({ vendedor: [16] })]) {
      const celulas = motor.consulta(q.paraDecompor(e)) as unknown as Celula[]
      const [i] = motor.consulta(q.indicadores(e)) as Record<string, number>[]
      for (const margem of [false, true]) {
        const d = decompor(celulas, margem)
        const nome = margem ? 'margem' : 'vendas'
        expect(d.depois).toBe(Math.round((i![nome] ?? 0) * 100))
        expect(d.antes).toBe(Math.round((i![`${nome}_homologo`] ?? 0) * 100))
        expect(soma(d.efeitos)).toBe(d.depois - d.antes)
        for (const grupo of [d.lojas, d.produtos]) {
          expect(grupo.reduce((s, c) => s + c.total, 0)).toBe(d.total)
          for (const c of grupo) expect(c.quantidade + c.preco + c.desconto + c.custo).toBe(c.total)
        }
      }
    }
  })
  it('soma certo em 300 conjuntos ao acaso, com artigos novos e descontinuados', () => {
    const u = semente(7)
    for (let n = 0; n < 300; n++) {
      const celulas: Celula[] = Array.from({ length: 1 + Math.floor(u() * 30) }, (_, i) => {
        const lado = () => { const k = u() < 0.2 ? 0 : 1 + Math.floor(u() * 500); const b = k * Math.round(100 + u() * 9000) / 100; return { k, b, l: Math.round(b * (1 - u() * 0.6) * 100) / 100, c: Math.round(b * 50) / 100 } }
        const a = lado(), h = lado()
        return { loja_id: i % 4, produto_id: i, q1: a.k, q0: h.k, b1: a.b, b0: h.b, l1: a.l, l0: h.l, c1: a.c, c0: h.c }
      })
      for (const margem of [false, true]) { const d = decompor(celulas, margem); expect(soma(d.efeitos)).toBe(d.total); expect(Object.values(d.efeitos).every(Number.isInteger)).toBe(true) }
    }
  })
  it('atribui cada causa ao efeito certo quando só uma coisa muda', () => {
    const base: Celula = { loja_id: 1, produto_id: 1, q1: 10, q0: 10, b1: 100, b0: 100, l1: 90, l0: 90, c1: 50, c0: 50 }
    const so = (x: Partial<Celula>, margem = false) => Object.entries(decompor([{ ...base, ...x }], margem).efeitos).filter(([, v]) => v !== 0)
    expect(so({ q1: 20, b1: 200, l1: 180, c1: 100 })).toEqual([['volume', 9000]])
    expect(so({ b1: 120, l1: 108 })).toEqual([['preco', 1800]])
    expect(so({ l1: 70 })).toEqual([['desconto', -2000]])
    expect(so({ c1: 60 }, true)).toEqual([['custo', -1000]])
    // Mesmas unidades no total, mas trocadas para um artigo mais caro: só há mix.
    const mix = decompor([{ ...base, q1: 5, b1: 50, l1: 45 }, { ...base, produto_id: 2, q1: 15, b1: 300, l1: 270, b0: 200, l0: 180 }], false)
    expect(mix.efeitos).toEqual({ volume: 0, mix: 4500, preco: 0, desconto: 0, custo: 0 })
    expect(efeitosDaCelula({ ...base, q0: 0, b0: 0, l0: 0, c0: 0 }, 1, false)).toMatchObject({ volume: 0, mix: 90, preco: 0, desconto: 0 })
  })
  it('reparte o arredondamento pelo maior resto', () => {
    expect(repartir(10, [3.4, 3.3, 3.3])).toEqual([4, 3, 3])
    expect(repartir(-10, [-3.4, -3.3, -3.3]).reduce((a, b) => a + b)).toBe(-10)
    expect(repartir(0, [])).toEqual([])
  })
})

describe('acontecimentos escondidos', () => {
  it('a análise aponta a loja em quebra, a categoria sem margem, o artigo em falta e quem deixou de vender', () => {
    const e = inicial()
    const s = detetarSinais(
      motor.consulta(q.porLoja(e)) as unknown as PorNome[], motor.consulta(q.porCategoria(e)) as unknown as PorNome[],
      motor.consulta(q.vendedoresParados(e)) as unknown as Parado[], motor.consulta(q.falhasDeProduto(e)) as unknown as Falha[])
    expect(s.map((x) => `${x.dimensao} ${x.titulo}`).sort()).toEqual(['categoria Têxtil-lar', 'loja Coimbra', 'produto Fritadeira sem óleo 5 L', 'vendedor André Falcão', 'vendedor Teresa Loureiro'])
  })
  it('num período sem acontecimentos não aponta nada', () => {
    const e = com({ de: '2025-01', ate: '2025-12' })
    expect(detetarSinais(
      motor.consulta(q.porLoja(e)) as unknown as PorNome[], motor.consulta(q.porCategoria(e)) as unknown as PorNome[],
      motor.consulta(q.vendedoresParados(e)) as unknown as Parado[], motor.consulta(q.falhasDeProduto(e)) as unknown as Falha[])).toEqual([])
  })
  it('no têxtil-lar o desconto explica a perda de margem', () => {
    const d = decompor(motor.consulta(q.paraDecompor(filtro({ categoria: [2] }))) as unknown as Celula[], true)
    const pior = EFEITOS.reduce((a, b) => (d.efeitos[a] <= d.efeitos[b] ? a : b))
    expect(pior).toBe('desconto')
    expect(d.total).toBeLessThan(0)
  })
})

describe('consultas', () => {
  it('as vistas do painel dão todas o mesmo total', () => {
    for (const e of [inicial(), com({ medida: 'margem' })]) {
      const total = (sql: string) => motor.consulta(sql).reduce((s, r) => s + Math.round(Number(r.valor) * 100), 0)
      const alvo = Math.round(Number(motor.consulta(q.indicadores(e))[0]![e.medida]) * 100)
      for (const sql of [q.evolucao(e), q.porLoja(e), q.porCategoria(e), q.porProduto(e), q.porVendedor(e)]) expect(total(sql)).toBe(alvo)
    }
  })
  it('um gráfico ignora o próprio filtro mas respeita os outros', () => {
    expect(motor.consulta(q.porLoja(filtro({ loja: [4], categoria: [2] })))).toHaveLength(7)
    expect(motor.consulta(q.porCategoria(filtro({ loja: [4], categoria: [2] })))).toHaveLength(8)
  })
  it('a tabela dinâmica traz totais calculados pelo motor', () => {
    const t = montarDinamica(motor.consulta(q.tabelaDinamica(inicial(), 'loja', 'trimestre', 'margem_pct', false)))
    expect(t.colunas).toEqual(['2026 T1', '2026 T2', '2026 T3', '2026 T4'])
    expect(t.linhas).toHaveLength(7)
    const [i] = motor.consulta(q.indicadores(inicial())) as Record<string, number>[]
    expect(t.geral).toBeCloseTo((100 * i!.margem!) / i!.vendas!, 6)
    expect(montarDinamica(motor.consulta(q.tabelaDinamica(filtro({ loja: [1, 2] }), 'categoria', '', 'vendas', true))).linhas).toHaveLength(8)
  })
  it('as consultas prontas correm dentro do limite de leitura', () => {
    for (const p of q.prontas) {
      const v = validarLeitura(p.sql)
      expect(v.ok).toBe(true)
      expect(motor.consulta(limitar(p.sql)).length).toBeGreaterThan(0)
    }
  })
})

describe('só leitura', () => {
  it('recusa escrita, várias instruções e texto por fechar', () => {
    for (const s of ['DROP TABLE fct_venda', 'insert into dim_loja values (9)', 'SELECT 1; DELETE FROM fct_venda', '-- olá\nUPDATE dim_loja SET loja = 1', "COPY dim_loja TO 'x.csv'", 'SELECT 1) ; (SELECT 2', "SELECT 'a", 'PRAGMA version', 'SET threads = 1', '', '/* aberto', 'SELECT $$;$$', "INSTALL httpfs"]) {
      expect(validarLeitura(s).ok, s).toBe(false)
    }
  })
  it('aceita leitura com comentários, textos com ponto e vírgula e ponto e vírgula final', () => {
    expect(validarLeitura("SELECT ';' AS a -- fim;\n;")).toMatchObject({ ok: true })
    for (const s of ["SELECT 'it''s; (' AS a -- ) fim", 'FROM dim_loja', 'DESCRIBE dim_loja', 'SUMMARIZE dim_loja', 'WITH a AS (SELECT 1 AS n) SELECT * FROM a; ']) {
      const v = validarLeitura(s)
      expect(v.ok, s).toBe(true)
      if (v.ok) expect(motor.consulta(limitar(v.sql)).length).toBeGreaterThan(0)
    }
  })
  it('o motor trava o que escapasse ao primeiro filtro', () => {
    expect(() => motor.consulta(limitar('WITH a AS (SELECT 1) DELETE FROM fct_venda'))).toThrow()
    expect(() => motor.consulta(limitar("SELECT * FROM read_csv('https://exemplo.pt/a.csv')"))).toThrow()
    expect(() => motor.consulta('SET enable_external_access = true')).toThrow()
    const c = motor.db.connect()
    c.query('BEGIN TRANSACTION READ ONLY')
    let msg = ''
    try { c.query('DELETE FROM fct_venda') } catch (e) { msg = mensagemDoMotor(e) }
    c.query('ROLLBACK'); c.close()
    expect(msg).toBe('Só são aceites consultas de leitura.')
    expect(motor.consulta('SELECT count(*) AS n FROM fct_venda')[0]!.n).toBe(505548)
  })
  it('mantém a ordem pedida', () => {
    expect(motor.consulta(limitar('SELECT loja FROM dim_loja ORDER BY loja DESC')).map((r) => r.loja)[0]).toBe('Setúbal')
  })
})

describe('endereço e período', () => {
  it('ida e volta', () => {
    const e = alternar(alternar(com({ de: '2025-03', ate: '2025-08', medida: 'margem', vista: 'variacao' }), 'loja', 4), 'loja', 2)
    expect(lerEndereco(escreverEndereco(e))).toEqual(e)
    expect(escreverEndereco(inicial())).toBe('')
  })
  it('ignora valores inválidos', () => {
    expect(lerEndereco('?de=1999-01&ate=x&loja=99.4.4.a;drop&medida=z&vista=k')).toEqual(filtro({ loja: [4] }))
  })
  it('limita a 12 meses e aos dados', () => {
    expect(acertarPeriodo('2024-01', '2026-11', 'ate')).toEqual({ de: '2025-12', ate: '2026-11' })
    expect(acertarPeriodo('2024-01', '2026-11', 'de')).toEqual({ de: '2024-01', ate: '2024-12' })
    expect(acertarPeriodo('2026-09', '2026-03', 'ate')).toEqual({ de: '2026-03', ate: '2026-03' })
    expect(somarMeses('2026-01', -1)).toBe('2025-12')
  })
})

it('CSV sem fórmulas, com vírgula decimal', () => {
  expect(paraCsv(['a', 'b'], [['=1+1', 1.5], ['x;"y"', null], ['-2', -2]])).toBe('\uFEFFa;b\r\n\'=1+1;1,5\r\n"x;""y""";\r\n\'-2;-2\r\n')
})
