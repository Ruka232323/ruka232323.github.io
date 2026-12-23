import { comControlo } from '../../comum/nif'
import type { IdRegra } from './regras'

/** Mesmo algoritmo de comum/ui.tsx, repetido aqui porque aquele módulo importa o React e isto corre num Web Worker. */
function semente(n: number): () => number {
  let a = n
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Gera um SAF-T fictício, sempre igual para as mesmas opções. Os erros são plantados em sítios conhecidos e servem de prova nos testes. */
export interface Opcoes { comErros: boolean; /** Multiplica o número de documentos, para medir ficheiros grandes. */ escala?: number }
export interface Plantado { regra: IdRegra; alvo: string; linha?: string }

type Regiao = 'PT' | 'PT-AC' | 'PT-MA'
interface Artigo { codigo: string; descricao: string; preco: number; taxa: 'RED' | 'INT' | 'NOR' | 'ISE'; unidade: string; tipo: 'P' | 'S' }
interface ClienteG { id: string; nif: string; nome: string; pais: string; cidade: string; postal: string }
interface LinhaG { artigo: string; descricao: string; quantidade: string; unidade: string; preco: string; valor: number; lado: 'C' | 'D'; tipo: string; regiao: string; codigo: string; taxa: number; motivo?: string; codigoMotivo?: string; referencia?: string }
interface DocG { numero: string; atcud: string; estado: string; hash: string; data: string; hora: string; tipo: string; cliente: string; linhas: LinhaG[]; liquido: number; iva: number; bruto: number }

const INICIO = '2026-07-01', FIM = '2026-09-30'
const TAXAS: Record<Regiao, Record<'RED' | 'INT' | 'NOR', number>> = { PT: { RED: 6, INT: 13, NOR: 23 }, 'PT-AC': { RED: 4, INT: 9, NOR: 16 }, 'PT-MA': { RED: 4, INT: 12, NOR: 22 } }
const NOMES_TAXA = { RED: 'Taxa reduzida', INT: 'Taxa intermédia', NOR: 'Taxa normal' }

const SERIES: { tipo: string; serie: string; regiao: Regiao; quantos: number; primeiro: number; validacao: string }[] = [
  { tipo: 'FT', serie: 'A2026', regiao: 'PT', quantos: 1480, primeiro: 2911, validacao: 'JFX4K7TR' },
  { tipo: 'FT', serie: 'AC2026', regiao: 'PT-AC', quantos: 260, primeiro: 507, validacao: 'JFV9M2QD' },
  { tipo: 'FT', serie: 'MA2026', regiao: 'PT-MA', quantos: 310, primeiro: 622, validacao: 'JFH3W8NC' },
  { tipo: 'FS', serie: 'LJ2026', regiao: 'PT', quantos: 1220, primeiro: 2388, validacao: 'JFT6R5PK' },
  { tipo: 'FR', serie: 'W2026', regiao: 'PT', quantos: 190, primeiro: 371, validacao: 'JFM2D9XV' },
  { tipo: 'NC', serie: 'A2026', regiao: 'PT', quantos: 74, primeiro: 143, validacao: 'JFK8C4HZ' },
]

const FAMILIAS: [string, number, Artigo['taxa'], string, 'P' | 'S', string[]][] = [
  ['Resma de papel', 4.15, 'NOR', 'UN', 'P', ['A4 80 g', 'A4 90 g', 'A3 80 g', 'A4 reciclado', 'A5 80 g']],
  ['Caderno', 2.35, 'NOR', 'UN', 'P', ['A4 pautado', 'A4 quadriculado', 'A5 pautado', 'A5 liso', 'de argolas']],
  ['Esferográfica', 0.45, 'NOR', 'UN', 'P', ['azul', 'preta', 'vermelha', 'verde', 'de gel']],
  ['Pasta de arquivo', 2.8, 'NOR', 'UN', 'P', ['larga', 'estreita', 'com elástico', 'suspensa', 'com ferragem']],
  ['Toner', 58.9, 'NOR', 'UN', 'P', ['preto', 'ciano', 'magenta', 'amarelo', 'preto de alta capacidade']],
  ['Cadeira de escritório', 129, 'NOR', 'UN', 'P', ['sem braços', 'com braços', 'com apoio de cabeça', 'alta de balcão']],
  ['Secretária', 214.5, 'NOR', 'UN', 'P', ['120 cm', '140 cm', '160 cm', 'de canto', 'regulável em altura']],
  ['Detergente', 3.6, 'NOR', 'UN', 'P', ['para chão', 'para vidros', 'para loiça', 'desinfetante', 'multiusos']],
  ['Café em grão', 13.4, 'NOR', 'KG', 'P', ['lote da casa', 'descafeinado', 'biológico']],
  ['Água mineral', 0.32, 'INT', 'UN', 'P', ['33 cl', '50 cl', '1,5 l', '5 l']],
  ['Conserva de peixe', 1.95, 'INT', 'UN', 'P', ['atum', 'sardinha', 'cavala']],
  ['Livro técnico', 18.6, 'RED', 'UN', 'P', ['de contabilidade', 'de segurança no trabalho', 'de higiene alimentar', 'de gestão']],
  ['Leite', 0.88, 'RED', 'UN', 'P', ['meio gordo', 'magro', 'gordo']],
  ['Entrega', 6.5, 'NOR', 'UN', 'S', ['normal', 'no dia seguinte', 'com montagem']],
  ['Formação', 45, 'ISE', 'H', 'S', ['em primeiros socorros', 'em segurança no trabalho']],
]
const ATIVIDADES = ['Clínica', 'Oficina', 'Padaria', 'Gabinete', 'Residencial', 'Atelier', 'Colégio', 'Transportes', 'Farmácia', 'Mercearia', 'Serralharia', 'Lavandaria']
const LUGARES = ['Montalvor', 'Ribassol', 'Valmourisco', 'Pedrescuras', 'Lameiral Novo', 'Castroverde', 'Fontanelas de Cima', 'Olivedro', 'Brejoeira', 'Sobralinho Alto', 'Azinhanova', 'Marçalves']
const CIDADES: [string, string][] = [['Coimbra', '3000-001'], ['Figueira da Foz', '3080-001'], ['Porto', '4000-001'], ['Lisboa', '1000-001'], ['Aveiro', '3800-001'], ['Leiria', '2400-001']]

const artigos: Artigo[] = FAMILIAS.flatMap(([nome, preco, taxa, unidade, tipo, variantes], f) => variantes.map((v, i) => ({
  codigo: `${String(f + 1).padStart(2, '0')}${String(i + 1).padStart(2, '0')}`, descricao: `${nome} ${v}`, preco: Math.round(preco * (1 + i * 0.18) * 100) / 100, taxa, unidade, tipo,
})))
const clientes: ClienteG[] = [
  { id: 'CF', nif: '999999990', nome: 'Consumidor final', pais: 'Desconhecido', cidade: 'Desconhecido', postal: 'Desconhecido' },
  ...ATIVIDADES.flatMap((a, i) => LUGARES.map((l, j) => {
    const n = i * LUGARES.length + j
    const [cidade, postal] = CIDADES[n % CIDADES.length]!
    return { id: `C${String(n + 1).padStart(4, '0')}`, nif: comControlo(`5${String(9_000_000 + n * 6151).padStart(7, '0')}`), nome: `${a} ${l}, Lda`, pais: 'PT', cidade, postal }
  })),
  { id: 'E0001', nif: 'B00000000', nome: 'Suministros Valdelhoja, S.L.', pais: 'ES', cidade: 'Vigo', postal: '36201' },
  { id: 'E0002', nif: 'CHE000000000', nome: 'Büro Talwiesen AG', pais: 'CH', cidade: 'Berna', postal: '3000' },
]
const NIF_ERRADO: Record<string, string> = Object.fromEntries(['C0018', 'C0057', 'C0103'].map((id) => {
  const nif = clientes.find((c) => c.id === id)!.nif
  return [id, nif.slice(0, 5) + ((Number(nif[5]) + 1) % 10) + nif.slice(6)]
}))

/** Erros por documento: posição na série e alteração a fazer. A linha é indicada quando a regra é de linha. */
const ERROS: { em: [serie: string, posicao: number]; regra: IdRegra; linha?: number; mudar: (d: DocG, l: LinhaG) => void }[] = [
  { em: ['FT A2026', 212], regra: 'doc-liquido', mudar: (d) => { d.liquido += 1500; d.bruto += 1500 } },
  { em: ['FT A2026', 903], regra: 'doc-liquido', mudar: (d) => { d.liquido -= 240; d.bruto -= 240 } },
  { em: ['FT MA2026', 88], regra: 'doc-iva', mudar: (d) => { d.iva += 317; d.bruto += 317 } },
  { em: ['FT A2026', 1277], regra: 'doc-iva', mudar: (d) => { d.iva -= 96; d.bruto -= 96 } },
  { em: ['FR W2026', 61], regra: 'doc-bruto', mudar: (d) => { d.bruto -= 2500 } },
  { em: ['FT AC2026', 45], regra: 'iva-taxa', linha: 1, mudar: (d, l) => { l.codigo = 'NOR'; l.taxa = 18; delete l.motivo; delete l.codigoMotivo; totais(d) } },
  { em: ['FT AC2026', 190], regra: 'iva-taxa', linha: 2, mudar: (d, l) => { l.codigo = 'NOR'; l.taxa = 23; delete l.motivo; delete l.codigoMotivo; totais(d) } },
  { em: ['FT MA2026', 240], regra: 'iva-taxa', linha: 1, mudar: (d, l) => { l.codigo = 'RED'; l.taxa = 5; delete l.motivo; delete l.codigoMotivo; totais(d) } },
  { em: ['FT A2026', 401], regra: 'isencao-falta', linha: 1, mudar: (d, l) => { isentar(l); delete l.codigoMotivo; totais(d) } },
  { em: ['FR W2026', 122], regra: 'isencao-falta', linha: 1, mudar: (d, l) => { isentar(l); delete l.codigoMotivo; delete l.motivo; totais(d) } },
  { em: ['FT A2026', 655], regra: 'isencao-codigo', linha: 2, mudar: (d, l) => { isentar(l); l.codigoMotivo = 'M08'; l.motivo = 'IVA - autoliquidação'; totais(d) } },
  { em: ['FT A2026', 1120], regra: 'isencao-indevida', linha: 1, mudar: (d, l) => { l.codigo = 'NOR'; l.taxa = 23; l.motivo = 'Isento artigo 9.º do CIVA'; l.codigoMotivo = 'M07'; totais(d) } },
  { em: ['FT A2026', 777], regra: 'imposto-tabela', linha: 1, mudar: (d, l) => { l.codigo = 'OUT'; l.taxa = 23; delete l.motivo; delete l.codigoMotivo; totais(d) } },
  { em: ['FT A2026', 330], regra: 'cliente-inexistente', mudar: (d) => { d.cliente = 'C0999' } },
  { em: ['FT A2026', 518], regra: 'artigo-inexistente', linha: 2, mudar: (_, l) => { l.artigo = '9901' } },
  { em: ['FS LJ2026', 700], regra: 'artigo-inexistente', linha: 1, mudar: (_, l) => { l.artigo = '9902' } },
  { em: ['NC A2026', 0], regra: 'data-periodo', mudar: (d) => { d.data = '2026-06-30' } },
  { em: ['FT A2026', 1050], regra: 'data-ordem', mudar: (d) => { d.data = '2026-07-20' } },
  { em: ['FT MA2026', 130], regra: 'data-ordem', mudar: (d) => { d.data = '2026-09-21' } },
  { em: ['FS LJ2026', 95], regra: 'atcud-formato', mudar: (d) => { d.atcud = '0' } },
  { em: ['FT A2026', 1333], regra: 'atcud-numero', mudar: (d) => { d.atcud = d.atcud.replace(/\d+$/, (n) => String(Number(n) - 1)) } },
  { em: ['FR W2026', 150], regra: 'atcud-serie', mudar: (d) => { d.atcud = d.atcud.replace(/^[^-]+/, 'JFX4K7TR') } },
  { em: ['FS LJ2026', 1011], regra: 'hash-formato', mudar: (d) => { d.hash = d.hash.slice(0, 120) } },
  { em: ['FT A2026', 1401], regra: 'linha-valor', linha: 1, mudar: (_, l) => { l.preco = (Number(l.preco) * 1.1 + 1).toFixed(2) } },
  { em: ['FS LJ2026', 444], regra: 'serie-tipo', mudar: (d) => { d.tipo = 'FT' } },
  { em: ['NC A2026', 22], regra: 'nc-referencia', mudar: (d) => { for (const l of d.linhas) delete l.referencia } },
  { em: ['NC A2026', 51], regra: 'sinal', mudar: (d) => { for (const l of d.linhas) l.lado = 'C' } },
  { em: ['FT A2026', 60], regra: 'anulado-zerado', mudar: (d) => { d.estado = 'A'; for (const l of d.linhas) { l.valor = 0; l.preco = '0.00' } totais(d) } },
  { em: ['FT A2026', 1180], regra: 'valor-invalido', linha: 2, mudar: (d, l) => { l.valor = -l.valor; totais(d) } },
]
const SALTOS: Record<string, { posicao: number; quantos: number }[]> = { 'FT A2026': [{ posicao: 820, quantos: 1 }], 'FS LJ2026': [{ posicao: 300, quantos: 3 }] }
const REPETIDO = { serie: 'FT AC2026', posicao: 120 }
const ARTIGO_REPETIDO = '0503'

const centimos = (n: number) => Math.round(n * 100)
const decimal = (c: number) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, '0')}`
function isentar(l: LinhaG) { l.codigo = 'ISE'; l.taxa = 0; l.motivo = 'Isento artigo 9.º do CIVA'; l.codigoMotivo = 'M07' }
/** O imposto é arredondado por taxa, e não por linha: é uma das formas correntes e obriga a auditoria a ter folga. */
function totais(d: DocG) {
  const porTaxa = new Map<number, number>()
  let saldo = 0
  for (const l of d.linhas) { saldo += l.valor; porTaxa.set(l.taxa, (porTaxa.get(l.taxa) ?? 0) + l.valor) }
  d.liquido = Math.abs(saldo)
  d.iva = Math.abs([...porTaxa].reduce((s, [t, v]) => s + Math.round((v * t) / 100), 0))
  d.bruto = d.liquido + d.iva
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const DIAS: string[] = []
for (let t = Date.UTC(2026, 6, 1); t <= Date.UTC(2026, 8, 30); t += 86_400_000) { const d = new Date(t); if (d.getUTCDay() !== 0) DIAS.push(d.toISOString().slice(0, 10)) }

function* documentos({ comErros, escala = 1 }: Opcoes): Generator<DocG> {
  for (const [indice, s] of SERIES.entries()) {
    const al = semente(7000 + indice)
    const inteiro = (n: number) => Math.floor(al() * n)
    const nome = `${s.tipo} ${s.serie}`
    const total = Math.round(s.quantos * escala)
    let numero = s.primeiro
    for (let p = 0; p < total; p++) {
      if (comErros) {
        numero += SALTOS[nome]?.find((x) => x.posicao === p)?.quantos ?? 0
        if (REPETIDO.serie === nome && REPETIDO.posicao === p) numero--
      }
      const nc = s.tipo === 'NC'
      const estrangeiro = nome === 'FT A2026' && al() < 0.03
      const cliente = estrangeiro ? clientes[clientes.length - 1 - inteiro(2)]! : s.tipo === 'FS' ? clientes[0]! : clientes[1 + inteiro(clientes.length - 3)]!
      const linhas: LinhaG[] = []
      const quantas = s.tipo === 'FS' ? 1 + inteiro(3) : 2 + inteiro(nc ? 2 : 6)
      for (let i = 0; i < quantas; i++) {
        const a = artigos[inteiro(artigos.length)]!
        const porPeso = a.unidade === 'KG'
        const quantidade = porPeso ? (5 + inteiro(90)) / 10 : 1 + inteiro(a.preco > 50 ? 3 : 24)
        const desconto = al() < 0.25 ? 1 - (1 + inteiro(4)) * 0.05 : 1
        const preco = Math.round(a.preco * desconto * 10_000) / 10_000
        const isento = a.taxa === 'ISE' || estrangeiro
        const l: LinhaG = {
          artigo: a.codigo, descricao: a.descricao, quantidade: String(quantidade), unidade: a.unidade, preco: preco.toFixed(4), valor: centimos(quantidade * preco), lado: nc ? 'D' : 'C',
          tipo: 'IVA', regiao: s.regiao, codigo: isento ? 'ISE' : a.taxa, taxa: isento ? 0 : TAXAS[s.regiao][a.taxa as 'NOR'],
        }
        if (isento) {
          if (a.taxa === 'ISE') isentar(l)
          else if (cliente.pais === 'ES') { l.motivo = 'Isento artigo 14.º do RITI'; l.codigoMotivo = 'M16' } else { l.motivo = 'Isento artigo 14.º do CIVA'; l.codigoMotivo = 'M05' }
        }
        if (nc) l.referencia = `FT A2026/${2000 + inteiro(900)}`
        linhas.push(l)
      }
      let hash = ''
      for (let i = 0; i < 171; i++) hash += B64[inteiro(64)]
      const d: DocG = {
        numero: `${nome}/${numero}`, atcud: `${s.validacao}-${numero}`, estado: al() < 0.012 || (nc && p === 40) ? 'A' : 'N', hash: `${hash}=`,
        data: DIAS[Math.floor((p / total) * DIAS.length)]!, hora: `${String(9 + inteiro(9)).padStart(2, '0')}:${String(inteiro(60)).padStart(2, '0')}:${String(inteiro(60)).padStart(2, '0')}`,
        tipo: s.tipo, cliente: cliente.id, linhas, liquido: 0, iva: 0, bruto: 0,
      }
      totais(d)
      if (comErros) for (const e of ERROS) if (e.em[0] === nome && e.em[1] === p) { if (e.regra !== 'anulado-zerado') d.estado = 'N'; e.mudar(d, linhas[(e.linha ?? 1) - 1]!) }
      yield d
      numero++
    }
  }
}

/** O que a auditoria tem de encontrar no exemplo com erros: exatamente isto. */
export function plantados(): Plantado[] {
  const porPosicao = new Map<string, string>()
  const contagem = new Map<string, number>()
  for (const d of documentos({ comErros: true })) {
    const serie = d.numero.slice(0, d.numero.indexOf('/'))
    const p = contagem.get(serie) ?? 0
    contagem.set(serie, p + 1)
    porPosicao.set(`${serie}#${p}`, d.numero)
  }
  return [
    { regra: 'cab-registos', alvo: 'Cabeçalho das vendas' }, { regra: 'cab-total', alvo: 'Cabeçalho das vendas' }, { regra: 'anulados-totais', alvo: 'Cabeçalho das vendas' },
    ...Object.keys(NIF_ERRADO).map((id) => ({ regra: 'nif-invalido' as const, alvo: `Cliente ${id}` })),
    { regra: 'tabela-repetida', alvo: `Artigo ${ARTIGO_REPETIDO}` },
    ...Object.entries(SALTOS).flatMap(([s, l]) => l.map(() => ({ regra: 'numero-salto' as const, alvo: `Série ${s}` }))),
    { regra: 'numero-repetido', alvo: porPosicao.get(`${REPETIDO.serie}#${REPETIDO.posicao}`)! },
    ...ERROS.map((e) => ({ regra: e.regra, alvo: porPosicao.get(`${e.em[0]}#${e.em[1]}`)!, linha: e.linha === undefined ? undefined : String(e.linha) })),
  ]
}

const xml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const e = (nome: string, valor: string | number) => `<${nome}>${xml(String(valor))}</${nome}>`

/** Devolve o ficheiro aos bocados. São precisas duas passagens: os totais de controlo vêm antes dos documentos. */
export function* gerarSaft(o: Opcoes): Generator<string> {
  let registos = 0, debito = 0, credito = 0, debitoAnulado = 0
  for (const d of documentos(o)) {
    registos++
    for (const l of d.linhas) {
      if (d.estado === 'A') { if (l.lado === 'D') debitoAnulado += l.valor } else if (l.lado === 'D') debito += l.valor
      else credito += l.valor
    }
  }
  if (o.comErros) { registos += 2; credito += 125_000; debito += debitoAnulado }

  yield `<?xml version="1.0" encoding="windows-1252"?>\n<AuditFile xmlns="urn:OECD:StandardAuditFile-Tax:PT_1.04_01">\n<Header>${[
    e('AuditFileVersion', '1.04_01'), e('CompanyID', 'Coimbra 000000'), e('TaxRegistrationNumber', comControlo('50900001')), e('TaxAccountingBasis', 'F'),
    e('CompanyName', 'Papelaria Industrial Montalvor, Lda'), `<CompanyAddress>${e('AddressDetail', 'Rua do Exemplo, 1')}${e('City', 'Coimbra')}${e('PostalCode', '3000-001')}${e('Country', 'PT')}</CompanyAddress>`,
    e('FiscalYear', 2026), e('StartDate', INICIO), e('EndDate', FIM), e('CurrencyCode', 'EUR'), e('DateCreated', '2026-10-02'), e('TaxEntity', 'Global'), e('ProductCompanyTaxID', comControlo('50900002')),
    e('SoftwareCertificateNumber', 9999), e('ProductID', 'Faturação de exemplo/Programa fictício'), e('ProductVersion', '1.0'),
  ].join('')}</Header>\n<MasterFiles>\n`
  yield clientes.map((c) => `<Customer>${e('CustomerID', c.id)}${e('AccountID', 'Desconhecido')}${e('CustomerTaxID', (o.comErros && NIF_ERRADO[c.id]) || c.nif)}${e('CompanyName', c.nome)}<BillingAddress>${e('AddressDetail', c.id === 'CF' ? 'Desconhecido' : 'Rua do Exemplo, 2')}${e('City', c.cidade)}${e('PostalCode', c.postal)}${e('Country', c.pais)}</BillingAddress>${e('SelfBillingIndicator', 0)}</Customer>\n`).join('')
  yield [...artigos, ...(o.comErros ? artigos.filter((a) => a.codigo === ARTIGO_REPETIDO) : [])].map((a) => `<Product>${e('ProductType', a.tipo)}${e('ProductCode', a.codigo)}${e('ProductDescription', a.descricao)}${e('ProductNumberCode', a.codigo)}</Product>\n`).join('')
  yield `<TaxTable>\n${(Object.keys(TAXAS) as Regiao[]).flatMap((r) => [...(['RED', 'INT', 'NOR'] as const).map((c) => [r, c, NOMES_TAXA[c], TAXAS[r][c]] as const), [r, 'ISE', 'Isenta', 0] as const])
    .map(([r, c, n, t]) => `<TaxTableEntry>${e('TaxType', 'IVA')}${e('TaxCountryRegion', r)}${e('TaxCode', c)}${e('Description', n)}${e('TaxPercentage', t)}</TaxTableEntry>\n`).join('')}</TaxTable>\n</MasterFiles>\n<SourceDocuments>\n<SalesInvoices>\n${e('NumberOfEntries', registos)}${e('TotalDebit', decimal(debito))}${e('TotalCredit', decimal(credito))}\n`

  let bocado = ''
  for (const d of documentos(o)) {
    const instante = `${d.data}T${d.hora}`
    bocado += `<Invoice>\n${e('InvoiceNo', d.numero)}${e('ATCUD', d.atcud)}<DocumentStatus>${e('InvoiceStatus', d.estado)}${e('InvoiceStatusDate', instante)}${d.estado === 'A' ? e('Reason', 'Erro na emissão') : ''}${e('SourceID', 'operador1')}${e('SourceBilling', 'P')}</DocumentStatus>\n${e('Hash', d.hash)}${e('HashControl', 1)}${e('Period', Number(d.data.slice(5, 7)))}${e('InvoiceDate', d.data)}${e('InvoiceType', d.tipo)}<SpecialRegimes>${e('SelfBillingIndicator', 0)}${e('CashVATSchemeIndicator', 0)}${e('ThirdPartiesBillingIndicator', 0)}</SpecialRegimes>${e('SourceID', 'operador1')}${e('SystemEntryDate', instante)}${e('CustomerID', d.cliente)}\n${d.linhas.map((l, i) => `<Line>${e('LineNumber', i + 1)}${e('ProductCode', l.artigo)}${e('ProductDescription', l.descricao)}${e('Quantity', l.quantidade)}${e('UnitOfMeasure', l.unidade)}${e('UnitPrice', l.preco)}${e('TaxPointDate', d.data)}${l.referencia ? `<References>${e('Reference', l.referencia)}${e('Reason', 'Devolução')}</References>` : ''}${e('Description', l.descricao)}${e(l.lado === 'D' ? 'DebitAmount' : 'CreditAmount', decimal(l.valor))}<Tax>${e('TaxType', l.tipo)}${e('TaxCountryRegion', l.regiao)}${e('TaxCode', l.codigo)}${e('TaxPercentage', l.taxa)}</Tax>${l.motivo ? e('TaxExemptionReason', l.motivo) : ''}${l.codigoMotivo ? e('TaxExemptionCode', l.codigoMotivo) : ''}</Line>\n`).join('')}<DocumentTotals>${e('TaxPayable', decimal(d.iva))}${e('NetTotal', decimal(d.liquido))}${e('GrossTotal', decimal(d.bruto))}</DocumentTotals>\n</Invoice>\n`
    if (bocado.length > 60_000) { yield bocado; bocado = '' }
  }
  yield `${bocado}</SalesInvoices>\n</SourceDocuments>\n</AuditFile>\n`
}

/** Os textos gerados só usam caracteres que o Windows-1252 partilha com o Latin-1, onde o código da letra é o próprio byte. */
export function paraBytes(t: string): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(t.length)
  for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i)
  return b
}
export function fluxoSaft(o: Opcoes): ReadableStream<Uint8Array<ArrayBuffer>> {
  const g = gerarSaft(o)
  return new ReadableStream({ pull(c) { const { done, value } = g.next(); if (done) c.close(); else c.enqueue(paraBytes(value)) } })
}
