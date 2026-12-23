import { PDFArray, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { diaUtil, feriados, pascoa, somarMeses, somarUteis, uteisEntre } from '../../src/projetos/garantias/datas'
import { criarExemplo, fotosExemplo } from '../../src/projetos/garantias/exemplo'
import { avaliar, examinarRevisoes, verifica } from '../../src/projetos/garantias/motor'
import { gerarPdf } from '../../src/projetos/garantias/pdf'
import { estados, mudarEstado, permitidas, prazoDe, transicoes, valorPedido, type Estado, type Pedido } from '../../src/projetos/garantias/pedido'
import { versaoEm, versoes } from '../../src/projetos/garantias/regras'
import { celula, csv, filtrar, painel, semFiltros } from '../../src/projetos/garantias/resumo'
import { controloVin, criarVin, examinarVin } from '../../src/projetos/garantias/vin'

const HOJE = '2026-06-15'
/** Pedido coberto por inteiro. Cada caso muda só o que quer provar. */
const base = (x: Partial<Pedido> = {}): Pedido => ({
  numero: 'G-2026-0900', oficina: 'coimbra', vin: criarVin('LX0T45', 'S', 1500), modelo: 'trilho', matricula: 'AA-00-AA', dataVenda: '2025-02-10', km: 7200,
  revisoes: [{ data: '2025-06-01', km: 1000 }, { data: '2026-05-10', km: 6400 }], dataAvaria: '2026-06-10', ref: 'EL-325', descricao: 'Estator sem carga em duas fases.', relatorio: '',
  linhas: [{ id: 'a', tipo: 'peca', ref: 'EL-325', descricao: 'Estator do alternador', quantidade: 1, preco: 214 }, { id: 'b', tipo: 'mao_de_obra', ref: 'EL-325', descricao: 'Substituir estator', quantidade: 2.1, preco: 42 }],
  fotos: fotosExemplo(7200, 'EL-325'), estado: 'rascunho', historico: [{ data: '2026-06-10', para: 'rascunho', quem: 'oficina', autor: 'Rui' }], decisao: null, ...x,
})
const linha = (ref: string, preco: number, horas: number) => ({ ref, linhas: [{ id: 'a', tipo: 'peca' as const, ref, descricao: ref, quantidade: 1, preco }, { id: 'b', tipo: 'mao_de_obra' as const, ref, descricao: 'Mão de obra', quantidade: horas, preco: 42 }] })
const anterior = (n: number, dataAvaria: string, x: Partial<Pedido> = {}) => base({ numero: `G-2025-000${n}`, dataAvaria, estado: 'pago', ...x })

describe('número de quadro', () => {
  it('confirma o algarismo de controlo de um exemplo publicado', () => {
    expect(controloVin('1M8GDM9AXKP042788')).toBe('X')
    expect(controloVin('11111111111111111')).toBe('1')
  })
  it('deteta qualquer troca de um algarismo quando o controlo é obrigatório', () => {
    const vin = criarVin('LX0U12', 'S', 3456)
    expect(examinarVin(vin)).toMatchObject({ valido: true, modelo: 'urbe', serie: 3456, controlo: 'confirmado' })
    for (let i = 11; i < 17; i++) for (const d of '0123456789') if (d !== vin[i]) expect(examinarVin(vin.slice(0, i) + d + vin.slice(i + 1)).valido).toBe(false)
  })
  it('não exige controlo a um quadro europeu e recusa I, O e Q', () => {
    expect(examinarVin(criarVin('TX0R70', 'S', 12))).toMatchObject({ valido: true, controlo: 'nao_obrigatorio' })
    expect(examinarVin('TX0R70ABOSA000012')).toMatchObject({ valido: false })
    expect(examinarVin('TX0R70')).toMatchObject({ valido: false, motivo: 'Tem 6 caracteres; devem ser 17.' })
  })
})

describe('dias úteis portugueses', () => {
  it.each([[2024, '2024-03-31'], [2025, '2025-04-20'], [2026, '2026-04-05'], [2027, '2027-03-28'], [2038, '2038-04-25'], [2000, '2000-04-23']])('Páscoa de %i', (a, d) => expect(pascoa(a)).toBe(d))
  it('calcula os feriados móveis', () => {
    expect(feriados(2026).size).toBe(13)
    expect(feriados(2026).get('2026-04-03')).toBe('Sexta-feira Santa')
    expect(feriados(2026).get('2026-06-04')).toBe('Corpo de Deus')
    expect(diaUtil('2026-06-10')).toBe(false)
  })
  it('salta fins de semana e feriados nos dois sentidos', () => {
    expect(somarUteis('2026-04-02', 1)).toBe('2026-04-06')
    expect(somarUteis('2026-12-23', 2)).toBe('2026-12-28')
    expect(somarUteis('2026-12-28', -2)).toBe('2026-12-23')
    expect(uteisEntre('2026-12-23', '2027-01-04')).toBe(6)
    expect(uteisEntre('2027-01-04', '2026-12-23')).toBe(-6)
    expect(somarMeses('2024-01-31', 1)).toBe('2024-02-29')
  })
})

describe('motor de elegibilidade', () => {
  const falhas = (p: Pedido, todos: Pedido[] = []) => { const a = avaliar(p, todos, HOJE); return { ...a, regras: [...a.geral, ...a.linhas.flatMap((l) => l.resultados)].filter((r) => r.estado !== 'cumpre').map((r) => `${r.regra}:${r.estado}`) } }
  const TERMO = '2022-05-01', REV = { revisoes: [{ data: '2022-08-01', km: 1000 }, { data: '2023-07-01', km: 4000 }, { data: '2024-06-15', km: 9000 }, { data: '2025-06-01', km: 14000 }, { data: '2026-05-20', km: 19000 }], km: 19500 }
  const serie = (n: number) => criarVin('LX0T45', 'N', n)
  const casos: [string, Partial<Pedido>, Pedido[], string, number, string[]][] = [
    ['tudo em ordem', {}, [], 'total', 302.2, []],
    ['horas acima do tempo padrão', { linhas: base().linhas.map((l) => l.id === 'b' ? { ...l, quantidade: 3 } : l) }, [], 'parcial', 302.2, ['tempo-padrao:limita']],
    ['preço acima da tabela', { linhas: base().linhas.map((l) => l.id === 'a' ? { ...l, preco: 250 } : l) }, [], 'parcial', 302.2, ['preco-tabela:limita']],
    ['prazo elétrico no último dia', { dataVenda: '2023-06-10', revisoes: [] }, [], 'total', 302.2, []],
    ['prazo elétrico vencido na véspera', { dataVenda: '2023-06-09', revisoes: [] }, [], 'recusa', 0, ['prazo:falha', 'ligacao:falha']],
    ['motor dentro dos 48 meses, com revisões', { ...linha('MT-140', 118, 3), dataVenda: '2022-06-20', ...REV }, [], 'total', 244, []],
    ['motor sem a última revisão', { ...linha('MT-140', 118, 3), dataVenda: '2025-02-10', km: 9000, revisoes: [{ data: '2025-06-01', km: 1000 }] }, [], 'recusa', 0, ['revisoes:falha', 'ligacao:falha']],
    ['elétrico sem revisões continua coberto', { revisoes: [], km: 9000 }, [], 'total', 302.2, []],
    ['motor acima dos quilómetros', { ...linha('MT-140', 118, 3), dataVenda: '2025-05-01', km: 50001, revisoes: Array.from({ length: 9 }, (_, i) => ({ data: `2025-${String(i + 6).padStart(2, '0')}-01`.replace('-13-', '-12-').replace('-14-', '-12-'), km: 1000 + i * 6000 })) }, [], 'recusa', 0, ['quilometros:falha', 'ligacao:falha']],
    ['desgaste nos primeiros meses', { ...linha('TV-410', 36, 0.5), dataVenda: '2026-02-01', km: 2200, revisoes: [] }, [], 'total', 57, []],
    ['desgaste fora do período', linha('TV-410', 36, 0.5), [], 'recusa', 0, ['desgaste:falha', 'ligacao:falha']],
    ['peça de desgaste junta a uma avaria coberta', { linhas: [...base().linhas, { id: 'c', tipo: 'peca', ref: 'TV-410', descricao: 'Pastilhas', quantidade: 1, preco: 36 }] }, [], 'parcial', 302.2, ['desgaste:falha']],
    ['consumível acima do teto', { linhas: [...base().linhas, { id: 'c', tipo: 'consumivel', ref: 'EL-325', descricao: 'Óleo', quantidade: 1, preco: 41 }] }, [], 'parcial', 332.2, ['consumiveis:limita']],
    ['mão de obra sem peça é avaliada por si', { linhas: [base().linhas[1]!] }, [], 'total', 88.2, []],
    ['submissão no limite', { dataAvaria: '2026-05-14' }, [], 'total', 302.2, []],
    ['submissão fora do prazo', { dataAvaria: '2026-05-12', revisoes: [] }, [], 'recusa', 0, ['submissao:falha']],
    ['uma só fotografia', { fotos: base().fotos.slice(0, 1) }, [], 'informacao', 302.2, ['fotografias:falha']],
    ['quadro errado', { vin: 'LX0T45AB0SA001500' }, [], 'informacao', 302.2, ['quadro:falha']],
    ['campanha dispensa um prazo vencido', { ...linha('EL-310', 88.6, 0.8), vin: serie(2300), dataVenda: TERMO, revisoes: [] }, [], 'total', 122.2, ['campanha:dispensa', 'prazo:dispensada', 'campanha:dispensa']],
    ['fora da série da campanha', { ...linha('EL-310', 88.6, 0.8), vin: serie(2601), dataVenda: TERMO, revisoes: [] }, [], 'recusa', 0, ['prazo:falha', 'ligacao:falha']],
    ['peça substituída há menos de um ano', { dataVenda: TERMO, revisoes: [] }, [anterior(1, '2025-06-20')], 'total', 302.2, ['peca-substituida:dispensa', 'prazo:dispensada', 'peca-substituida:dispensa']],
    ['peça substituída há mais de um ano', { dataVenda: TERMO, revisoes: [] }, [anterior(1, '2025-06-05')], 'recusa', 0, ['prazo:falha', 'ligacao:falha']],
    ['terceira avaria igual sem relatório', {}, [anterior(1, '2025-09-01'), anterior(2, '2026-01-20')], 'informacao', 302.2, ['reincidencia:falha', 'peca-substituida:dispensa', 'peca-substituida:dispensa']],
    ['terceira avaria igual com relatório', { relatorio: 'Causa: ficha do estator com corrosão, substituída.' }, [anterior(1, '2025-09-01'), anterior(2, '2026-01-20')], 'total', 302.2, ['peca-substituida:dispensa', 'peca-substituida:dispensa']],
    ['reparação recusada não conta como substituição', { dataVenda: TERMO, revisoes: [] }, [anterior(1, '2025-09-01', { estado: 'recusado' })], 'recusa', 0, ['prazo:falha', 'ligacao:falha']],
  ]
  it.each(casos)('%s', (_, x, outros, conclusao, coberto, regras) => {
    const r = falhas(base(x), outros)
    expect({ conclusao: r.conclusao, coberto: r.coberto, regras: r.regras.toSorted() }).toEqual({ conclusao, coberto, regras: regras.toSorted() })
  })
  it('usa a versão em vigor na entrada na oficina', () => {
    expect(versaoEm('2025-12-31').id).toBe('2025.1')
    expect(versaoEm('2026-01-01').id).toBe('2026.1')
    const p = base({ ...linha('MT-140', 118, 3), dataVenda: '2022-06-20', ...REV })
    expect(avaliar(p, [], HOJE, versoes[0]).conclusao).toBe('recusa')
    expect(avaliar(p, [], HOJE, versoes[1]).conclusao).toBe('total')
  })
  it('todas as regras usam factos que existem e deixam a explicação preenchida', () => {
    for (const v of versoes) for (const p of [base(), base({ fotos: [], vin: 'X', dataVenda: '2015-01-01', km: 90000, ...linha('TR-210', 500, 9) }), base({ ...linha('MT-140', 900, 9), dataVenda: '2018-01-01', km: 90000 })]) {
      const a = avaliar(p, [anterior(1, '2026-01-01')], HOJE, v)
      for (const r of [...a.geral, ...a.linhas.flatMap((l) => l.resultados)]) expect(r.texto).not.toMatch(/[{}]|undefined|null|NaN/)
    }
    expect(() => verifica({ facto: 'nada', op: '=', valor: 1 }, {})).toThrow('Facto desconhecido')
  })
  it('aponta a revisão que falhou', () => {
    const plano = { primeiraKm: 1000, primeiraMeses: 6, km: 6000, meses: 12 }, tol = { km: 500, dias: 30 }
    expect(examinarRevisoes(plano, '2025-01-01', [{ data: '2025-03-01', km: 1500 }], '2025-09-01', 7000, tol).emDia).toBe(true)
    expect(examinarRevisoes(plano, '2025-01-01', [{ data: '2025-03-01', km: 1501 }], '2025-09-01', 7000, tol)).toMatchObject({ emDia: false, texto: expect.stringContaining('1.ª revisão') })
    expect(examinarRevisoes(plano, '2025-01-01', [{ data: '2025-03-01', km: 900 }], '2026-05-01', 3000, tol)).toMatchObject({ emDia: false, texto: expect.stringContaining('2.ª revisão') })
  })
})

describe('estados', () => {
  it('só aceita as transições previstas e pela parte certa', () => {
    const lista = Object.keys(estados) as Estado[]
    for (const de of lista) for (const para of lista) {
      const t = transicoes.find((x) => x.de === de && x.para === para)
      const tentar = (quem: 'oficina' | 'marca') => () => mudarEstado(base({ estado: de }), para, quem, 'Ana', HOJE, 'nota', { linhas: {}, total: 0, nota: '' })
      if (t) { expect(tentar(t.quem)().estado).toBe(para); expect(tentar(t.quem === 'marca' ? 'oficina' : 'marca')).toThrow('pertence') } else for (const q of ['oficina', 'marca'] as const) expect(tentar(q)).toThrow()
    }
    expect(permitidas('pago')).toEqual([])
  })
  it('exige nota, exige decisão e apaga a decisão contestada', () => {
    expect(() => mudarEstado(base({ estado: 'em_analise' }), 'pedido_info', 'marca', 'Ana', HOJE)).toThrow('nota')
    expect(() => mudarEstado(base({ estado: 'em_analise' }), 'recusado', 'marca', 'Ana', HOJE)).toThrow('decidido')
    expect(mudarEstado(base({ estado: 'recusado', decisao: { linhas: {}, total: 0, nota: '' } }), 'em_analise', 'oficina', 'Ana', HOJE, 'Junto fatura.').decisao).toBeNull()
  })
  it('conta o prazo em dias úteis e assinala o que vence', () => {
    const p = base({ estado: 'submetido', historico: [{ data: '2026-06-09', para: 'submetido', quem: 'oficina', autor: 'Rui' }] })
    expect(prazoDe(p, '2026-06-11')).toMatchObject({ data: '2026-06-15', faltam: 2, nivel: 'proximo' })
    expect(prazoDe(p, '2026-06-15')!.nivel).toBe('hoje')
    expect(prazoDe(p, '2026-06-16')).toMatchObject({ nivel: 'vencido', faltam: -1 })
  })
})

describe.each(['2026-12-23', '2026-01-08', '2027-07-31'])('exemplo em %s', (hoje) => {
  const l = criarExemplo(hoje)
  it('é coerente', () => {
    expect(l).toHaveLength(60)
    expect(new Set(l.map((p) => p.numero)).size).toBe(60)
    expect(new Set(l.map((p) => p.estado)).size).toBe(8)
    for (const p of l) {
      expect(examinarVin(p.vin)).toMatchObject({ valido: true, modelo: p.modelo })
      expect(p.dataVenda < p.dataAvaria && p.dataAvaria <= hoje).toBe(true)
      p.historico.forEach((h, i) => { if (i) { expect(h.data >= p.historico[i - 1]!.data && h.data <= hoje).toBe(true); expect(transicoes.some((t) => t.de === p.historico[i - 1]!.para && t.para === h.para && t.quem === h.quem)).toBe(true) } })
      for (const r of p.revisoes) expect(r.km <= p.km && r.data <= p.dataAvaria).toBe(true)
      if (p.decisao) expect(p.decisao.total).toBeLessThanOrEqual(valorPedido(p))
      expect(['aprovado_total', 'aprovado_parcial', 'recusado', 'pago'].includes(p.estado)).toBe(!!p.decisao)
    }
  })
  it('o painel soma o mesmo que a lista e a pesquisa ignora acentos', () => {
    const r = painel(l, hoje)
    expect(r.avarias.reduce((s, a) => s + a.total, 0)).toBe(60)
    expect(r.pagos + r.porPagar + r.semDecisao + l.filter((p) => ['rascunho', 'recusado'].includes(p.estado)).length).toBe(60)
    expect(filtrar(l, { ...semFiltros, estado: 'todos', texto: 'TENSAO regulador' }, hoje).every((p) => /tensão/i.test(p.descricao) || p.ref === 'EL-310')).toBe(true)
    expect(filtrar(l, { ...semFiltros, texto: 'nãoexiste' }, hoje)).toEqual([])
  })
})

it('o CSV neutraliza fórmulas e escapa separadores', () => {
  expect(celula('=1+1')).toBe("'=1+1")
  expect(celula('a;"b"')).toBe('"a;""b"""')
  const t = csv([base({ descricao: '=HYPERLINK("x")' })], [], HOJE).split('\r\n')
  expect(t[0]!.startsWith('\uFEFFPedido;Estado')).toBe(true)
  expect(t[1]).toContain(`"'=HYPERLINK(""x"")"`)
  expect(t[1]).toContain('302,20')
})

/** Lê o texto de cada página a partir do ficheiro gravado: descomprime os fluxos e descodifica WinAnsi. */
async function lerPdf(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  const paginas = doc.getPages().map((p) => {
    const c = p.node.Contents()
    const fluxos = c instanceof PDFArray ? c.asArray().map((r) => doc.context.lookup(r)) : [c]
    const ops = fluxos.map((s) => s instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(s).decode()).toString('latin1') : '').join('\n')
    return [...ops.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].map((m) => new TextDecoder('windows-1252').decode(Buffer.from(m[1]!, 'hex')))
  })
  const imagens = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image') && o.dict.get(PDFName.of('ColorSpace')) !== PDFName.of('DeviceGray')).length
  return { doc, paginas, imagens }
}
describe('processo em PDF', () => {
  // Um PNG de 1x1 válido.
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
  it('relê com acentos, valores, fotografias e numeração certa', async () => {
    const p = base({ descricao: 'Ruído à frente: ação do travão não é contínua, há óleo no êmbolo. 漢 €', historico: Array.from({ length: 40 }, (_, i) => ({ data: '2026-06-10', para: 'em_analise' as const, quem: 'marca' as const, autor: 'Conceição Leitão', nota: `Observação ${i + 1}: ${'verificação da peça e da ligação à massa. '.repeat(4)}` })) })
    const { doc, paginas, imagens } = await lerPdf(await gerarPdf(p, avaliar(p, [], HOJE), [{ legenda: 'Conta-quilómetros', tipo: 'png', bytes: png }, { legenda: 'Peça', tipo: 'png', bytes: png }, { legenda: 'Ligação', tipo: 'png', bytes: png }], HOJE))
    const tudo = paginas.flat().join(' ')
    expect(doc.getTitle()).toBe('Processo de garantia G-2026-0900')
    expect(paginas.length).toBeGreaterThan(2)
    paginas.forEach((t, i) => expect(t).toContain(`Página ${i + 1} de ${paginas.length}`))
    expect(tudo).toContain('Ruído à frente: ação do travão não é contínua, há óleo no êmbolo. ? €')
    for (const t of [p.vin, 'Conceição Leitão', '302,20 €', 'Observação 40', 'Conta-quilómetros', 'condições 2026.1']) expect(tudo).toContain(t)
    expect(imagens).toBe(3)
  })
  it('os pedidos do exemplo não têm caracteres por representar', async () => {
    const l = criarExemplo(HOJE)
    for (const p of l.slice(0, 8)) {
      const { paginas } = await lerPdf(await gerarPdf(p, avaliar(p, l, HOJE), [], HOJE))
      expect(paginas.flat().join(' ')).toContain(p.numero)
      expect(paginas.flat().join('')).not.toContain('?')
    }
  })
})
