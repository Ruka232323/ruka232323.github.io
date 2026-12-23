import { describe, expect, it } from 'vitest'
import { atribuir, type Aresta } from '../../src/projetos/conciliacao/atribuicao'
import { gerarExemplo } from '../../src/projetos/conciliacao/exemplo'
import { centimos, dataIso, descodificar, lerCsv, lerExtratoCsv, lerFaturasCsv } from '../../src/projetos/conciliacao/leitura'
import { corresponder, semFatura, tratamentos } from '../../src/projetos/conciliacao/manual'
import { assinatura, conciliar } from '../../src/projetos/conciliacao/motor'
import { quaseIguais } from '../../src/projetos/conciliacao/nomes'
import { lerOfx } from '../../src/projetos/conciliacao/ofx'
import { calcularSaldos, mapaCsv, restos } from '../../src/projetos/conciliacao/saldos'
import { combinacoes } from '../../src/projetos/conciliacao/subconjuntos'
import { reduzir, type Trabalho } from '../../src/projetos/conciliacao/trabalho'
import { DEFINICOES, ErroImportacao, type Fatura, type Movimento } from '../../src/projetos/conciliacao/tipos'

const mov = (id: string, data: string, valor: number, descricao: string, tipo = ''): Movimento => ({ id, data, valor, descricao, tipo })
const fat = (id: string, entidade: string, aberto: number, vencimento = '2026-11-15', data = '2026-10-15', nif = ''): Fatura => ({ id, lado: 'cliente', entidade, nif, data, vencimento, total: Math.abs(aberto), aberto })
const correr = (movimentos: Movimento[], faturas: Fatura[], extra = {}) => conciliar({ movimentos, faturas, definicoes: DEFINICOES, ...extra })
const pares = (r: ReturnType<typeof correr>) => Object.fromEntries(r.sugestoes.map((s) => [s.movimentos.join('+'), s.faturas.map((f) => f.fatura).sort().join('+')]))

describe('leitura', () => {
  it('lê valores em cêntimos inteiros', () => {
    const casos: [string, number | null][] = [['1.234,56', 123456], ['1,234.56', 123456], ['1234.5', 123450], ['-12,00', -1200], ['(12,00)', -1200], ['12,00-', -1200], ['+7', 700], ['1.234', 123400], ['1.234.567,89', 123456789], ['0.125', 13], ['12,3 €', 1230], ['', null], ['abc', null], ['1,2,3', null], ['0,29', 29], ['-0', 0]]
    for (const [t, c] of casos) expect([t, centimos(t)]).toEqual([t, c])
    expect(dataIso('20261130120000[0:WET]')).toBe('2026-11-30')
    expect(dataIso('30-11-2026')).toBe('2026-11-30')
    expect(dataIso('31/02/2026')).toBeNull()
  })
  it('lê OFX 1.x sem fecho de etiquetas, com valores vazios e entidades', () => {
    const e = lerOfx('OFXHEADER:100\r\nCHARSET:1252\r\n\r\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>EUR<BANKACCTFROM><ACCTID>123</BANKACCTFROM><BANKTRANLIST>\n<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261103<TRNAMT>10,50<FITID>1<NAME>SILVA &amp; FILHOS<MEMO>\n</STMTTRN>\n<STMTTRN><TRNTYPE>DEBIT\n<DTPOSTED>20261104\n<TRNAMT>-3.20\n<FITID>2\n<NAME>\n<MEMO>A < B\n</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>107.30<DTASOF>20261130</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>')
    expect(e.movimentos).toEqual([mov('1', '2026-11-03', 1050, 'SILVA & FILHOS', 'CREDIT'), mov('2', '2026-11-04', -320, 'A < B', 'DEBIT')])
    expect(e).toMatchObject({ conta: '123', saldoFinal: 10730, inicio: '2026-11-03', fim: '2026-11-04' })
  })
  it('lê OFX 2.x em XML e ignora repetições do mesmo identificador', () => {
    const t = '<STMTTRN><TRNTYPE>CREDIT</TRNTYPE><DTPOSTED>20261103</DTPOSTED><TRNAMT>5.00</TRNAMT><FITID>9</FITID><NAME>Cr&#233;dito</NAME><MEMO></MEMO></STMTTRN>'
    const e = lerOfx(`<?xml version="1.0" encoding="UTF-8"?><?OFX OFXHEADER="200" VERSION="211"?><OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>EUR</CURDEF><BANKTRANLIST>${t}${t}${t.replace('5.00', '6.00')}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`)
    expect(e.movimentos.map((m) => [m.id, m.valor, m.descricao])).toEqual([['9', 500, 'Crédito'], ['9#2', 600, 'Crédito']])
    expect(e.avisos).toHaveLength(1)
  })
  it('descobre a codificação, incluindo a página 850', () => {
    const cabeca = (c: string) => [...`CHARSET:${c}\r\n`].map((x) => x.charCodeAt(0))
    expect(descodificar(new Uint8Array([...cabeca('850'), 0x87, 0x84, 0xc6])).texto).toContain('çäã')
    expect(descodificar(new Uint8Array([...cabeca('1252'), 0xe7, 0xe3])).texto).toContain('çã')
    // Declara 1252, mas está em UTF-8: acontece com frequência.
    expect(descodificar(new Uint8Array([...cabeca('1252'), 0xc3, 0xa7])).texto).toContain('ç')
  })
  it('lê CSV com aspas, títulos fora do sítio e ordem decrescente', () => {
    expect(lerCsv('a;"b;""c""\nd";e\n')).toEqual([['a', 'b;"c"\nd', 'e']])
    const e = lerExtratoCsv('Conta;0001\n\nData;Descritivo;Débito;Crédito;Saldo\n05-11-2026;Compra;10,00;;90,00\n04-11-2026;Venda;;50,00;100,00\nTotal;;;;\n')
    expect(e.movimentos.map((m) => [m.data, m.valor])).toEqual([['2026-11-04', 5000], ['2026-11-05', -1000]])
    expect(e.saldoFinal).toBe(9000)
    expect(e.avisos).toHaveLength(1)
    expect(() => lerExtratoCsv('x;y\n1;2')).toThrow(ErroImportacao)
  })
  it('dá às faturas o sinal que terão no banco', () => {
    const { faturas } = lerFaturasCsv('Documento;Tipo;Entidade;Data;Em aberto\nFT 1/1;Cliente;A;01-11-2026;10,00\nNC 1/1;Cliente;A;01-11-2026;4,00\nFT 9/9;Fornecedor;B;01-11-2026;7,00\n')
    expect(faturas.map((f) => f.aberto)).toEqual([1000, -400, -700])
  })
})

describe('atribuição ótima', () => {
  const guloso = (as: Aresta[]) => { const l = new Set(), c = new Set(); return [...as].sort((a, b) => b.pontos - a.pontos).filter((a) => !l.has(a.linha) && !c.has(a.coluna) && (l.add(a.linha), c.add(a.coluna), true)) }
  const soma = (as: Aresta[]) => as.reduce((s, a) => s + a.pontos, 0)
  it('acerta onde escolher sempre o melhor par falha', () => {
    const as = [{ linha: 0, coluna: 0, pontos: 90 }, { linha: 0, coluna: 1, pontos: 85 }, { linha: 1, coluna: 0, pontos: 80 }]
    expect(guloso(as)).toHaveLength(1)
    expect(atribuir(as).map((a) => [a.linha, a.coluna]).sort()).toEqual([[0, 1], [1, 0]])
  })
  it('é igual à procura exaustiva em mil casos ao acaso', () => {
    let s = 7
    const al = () => (s = (s * 48271) % 2147483647) / 2147483647
    let melhorQueGuloso = 0
    for (let k = 0; k < 1000; k++) {
      const n = 1 + Math.floor(al() * 5), m = 1 + Math.floor(al() * 5), as: Aresta[] = []
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (al() < 0.6) as.push({ linha: i, coluna: j, pontos: 1 + Math.floor(al() * 99) })
      const melhor = (i: number, usadas: number): number => i === n ? 0 : Math.max(melhor(i + 1, usadas), ...as.filter((a) => a.linha === i && !(usadas & (1 << a.coluna))).map((a) => a.pontos + melhor(i + 1, usadas | (1 << a.coluna))))
      const r = atribuir(as)
      expect(new Set(r.map((a) => a.linha)).size).toBe(r.length)
      expect(new Set(r.map((a) => a.coluna)).size).toBe(r.length)
      expect(soma(r)).toBe(melhor(0, 0))
      if (soma(r) > soma(guloso(as))) melhorQueGuloso++
    }
    expect(melhorQueGuloso).toBeGreaterThan(50)
  })
  it('na conciliação, não deixa um pagamento sem fatura por causa do melhor par isolado', () => {
    // O pagamento de dia 9 só pode ser da primeira fatura: a segunda ainda não existia.
    const r = correr([mov('cedo', '2026-11-09', 73800, 'TRF DE GINASIO SERRADINHA'), mov('tarde', '2026-11-18', 73800, 'TRF DE GINASIO SERRADINHA')], [fat('FT A/1', 'Ginásio Serradinha, Lda', 73800, '2026-11-19'), fat('FT A/2', 'Ginásio Serradinha, Lda', 73800, '2026-12-13', '2026-11-13')])
    expect(pares(r)).toEqual({ cedo: 'FT A/1', tarde: 'FT A/2' })
    expect(r.sugestoes.every((s) => s.confianca < 85 && s.avisos.length)).toBe(true)
  })
})

describe('pagamentos agrupados', () => {
  it('encontra somas com notas de crédito', () => {
    expect(combinacoes([1000, 2500, -300, 700], 3200, 3200).solucoes.map((s) => s.indices)).toEqual([[0, 1, 2], [1, 3]])
  })
  it('para dentro do limite de passos, mesmo no pior caso', () => {
    const t = performance.now()
    const r = combinacoes(Array.from({ length: 40 }, (_, i) => 1000 + i * 2), 9_999, 9_999)
    expect(r.completa).toBe(false)
    expect(performance.now() - t).toBeLessThan(500)
  })
  it('desconta a nota de crédito e diz quantas combinações existem', () => {
    const r = correr([mov('m', '2026-11-20', 32000, 'TRF CRED DE OFICINA RIBASSOL')], [fat('FT A/1', 'Oficina Ribassol, Lda', 25000), fat('FT A/2', 'Oficina Ribassol, Lda', 10000), fat('NC A/1', 'Oficina Ribassol, Lda', -3000), fat('FT A/9', 'Padaria Vilarmor, Lda', 32000 - 10)])
    expect(pares(r)).toEqual({ m: 'FT A/1+FT A/2+NC A/1' })
    expect(r.sugestoes[0]!.confianca).toBeGreaterThanOrEqual(85)
  })
})

describe('motor', () => {
  it('não confia numa referência cortada que aponta para outro cliente', () => {
    const r = correr([mov('m', '2026-11-10', 5000, 'TRF CLINICA CORTICEIRA FT A2026/18')], [fat('FT A2026/18', 'Padaria Vilarmor, Lda', 90000), fat('FT A2026/1899', 'Clínica Corticeira, Lda', 5000)])
    expect(pares(r).m).not.toBe('FT A2026/18')
  })
  it('desconta a comissão só no que entra', () => {
    const f = fat('FT A/1', 'Colégio Olivedro, Lda', 20000)
    expect(correr([mov('m', '2026-11-15', 19850, 'FT A/1')], [f]).sugestoes[0]).toMatchObject({ diferenca: -150, destino: 'comissao', confianca: 90 })
    expect(correr([mov('m', '2026-11-15', -19850, 'TRF FT A/1')], [{ ...f, lado: 'fornecedor', aberto: -20000 }]).sugestoes[0]).toMatchObject({ etapa: 'parcial' })
  })
  it('assinala o segundo pagamento da mesma fatura', () => {
    const r = correr([mov('a', '2026-11-15', 20000, 'FT A/1'), mov('b', '2026-11-16', 20000, 'FT A/1')], [fat('FT A/1', 'Colégio Olivedro, Lda', 20000)])
    expect(pares(r)).toEqual({ a: 'FT A/1' })
    expect(r.avisos.b).toMatch(/duplicado/)
  })
  it('não repete o que foi recusado nem mexe no que foi confirmado', () => {
    const ms = [mov('m', '2026-11-15', 20000, 'FT A/1')], fs = [fat('FT A/1', 'Colégio Olivedro, Lda', 20000)]
    const s = correr(ms, fs).sugestoes[0]!
    expect(correr(ms, fs, { recusadas: [assinatura(s)] }).sugestoes).toEqual([])
    expect(correr(ms, fs, { fixas: [s] }).sugestoes).toEqual([])
  })
  it('tolera uma letra trocada no nome', () => {
    expect(quaseIguais('SERRADINHA', 'SERADINHA')).toBe(true)
    expect(quaseIguais('PADARIA', 'PEDREIRA')).toBe(false)
  })
})

describe('exemplo', () => {
  const x = gerarExemplo(), e = lerOfx(x.ofx), { faturas } = lerFaturasCsv(x.faturasCsv)
  const r = correr(e.movimentos, faturas)
  it('tem o tamanho anunciado e o leitor retira o movimento repetido', () => {
    expect(faturas).toHaveLength(150)
    expect(e.movimentos.length).toBeGreaterThanOrEqual(115)
    expect(e.avisos).toHaveLength(1)
  })
  it('nunca erra numa sugestão de confiança alta e resolve quase todas', () => {
    const erradas: string[] = [], falhas: string[] = []
    const de = new Map(r.sugestoes.flatMap((s) => s.movimentos.map((m) => [m, s] as const)))
    let certas = 0, comResposta = 0
    for (const m of e.movimentos) {
      const certo = x.certos[m.id]!, s = de.get(m.id)
      const dado = !s ? '' : s.etapa === 'despesa' || s.etapa === 'estorno' ? s.etapa : s.faturas.map((f) => f.fatura).sort().join('+')
      if (certo) { comResposta++; if (dado === certo) certas++; else falhas.push(`${m.descricao} | ${dado} | certo: ${certo} | ${s?.confianca}`) }
      if (s && s.confianca >= 85 && dado !== certo) erradas.push(`${m.descricao} | ${dado} | certo: ${certo} | ${s.confianca}`)
    }
    expect(erradas).toEqual([])
    console.log(`${certas} de ${comResposta} certas; alta: ${r.sugestoes.filter((s) => s.confianca >= 85).length}\n${falhas.join('\n')}`)
    expect(certas / comResposta).toBeGreaterThan(0.95)
  })
  it('mantém as contas: cada sugestão fecha e nenhuma fatura fica paga a mais', () => {
    const valor = new Map(e.movimentos.map((m) => [m.id, m.valor]))
    for (const s of r.sugestoes) expect(s.movimentos.reduce((t, m) => t + valor.get(m)!, 0)).toBe(s.faturas.reduce((t, f) => t + f.valor, 0) + s.diferenca)
    const usados = r.sugestoes.flatMap((s) => s.movimentos)
    expect(new Set(usados).size).toBe(usados.length)
    const falta = restos(faturas, r.sugestoes)
    for (const f of faturas) { expect(falta.get(f.id)! * Math.sign(f.aberto)).toBeGreaterThanOrEqual(0) }
  })
  it('explica a diferença entre os saldos até ao cêntimo, em qualquer ponto do trabalho', () => {
    for (const n of [0, 10, r.sugestoes.length]) {
      const s = calcularSaldos(e, x.saldoContabilistico, x.transito, r.sugestoes.slice(0, n), r.sugestoes.slice(n))
      expect(s.inexplicada).toBe(0)
      expect(s.diferenca).toBe(s.aConfirmar + s.porResolver - s.transito)
    }
    expect(calcularSaldos(e, x.saldoContabilistico + 1000, x.transito, [], r.sugestoes).inexplicada).toBe(-1000)
  })
  it('exporta uma linha por movimento, sem fórmulas, e a coluna do valor soma o extrato', () => {
    const s = calcularSaldos(e, x.saldoContabilistico, x.transito, r.sugestoes, [])
    const mau = { ...e, movimentos: e.movimentos.map((m, i) => (i ? m : { ...m, descricao: '=HYPERLINK("x")' })) }
    const linhas = lerCsv(mapaCsv(mau, faturas, s, x.transito, r.sugestoes, [], r.avisos).slice(1))
    const inicio = linhas.findIndex((l) => l[0] === 'Estado') + 1
    expect(linhas[inicio]![2]).toBe('\'=HYPERLINK("x")')
    expect(linhas.slice(inicio).reduce((t, l) => t + (centimos(l[3]!) ?? 0), 0)).toBe(e.movimentos.reduce((t, m) => t + m.valor, 0))
  })
  it('demora pouco com cinco mil movimentos', () => {
    const ms = Array.from({ length: 5000 }, (_, i) => { const b = e.movimentos[i % e.movimentos.length]!; return { ...b, id: `${b.id}-${i}`, valor: b.valor + (i % 97) } })
    const fs = Array.from({ length: 10_000 }, (_, i) => { const b = faturas[i % faturas.length]!; return { ...b, id: `${b.id}${i}`, aberto: b.aberto + Math.sign(b.aberto) * (i % 89) } })
    const t = performance.now()
    correr(ms, fs)
    console.log('5000 x 10000 em', Math.round(performance.now() - t), 'ms')
    expect(performance.now() - t).toBeLessThan(30_000)
  }, 40_000)
})

describe('à mão', () => {
  const fs = [fat('A', 'X', 10000, '2026-11-20'), fat('B', 'X', 5000, '2026-11-10')]
  const abertos = restos(fs, [])
  const fecha = (c: ReturnType<typeof corresponder>, valor: number) => expect(c.faturas.reduce((s, f) => s + f.valor, 0) + c.diferenca).toBe(valor)
  it('só propõe tratamentos que façam sentido', () => {
    expect(tratamentos(15000, [10000, 5000])).toEqual([])
    expect(tratamentos(12000, [10000, 5000])).toEqual(['parcial', 'comissao'])
    expect(tratamentos(16000, [10000, 5000])).toEqual(['adiantamento', 'comissao'])
    expect(tratamentos(9000, [12000, -2000])).toEqual(['comissao'])
    expect(tratamentos(-100, [100])).toEqual([])
  })
  it('num parcial, paga primeiro a fatura que vence antes', () => {
    const c = corresponder([mov('m', '2026-11-12', 12000, '')], fs, abertos, 'parcial')
    expect(c.faturas).toEqual([{ fatura: 'B', valor: 5000 }, { fatura: 'A', valor: 7000 }])
    fecha(c, 12000)
    expect(restos(fs, [c]).get('A')).toBe(3000)
  })
  it('separa a diferença e recusa uma sem tratamento', () => {
    const ms = [mov('m', '2026-11-12', 16000, '')]
    expect(() => corresponder(ms, fs, abertos)).toThrow('diferença')
    const c = corresponder(ms, fs, abertos, 'adiantamento')
    expect(c).toMatchObject({ diferenca: 1000, destino: 'adiantamento' })
    fecha(c, 16000)
  })
  it('confirma, recusa, corresponde à mão e desfaz tudo até ao início', () => {
    const e = lerOfx(gerarExemplo().ofx), faturas = lerFaturasCsv(gerarExemplo().faturasCsv).faturas
    const inicio: Trabalho = { ...correr(e.movimentos, faturas), extrato: e, faturas, partida: 0, transito: [], definicoes: DEFINICOES, avisosLeitura: [], confirmadas: [], recusadas: [], historico: [], mensagem: '' }
    const [a, b, c] = inicio.sugestoes
    let t = reduzir(inicio, { tipo: 'confirmar', ids: [a!.id, b!.id] })
    t = reduzir(t, { tipo: 'recusar', id: c!.id })
    t = reduzir(t, { tipo: 'manual', correspondencia: semFatura(e.movimentos.filter((m) => c!.movimentos.includes(m.id)), 'Outro') })
    expect([t!.confirmadas.length, t!.sugestoes.length, t!.recusadas.length]).toEqual([3, inicio.sugestoes.length - 3, 1])
    expect(reduzir(t, { tipo: 'reabrir', id: a!.id })!.sugestoes).toContain(a)
    for (let i = 0; i < 3; i++) t = reduzir(t, { tipo: 'desfazer' })
    expect(t).toMatchObject({ sugestoes: inicio.sugestoes, confirmadas: [], recusadas: [], avisos: inicio.avisos, historico: [] })
  })
})
