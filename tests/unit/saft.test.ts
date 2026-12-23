import { describe, expect, it } from 'vitest'
import { comControlo } from '../../src/comum/nif'
import { Auditor, csv, foraDeOrdem, relatorioCsv, type Resultado } from '../../src/projetos/saft/auditoria'
import { fluxoSaft, gerarSaft, paraBytes, plantados } from '../../src/projetos/saft/gerador'
import { ErroLeitura, LeitorSaft, codificacao, lerFluxo } from '../../src/projetos/saft/leitor'
import { taxaEm } from '../../src/projetos/saft/tabelas'

async function auditar(fluxo: ReadableStream<Uint8Array>): Promise<Resultado> {
  const a = new Auditor(), l = new LeitorSaft(a)
  await lerFluxo(fluxo, l)
  return a.terminar(l.ignorados)
}
/** Entrega os bytes em bocados pequenos, para cortar etiquetas e letras a meio. */
const deBytes = (b: Uint8Array, passo = b.length) => new ReadableStream<Uint8Array>({
  start(c) { for (let i = 0; i < b.length; i += passo) c.enqueue(b.slice(i, i + passo)); c.close() },
})
const deTexto = (t: string, passo?: number) => deBytes(paraBytes(t), passo)

const documento = ({ numero = 'FT A/1', data = '2026-07-01', tipo = 'FT', estado = 'N', lado = 'Credit', valor = '100.00', regiao = 'PT', codigo = 'NOR', taxa = '23', iva = '23.00', liquido = valor, bruto = '123.00', atcud = '', extra = '', facto = data }: Partial<Record<'numero' | 'data' | 'tipo' | 'estado' | 'lado' | 'valor' | 'regiao' | 'codigo' | 'taxa' | 'iva' | 'liquido' | 'bruto' | 'atcud' | 'extra' | 'facto', string>> = {}) =>
  `<Invoice><InvoiceNo>${numero}</InvoiceNo><ATCUD>${atcud || `ABCD1234-${numero.split('/')[1]}`}</ATCUD><DocumentStatus><InvoiceStatus>${estado}</InvoiceStatus><SourceBilling>P</SourceBilling></DocumentStatus><Hash>0</Hash><HashControl>0</HashControl><InvoiceDate>${data}</InvoiceDate><InvoiceType>${tipo}</InvoiceType><CustomerID>1</CustomerID><Line><LineNumber>1</LineNumber><ProductCode>P</ProductCode><ProductDescription>Artigo</ProductDescription><Quantity>1</Quantity><UnitPrice>${valor}</UnitPrice><TaxPointDate>${facto}</TaxPointDate>${tipo === 'NC' ? '<References><Reference>FT A/1</Reference></References>' : ''}<Description>Artigo</Description><${lado}Amount>${valor}</${lado}Amount><Tax><TaxType>IVA</TaxType><TaxCountryRegion>${regiao}</TaxCountryRegion><TaxCode>${codigo}</TaxCode><TaxPercentage>${taxa}</TaxPercentage></Tax>${extra}</Line><DocumentTotals><TaxPayable>${iva}</TaxPayable><NetTotal>${liquido}</NetTotal><GrossTotal>${bruto}</GrossTotal></DocumentTotals></Invoice>`
const ficheiro = (docs: string[], { registos = docs.length, debito = '0.00', credito = (100 * docs.length).toFixed(2), inicio = '2026-01-01', fim = '2026-12-31', taxas = [['PT', 'NOR', '23']], antes = '', declaracao = '<?xml version="1.0" encoding="windows-1252"?>' } = {}) =>
  `${declaracao}<AuditFile xmlns="urn:OECD:StandardAuditFile-Tax:PT_1.04_01"><Header><AuditFileVersion>1.04_01</AuditFileVersion><TaxRegistrationNumber>${comControlo('50900001')}</TaxRegistrationNumber><CompanyName>Teste</CompanyName><StartDate>${inicio}</StartDate><EndDate>${fim}</EndDate><SoftwareCertificateNumber>0</SoftwareCertificateNumber></Header><MasterFiles><Customer><CustomerID>1</CustomerID><CustomerTaxID>999999990</CustomerTaxID><CompanyName>Café Ação</CompanyName><BillingAddress><Country>PT</Country></BillingAddress></Customer><Product><ProductCode>P</ProductCode></Product><TaxTable>${taxas.map(([r, c, t]) => `<TaxTableEntry><TaxType>IVA</TaxType><TaxCountryRegion>${r}</TaxCountryRegion><TaxCode>${c}</TaxCode><TaxPercentage>${t}</TaxPercentage></TaxTableEntry>`).join('')}</TaxTable></MasterFiles><SourceDocuments>${antes}<SalesInvoices><NumberOfEntries>${registos}</NumberOfEntries><TotalDebit>${debito}</TotalDebit><TotalCredit>${credito}</TotalCredit>${docs.join('')}</SalesInvoices></SourceDocuments></AuditFile>`
const regras = (r: Resultado) => r.ocorrencias.map((o) => o.regra).sort()

describe('exemplo gerado', () => {
  it('encontra exatamente os erros plantados, e nenhum a mais', async () => {
    const r = await auditar(fluxoSaft({ comErros: true }))
    const chave = (o: { regra: string; alvo: string; linha?: string }) => `${o.regra} | ${o.alvo} | ${o.linha ?? ''}`
    expect(r.ocorrencias.map(chave).sort()).toEqual(plantados().map(chave).sort())
    expect(r.documentos).toBe(3534)
    // Tudo o que aponta para um documento tem o detalhe guardado para se poder abrir.
    expect(r.ocorrencias.filter((o) => /^(FT|FS|FR|NC) /.test(o.alvo) && !o.documento)).toEqual([])
  })
  it('não aponta nada no exemplo sem erros', async () => {
    const r = await auditar(fluxoSaft({ comErros: false }))
    expect(r.ocorrencias).toEqual([])
    const soma = r.mapa.reduce((s, m) => s + m.base, 0)
    expect(Math.abs(soma - r.liquido)).toBeLessThan(1)
  })
  it('gera sempre o mesmo ficheiro', () => {
    expect([...gerarSaft({ comErros: true, escala: 0.02 })].join('')).toBe([...gerarSaft({ comErros: true, escala: 0.02 })].join(''))
  })
})

describe('leitura', () => {
  it('dá o mesmo resultado com o ficheiro cortado em bocados de 7 bytes', async () => {
    const t = ficheiro([documento()])
    const r = await auditar(deTexto(t, 7))
    expect(r.ocorrencias).toEqual([])
    expect(r).toEqual(await auditar(deTexto(t)))
  })
  it('lê acentos em windows-1252 e em UTF-8', async () => {
    const comErro = ficheiro([documento({ iva: '1.00', bruto: '101.00' })])
    const nome = (r: Resultado) => Object.values(r.guardados)[0]!.nomeCliente
    expect(nome(await auditar(deTexto(comErro)))).toBe('Café Ação')
    expect(nome(await auditar(deBytes(new TextEncoder().encode(comErro.replace('windows-1252', 'UTF-8')), 5)))).toBe('Café Ação')
    expect(codificacao(new Uint8Array([0xef, 0xbb, 0xbf, 60]))).toEqual({ nome: 'utf-8', saltar: 3 })
  })
  it('explica os ficheiros que não consegue ler', async () => {
    const bom = ficheiro([documento()])
    const falha = (t: string | Uint8Array) => auditar(typeof t === 'string' ? deTexto(t) : deBytes(t)).then(() => '', (e: Error) => { expect(e).toBeInstanceOf(ErroLeitura); return e.message })
    expect(await falha('')).toMatch(/vazio/)
    expect(await falha(bom.slice(0, -400))).toMatch(/incompleto/)
    expect(await falha('<html><body>nada</body></html>')).toMatch(/não é um ficheiro SAF-T/)
    expect(await falha(bom.replace('</Header>', '</Cabecalho>'))).toMatch(/não é um XML válido/)
    expect(await falha(bom.replace('windows-1252', 'UTF-8'))).toMatch(/outra codificação/)
    expect(await falha(bom.replace(/<SourceDocuments>.*<\/SourceDocuments>/, ''))).toMatch(/não tem documentos de venda/)
    // Entidades externas nunca são resolvidas: o ficheiro é recusado.
    expect(await falha(bom.replace('<AuditFile', '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///c:/windows/win.ini">]><AuditFile').replace('Café Ação', '&a;'))).toMatch(/não é um XML válido/)
  })
  it('salta as tabelas que não examina e diz quais foram', async () => {
    const r = await auditar(deTexto(ficheiro([documento()], { antes: '<Payments><NumberOfEntries>9</NumberOfEntries><Payment><Line><LineNumber>1</LineNumber></Line></Payment></Payments>' })))
    expect(r.ocorrencias).toEqual([])
    expect(r.ignorados).toEqual(['Payments'])
  })
})

describe('regras', () => {
  it('usa a taxa em vigor na data, por região', () => {
    expect(taxaEm('PT-AC', 'NOR', '2021-06-30')).toBe(18)
    expect(taxaEm('PT-AC', 'NOR', '2021-07-01')).toBe(16)
    expect(taxaEm('PT-MA', 'RED', '2024-09-30')).toBe(5)
    expect(taxaEm('PT-MA', 'RED', '2024-10-01')).toBe(4)
    expect(taxaEm('PT', 'INT', '2026-01-01')).toBe(13)
  })
  it('aceita a taxa antiga numa nota de crédito, mas não numa fatura', async () => {
    const taxas = [['PT-AC', 'NOR', '18']]
    const base = { regiao: 'PT-AC', taxa: '18', iva: '18.00', bruto: '118.00' }
    expect(regras(await auditar(deTexto(ficheiro([documento({ ...base, tipo: 'NC', numero: 'NC A/1', lado: 'Debit' })], { taxas, debito: '100.00', credito: '0.00' }))))).toEqual([])
    expect(regras(await auditar(deTexto(ficheiro([documento(base)], { taxas }))))).toEqual(['iva-taxa'])
    // Fatura de agosto por um serviço prestado em junho de 2021, antes da mudança.
    expect(regras(await auditar(deTexto(ficheiro([documento({ ...base, data: '2021-07-02', facto: '2021-06-28', atcud: '0' })], { taxas, inicio: '2021-01-01', fim: '2021-12-31' }))))).toEqual([])
  })
  it('deixa os anulados fora do total e reconhece quando entram', async () => {
    const docs = [documento(), documento({ numero: 'FT A/2', estado: 'A' }), documento({ numero: 'FT A/3', estado: 'F' })]
    expect(regras(await auditar(deTexto(ficheiro(docs, { credito: '100.00' }))))).toEqual([])
    expect(regras(await auditar(deTexto(ficheiro(docs, { credito: '300.00' }))))).toEqual(['anulados-totais'])
    expect(regras(await auditar(deTexto(ficheiro(docs, { credito: '150.00' }))))).toEqual(['cab-total'])
  })
  it('só exige ATCUD a partir de 2023', async () => {
    const de = (data: string) => auditar(deTexto(ficheiro([documento({ data, atcud: '0' })], { inicio: '2022-01-01', fim: '2023-12-31' })))
    expect(regras(await de('2022-12-31'))).toEqual([])
    expect(regras(await de('2023-01-01'))).toEqual(['atcud-formato'])
  })
  it('aponta um salto por intervalo, mesmo com os documentos por ordem trocada', async () => {
    const r = await auditar(deTexto(ficheiro([5, 1, 9, 2].map((n) => documento({ numero: `FT A/${n}` })))))
    expect(r.ocorrencias.map((o) => o.detalhe)).toEqual(['Faltam os documentos FT A/3 a FT A/4', 'Faltam os documentos FT A/6 a FT A/8'])
    expect(r.series[0]).toMatchObject({ primeiro: 1, ultimo: 9, emFalta: 5 })
  })
  it('culpa só a data errada, e não todos os documentos a seguir', () => {
    expect(foraDeOrdem([1, 2, 3, 4, 5], [20260701, 20260702, 20260930, 20260703, 20260704])).toEqual([{ numero: 3, data: 20260930, limite: 'entre 02/07/2026 e 03/07/2026' }])
    expect(foraDeOrdem([3, 1, 2], [20260703, 20260701, 20260702])).toEqual([])
    expect(foraDeOrdem([], [])).toEqual([])
  })
})

describe('exportação', () => {
  it('neutraliza fórmulas e separa bem as colunas', async () => {
    expect(csv([['=1+1', '@cmd', '-5,00', 'a;b', 'diz "olá"']])).toBe('\ufeff\'=1+1;\'@cmd;-5,00;"a;b";"diz ""olá"""\r\n')
    const r = await auditar(fluxoSaft({ comErros: true }))
    const linhas = relatorioCsv(r).trim().split('\r\n')
    expect(linhas).toHaveLength(r.ocorrencias.length + 1)
  })
})

describe('ficheiro grande', () => {
  it('lê cerca de 50 MB sem guardar o conteúdo', { timeout: 60_000 }, async () => {
    let bytes = 0
    const contar = new TransformStream<Uint8Array, Uint8Array>({ transform(b, c) { bytes += b.length; c.enqueue(b) } })
    const r = await auditar(fluxoSaft({ comErros: false, escala: 6.6 }).pipeThrough(contar))
    expect(bytes).toBeGreaterThan(45e6)
    expect(r.documentos).toBeGreaterThan(23_000)
    expect(r.ocorrencias).toEqual([])
    expect(Object.keys(r.guardados)).toHaveLength(0)
  })
})
