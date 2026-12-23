import ExcelJS from 'exceljs'
import { beforeAll, describe, expect, it } from 'vitest'
import { procurarDuplicados, LIMIAR_ALTO, sugerir, type Grupo } from '../../src/projetos/excel/nucleo/duplicados'
import { escreverExemplo, gerarExemplo } from '../../src/projetos/excel/nucleo/exemplo'
import { escreverXlsx, FOLHAS, verificarXlsx } from '../../src/projetos/excel/nucleo/exportar'
import { abrirCsv, abrirXlsx, detetarSeparador, ErroFicheiro, lerCsv, montarTabela } from '../../src/projetos/excel/nucleo/ficheiro'
import { limpar, type Plano } from '../../src/projetos/excel/nucleo/limpar'
import { reconhecer } from '../../src/projetos/excel/nucleo/reconhecer'
import { capitalizar, lerData, lerNumero, problema, regra, telefoneNacional } from '../../src/projetos/excel/nucleo/regras'
import { construir, type Decisoes } from '../../src/projetos/excel/nucleo/resultado'
import { fonetica, jaroWinkler, palavras, umaGralha } from '../../src/projetos/excel/nucleo/semelhanca'
import { reconhecerLocalidade } from '../../src/projetos/excel/nucleo/localidades'
import { letra, type Tabela, type TipoColuna } from '../../src/projetos/excel/nucleo/tipos'
import { nifValido } from '../../src/comum/nif'

const criar = () => new ExcelJS.Workbook()
const tipos: TipoColuna[] = ['codigo', 'nome', 'nif', 'telefone', 'email', 'morada', 'codigo_postal', 'localidade', 'data', 'valor']
const plano = (p: Partial<Plano> = {}): Plano => ({ tipos, desligadas: [], excecoes: [], edicoes: {}, ...p })
const juntar = (t: Tabela, linhas: ReturnType<typeof limpar>, gs: Grupo[]): Decisoes => Object.fromEntries(gs.map((g) => [g.id, { acao: 'juntar' as const, fora: [], escolhas: Object.fromEntries(tipos.map((tp, c) => [c, sugerir(linhas.linhas, g.linhas, c, tp, t.cabecalhos[c]!, (l, k) => linhas.pendentes.some((p) => p.linha === l && p.coluna === k))])) }]))

let bytes: Uint8Array, t: Tabela
beforeAll(async () => {
  const e = gerarExemplo()
  bytes = await escreverExemplo(e, criar)
  t = await abrirXlsx('clientes.xlsx', bytes, criar)
}, 30_000)

describe('leitura', () => {
  it('encontra o cabeçalho por baixo do título e mantém o número de cada linha', () => {
    expect(t.cabecalho).toBe(3)
    expect(t.linhas).toHaveLength(1200)
    expect(t.numeros[0]).toBe(4)
    expect(t.cabecalhos[1]).toBe('NOME DO CLIENTE')
  })
  it('CSV: separador, codificação, aspas e mudanças de linha', () => {
    const texto = 'Nome;Obs\r\n"Conceição; Lda";"disse ""olá""\nduas linhas"\r\nJosé;x\r\n'
    const latim = Uint8Array.from([...texto].map((c) => c.charCodeAt(0)))
    const a = abrirCsv('a.csv', latim)
    expect(a).toMatchObject({ separador: ';', codificacao: 'windows-1252', cabecalhos: ['Nome', 'Obs'] })
    expect(a.linhas).toEqual([['Conceição; Lda', 'disse "olá"\nduas linhas'], ['José', 'x']])
    expect(abrirCsv('b.csv', new TextEncoder().encode('\ufeffA,B\nç,2\n'))).toMatchObject({ separador: ',', codificacao: 'utf-8', linhas: [['ç', '2']] })
    expect(detetarSeparador('a\tb\n1,5\t2,5\n3,5\t4\n')).toBe('\t')
    expect(lerCsv('a;b\n', ';')).toEqual([['a', 'b']])
  })
  it('recusa ficheiros errados com uma explicação', async () => {
    await expect(abrirXlsx('x.xlsx', new TextEncoder().encode('isto não é um excel, de certeza'), criar)).rejects.toThrow(ErroFicheiro)
    await expect(abrirXlsx('x.xls', Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0]), criar)).rejects.toThrow('formato antigo')
    expect(() => abrirCsv('v.csv', new Uint8Array())).toThrow('não tem dados')
    expect(() => abrirCsv('v.csv', new TextEncoder().encode('Nome;NIF\n'))).toThrow('Não há linhas')
    expect(() => montarTabela('g', '', [], [['a'], ...Array.from({ length: 20_001 }, () => ['x'])])).toThrow('limite')
  })
  it('lê o resultado de fórmulas e texto formatado sem executar nada', async () => {
    const l = criar(), f = l.addWorksheet('F')
    f.addRow(['Nome', 'Total']); f.addRow([{ richText: [{ text: 'Ana ' }, { text: 'Sá' }] }, { formula: '1+1', result: 2 }])
    const x = await abrirXlsx('f.xlsx', new Uint8Array(await l.xlsx.writeBuffer()), criar)
    expect(x.linhas).toEqual([['Ana Sá', 2]])
  })
})

describe('reconhecer colunas', () => {
  it('acerta em todas as colunas do exemplo', () => {
    expect(t.cabecalhos.map((h, c) => reconhecer(h, t.linhas.map((l) => l[c]!)).tipo)).toEqual(tipos)
  })
  it('sem cabeçalhos úteis, acerta nas que têm um padrão próprio', () => {
    const r = t.cabecalhos.map((_, c) => reconhecer(`Coluna ${c + 1}`, t.linhas.map((l) => l[c]!)).tipo)
    for (const c of [1, 2, 3, 4, 5, 6, 7, 8, 9]) expect(r[c], t.cabecalhos[c]).toBe(tipos[c])
  })
})

describe('regras', () => {
  it('datas, com o dia primeiro', () => {
    expect(['05/03/2024', '5-3-24', '2024-03-05', '5 de março de 2024', '5 mar 2024', '45356', '03/25/2024'].map(lerData)).toEqual(['2024-03-05', '2024-03-05', '2024-03-05', '2024-03-05', '2024-03-05', '2024-03-05', '2024-03-25'])
    expect(['31/02/2024', 'a confirmar', '99/99/9999', ''].map(lerData)).toEqual([null, null, null, null])
  })
  it('números portugueses e ingleses', () => {
    expect(['1.234,50 €', '1 234,5', '1,234.50', '-12,3', '1234.5', 'abc'].map(lerNumero)).toEqual([1234.5, 1234.5, 1234.5, -12.3, 1234.5, null])
  })
  it('maiúsculas, partículas e formas jurídicas', () => {
    expect(['MARIA DA SILVA', 'josé d’almeida', 'COSTA & FILHOS, LDA', 'Rui MacDonald', 'ANA SÁ-NOGUEIRA'].map(capitalizar)).toEqual(['Maria da Silva', 'José d’Almeida', 'Costa & Filhos, Lda.', 'Rui MacDonald', 'Ana Sá-Nogueira'])
  })
  it('telefones, NIF, e-mails e códigos postais', () => {
    expect(['+351 912 345 678', '00351912345678', '(239) 123-456', '91234567', '812345678'].map(telefoneNacional)).toEqual(['912345678', '912345678', '239123456', null, null])
    expect(regra('nif')!.aplicar('PT 508 123 456')).toBe('508123456')
    expect(regra('email')!.aplicar(' Ana.Sa @MAIL,example. ')).toBe('ana.sa@mail.example')
    expect(regra('codigo_postal')!.aplicar(3000123)).toBe('3000-123')
    expect(regra('vazios')!.aplicar('N/A')).toBeNull()
    expect(problema('123456780', 'nif')).toBe('NIF com algarismo de controlo errado')
  })
  it('localidades: corrige o provável e não inventa', () => {
    expect(['COIMBRA', 'Coimrba', 'Evora', 'V. N. Gaia', 'Figeira da Foz'].map(reconhecerLocalidade)).toEqual(['Coimbra', 'Coimbra', 'Évora', 'Vila Nova de Gaia', 'Figueira da Foz'])
    expect(['Buarcos', 'Xpto', 'Quiaios'].map(reconhecerLocalidade)).toEqual([null, null, null])
  })
})

describe('limpeza e desfazer', () => {
  it('é estável: aplicar as regras ao resultado não muda mais nada', () => {
    const um = limpar(t, plano())
    expect(limpar({ ...t, linhas: um.linhas }, plano()).alteracoes).toEqual([])
  })
  it('o registo permite voltar ao original', () => {
    const { linhas, alteracoes } = limpar(t, plano({ edicoes: { '3:1': 'Nome Novo' } }))
    const copia = linhas.map((l) => [...l])
    for (const a of [...alteracoes].reverse()) { expect(copia[a.linha]![a.coluna]).toEqual(a.depois); copia[a.linha]![a.coluna] = a.antes }
    expect(copia).toEqual(t.linhas)
  })
  it('desligar uma regra ou uma célula desfaz só isso', () => {
    const tudo = limpar(t, plano()), sem = limpar(t, plano({ desligadas: ['telefone'] }))
    expect(sem.alteracoes.filter((a) => a.regra === 'telefone')).toHaveLength(0)
    expect(sem.linhas.map((l) => l[1])).toEqual(tudo.linhas.map((l) => l[1]))
    const alvo = tudo.alteracoes.find((a) => a.regra === 'codigo_postal')!
    const uma = limpar(t, plano({ excecoes: [`codigo_postal:${alvo.linha}:${alvo.coluna}`] }))
    expect(uma.linhas[alvo.linha]![alvo.coluna]).toEqual(alvo.antes)
    expect(uma.alteracoes).toHaveLength(tudo.alteracoes.length - 1)
  })
  it('uma correção manual passa pelas regras e resolve o pendente', () => {
    const p = limpar(t, plano()).pendentes.find((x) => tipos[x.coluna] === 'telefone')!
    const r = limpar(t, plano({ edicoes: { [`${p.linha}:${p.coluna}`]: '+351912345678' } }))
    expect(r.linhas[p.linha]![p.coluna]).toBe('912 345 678')
    expect(r.pendentes.some((x) => x.linha === p.linha && x.coluna === p.coluna)).toBe(false)
  })
})

describe('semelhança', () => {
  it('Jaro-Winkler, valores de referência', () => {
    expect(jaroWinkler('martha', 'marhta')).toBeCloseTo(0.9611, 4)
    expect(jaroWinkler('dixon', 'dicksonx')).toBeCloseTo(0.8133, 4)
    expect(jaroWinkler('', 'a')).toBe(0)
  })
  it('fonética do português', () => {
    for (const [a, b] of [['Luís', 'Luiz'], ['Sousa', 'Souza'], ['Baptista', 'Batista'], ['Teresa', 'Thereza'], ['Victor', 'Vítor'], ['Queirós', 'Queiroz'], ['Conceição', 'Conceissão']]) expect(fonetica(a!), a).toBe(fonetica(b!))
    expect(fonetica('Rita')).not.toBe(fonetica('Rute'))
    expect(palavras('Silva, Ana Maria da')).toEqual(['ana', 'maria', 'silva'])
    expect(palavras('Lemos & Gouveia, Lda.')).toEqual(['lemos', 'gouveia'])
    expect([umaGralha('123', '124'), umaGralha('123', '132'), umaGralha('123', '12'), umaGralha('123', '321')]).toEqual([true, true, true, false])
  })
})

describe('duplicados com verdade conhecida', () => {
  it.each([2026, 1, 2, 3, 4])('semente %i: precisão e cobertura altas com poucas comparações', (s) => {
    const e = gerarExemplo(1200, s)
    const x = limpar({ ...t, linhas: e.linhas }, plano())
    const r = procurarDuplicados(x.linhas, tipos)
    const reais = new Map<number, number>()
    for (const v of e.verdade) reais.set(v, (reais.get(v) ?? 0) + 1)
    const total = [...reais.values()].reduce((a, n) => a + (n * (n - 1)) / 2, 0)
    const conta = (gs: Grupo[]) => { let certos = 0, todos = 0; for (const g of gs) for (let i = 0; i < g.linhas.length; i++) for (let j = i + 1; j < g.linhas.length; j++) { todos++; if (e.verdade[g.linhas[i]!] === e.verdade[g.linhas[j]!]) certos++ } return { certos, todos } }
    const c = conta(r.grupos), alta = conta(r.grupos.filter((g) => g.pontos >= LIMIAR_ALTO))
    process.env.MEDIR && console.log(s, { precisao: c.certos / c.todos, cobertura: c.certos / total, ...c, total, alta, comparacoes: r.comparacoes })
    expect(c.certos / c.todos).toBeGreaterThanOrEqual(0.96)
    expect(c.certos / total).toBeGreaterThanOrEqual(0.93)
    expect(alta.certos / alta.todos).toBeGreaterThanOrEqual(0.98)
    expect(r.comparacoes).toBeLessThan(r.possiveis / 100)
  })
  it('explica cada campo e nunca junta dois NIF válidos diferentes', () => {
    const r = procurarDuplicados(limpar(t, plano()).linhas, tipos)
    for (const g of r.grupos) {
      const nifs = new Set(g.linhas.map((l) => String(limpar(t, plano()).linhas[l]![2] ?? '')).filter(nifValido))
      expect(nifs.size).toBeLessThanOrEqual(1)
      expect(g.pares.every((p) => p.campos.length > 1 && p.campos.every((c) => c.motivo))).toBe(true)
      if (g.linhas[0]! > 300) break
    }
  })
})

describe('ficheiro final', () => {
  it('lido de volta: linhas certas, tipos certos, registo completo e nada perdido', async () => {
    const l = limpar(t, plano()), gs = procurarDuplicados(l.linhas, tipos).grupos
    const r = construir(t, l, tipos, gs, juntar(t, l, gs), { rejeitar: ['nif'] })
    expect(r.limpos.length + r.rejeitados.length).toBe(1200)
    const x = await escreverXlsx(r, criar)
    expect(await verificarXlsx(x, r, criar)).toBe(true)
    const livro = criar()
    await livro.xlsx.load(x.slice().buffer as never)
    expect(livro.worksheets.map((f) => f.name)).toEqual([...FOLHAS])
    const f = livro.getWorksheet(FOLHAS[0])!
    expect(f.autoFilter).toBeTruthy()
    expect(f.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
    expect(f.rowCount).toBe(r.limpos.length + 1)
    let datas = 0
    f.eachRow((linha, n) => {
      if (n === 1) return
      const nif = linha.getCell(3).value, data = linha.getCell(9), total = linha.getCell(10)
      if (nif) expect(nifValido(String(nif))).toBe(true)
      if (data.value instanceof Date) { datas++; expect(data.numFmt).toBe('dd/mm/yyyy') }
      expect(typeof total.value).toBe('number')
      expect(total.numFmt).toBe('#,##0.00')
    })
    expect(datas).toBeGreaterThan(1000)
    const reg = livro.getWorksheet(FOLHAS[1])!
    expect(reg.rowCount).toBe(r.registo.length + 1)
    // Cada célula do registo aponta para o valor que estava mesmo no ficheiro original.
    const original = criar()
    await original.xlsx.load(bytes.slice().buffer as never)
    const vistas = new Set<string>()
    reg.eachRow((linha, n) => {
      const celula = String(linha.getCell(1).value)
      if (n === 1 || vistas.has(celula)) return
      vistas.add(celula)
      expect(linha.getCell(4).value).toEqual(original.worksheets[0]!.getCell(celula).value)
    })
    // O total de compras não se perde ao juntar.
    const soma = (ls: unknown[]) => Math.round(ls.reduce<number>((s, v) => s + (typeof v === 'number' ? v : 0), 0))
    const semNif = construir(t, l, tipos, gs, juntar(t, l, gs), { rejeitar: [] })
    const semNome = new Set(semNif.rejeitados.filter((q) => q.motivo === 'Sem nome').map((q) => q.linha))
    expect(soma(semNif.limpos.map((q) => q.valores[9]))).toBe(soma(l.linhas.filter((_, i) => !semNome.has(t.numeros[i]!)).map((q) => q[9])))
  }, 40_000)
  it('respeita a decisão por grupo: separar, retirar um membro e escolher campos', () => {
    const l = limpar(t, plano()), gs = procurarDuplicados(l.linhas, tipos).grupos, g = gs.find((x) => x.linhas.length === 2)!
    const [a, b] = g.linhas as [number, number]
    const base = { acao: 'juntar' as const, fora: [], escolhas: { 1: b } }
    const sim = construir(t, l, tipos, [g], { [g.id]: base }, { rejeitar: [] })
    expect(sim.gruposJuntos).toBe(1)
    expect(sim.limpos.find((x) => x.linha === t.numeros[a])!.valores[1]).toEqual(l.linhas[b]![1])
    expect(sim.rejeitados.find((x) => x.linha === t.numeros[b])!.motivo).toBe(`Duplicado da linha ${t.numeros[a]}`)
    for (const d of [{ ...base, acao: 'separar' as const }, { ...base, fora: [b] }]) expect(construir(t, l, tipos, [g], { [g.id]: d }, { rejeitar: [] }).gruposJuntos).toBe(0)
  })
  it('texto que parece fórmula sai como texto', async () => {
    const x: Tabela = montarTabela('p', '', [], [['Nome', 'Nota'], ['Ana Sá', '=HYPERLINK("http://x")']])
    const ts: TipoColuna[] = ['nome', 'texto'], l = limpar(x, plano({ tipos: ts }))
    const livro = criar()
    await livro.xlsx.load((await escreverXlsx(construir(x, l, ts, [], {}, { rejeitar: [] }), criar)).slice().buffer as never)
    expect(livro.worksheets[0]!.getCell('B2').value).toBe('=HYPERLINK("http://x")')
    expect(letra(0) + letra(25) + letra(26)).toBe('AZAA')
  })
})
