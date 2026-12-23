import { SaxesParser } from 'saxes'
import { EURO, type Cabecalho, type Cliente, type Controlo, type Destino, type Documento, type Imposto, type Linha, type Micro } from './tipos'

/** Erro que impede continuar a leitura, já com uma frase para mostrar a quem abriu o ficheiro. */
export class ErroLeitura extends Error {}

const MAX_TEXTO = 65_536
const MAX_LINHAS = 50_000
const NUMERO = /^[+]?\d+(?:\.\d*)?$/
/** Só estes blocos interessam. Os restantes são saltados sem guardar texto. */
const BLOCOS = new Set(['Header', 'Customer', 'Product', 'TaxTableEntry', 'Invoice'])
const FORA = new Set(['GeneralLedgerEntries', 'GeneralLedgerAccounts', 'Supplier', 'MovementOfGoods', 'WorkingDocuments', 'Payments'])

const cabecalhoVazio = (): Cabecalho => ({ versao: '', nif: '', sistema: '', empresa: '', ano: '', inicio: '', fim: '', criado: '', estabelecimento: '', certificado: '', programa: '' })
const impostoVazio = (): Imposto => ({ tipo: '', regiao: '', codigo: '', percentagem: null, montante: null })
const linhaVazia = (): Linha => ({ numero: '', artigo: '', descricao: '', quantidade: 0, unidade: '', preco: 0, precoCasas: 0, debito: null, credito: null, base: null, imposto: impostoVazio(), motivo: '', codigoMotivo: '', data: '', referencias: [] })
const documentoVazio = (): Documento => ({ numero: '', atcud: '', estado: '', origem: '', motivoEstado: '', hash: '', hashControlo: '', data: '', tipo: '', cliente: '', linhas: [], iva: 0, liquido: 0, bruto: 0, invalidos: [] })

/** Transforma o XML, recebido aos bocados, em registos completos. Nunca guarda mais do que o registo em curso. */
export class LeitorSaft {
  private xml = new SaxesParser({ position: true })
  private pilha: string[] = []
  private texto = ''
  private bloco = ''
  private fora = 0
  private mestresFechados = false
  private cab = cabecalhoVazio()
  private cli: Cliente = { id: '', nif: '', nome: '', pais: '' }
  private artigoAtual = ''
  private taxa = impostoVazio()
  private doc = documentoVazio()
  private lin = linhaVazia()
  private controloAtual: Controlo = { registos: 0, debito: 0, credito: 0 }
  private viuVendas = false
  private viuCabecalho = false
  private controloEnviado = false
  /** Partes do ficheiro que existem, mas que esta ferramenta não examina. */
  readonly ignorados = new Set<string>()
  private destino: Destino

  constructor(destino: Destino) {
    this.destino = destino
    this.xml.on('opentag', (t) => this.abrir(t.name, t.attributes as Record<string, string>))
    this.xml.on('closetag', (t) => this.fechar(t.name))
    this.xml.on('text', (t) => this.acumular(t))
    this.xml.on('cdata', (t) => this.acumular(t))
  }

  escrever(bocado: string) {
    try { this.xml.write(bocado) } catch (e) { throw this.traduzir(e) }
  }
  terminar() {
    try { this.xml.close() } catch (e) { throw this.traduzir(e) }
    if (!this.viuVendas) throw new ErroLeitura('O ficheiro não tem documentos de venda (tabela SalesInvoices). Exporte um SAF-T de faturação, e não apenas de contabilidade.')
  }

  private traduzir(e: unknown): Error {
    if (e instanceof ErroLeitura) return e
    const local = `linha ${this.xml.line}, coluna ${this.xml.column}`
    const m = e instanceof Error ? e.message : ''
    if (/unclosed tag|unexpected end|must contain a root/i.test(m)) return new ErroLeitura(`O ficheiro está incompleto: acaba antes de fechar todos os elementos (${local}).`)
    return new ErroLeitura(`O ficheiro não é um XML válido. A leitura parou na ${local}.`)
  }

  private acumular(t: string) {
    if (!this.bloco && !this.viuVendas) return
    if (this.fora) return
    this.texto += t
    if (this.texto.length > MAX_TEXTO) throw new ErroLeitura(`Há um campo com texto demasiado longo perto da linha ${this.xml.line}.`)
  }

  private abrir(nomeCompleto: string, atributos: Record<string, string>) {
    const nome = semPrefixo(nomeCompleto)
    if (this.pilha.length === 0) {
      if (nome !== 'AuditFile') throw new ErroLeitura('Este XML não é um ficheiro SAF-T: devia começar por AuditFile.')
      const espaco = Object.entries(atributos).find(([k]) => k === 'xmlns' || k.startsWith('xmlns:') && nomeCompleto.startsWith(`${k.slice(6)}:`))?.[1] ?? ''
      if (espaco && !espaco.includes(':PT_')) throw new ErroLeitura('Este ficheiro SAF-T não é da versão portuguesa.')
    }
    this.pilha.push(nome)
    this.texto = ''
    if (this.fora) { this.fora++; return }
    if (FORA.has(nome) && this.pilha.length <= 3) { this.fora = 1; this.ignorados.add(nome); return }
    if (nome === 'MasterFiles' && this.mestresFechados) throw new ErroLeitura('As tabelas de clientes e artigos aparecem depois dos documentos. A estrutura oficial exige a ordem contrária.')
    if (nome === 'SourceDocuments') this.mestresFechados = true
    if (nome === 'SalesInvoices') this.viuVendas = true
    if ((nome === 'MasterFiles' || nome === 'SourceDocuments') && !this.viuCabecalho) throw new ErroLeitura('Falta o cabeçalho (Header) no início do ficheiro.')
    if (!this.bloco && BLOCOS.has(nome)) {
      this.bloco = nome
      if (nome === 'Customer') this.cli = { id: '', nif: '', nome: '', pais: '' }
      else if (nome === 'Product') this.artigoAtual = ''
      else if (nome === 'TaxTableEntry') this.taxa = impostoVazio()
      else if (nome === 'Invoice') { this.enviarControlo(); this.doc = documentoVazio() }
    } else if (this.bloco === 'Invoice' && nome === 'Line') {
      if (this.doc.linhas.length >= MAX_LINHAS) throw new ErroLeitura(`O documento ${this.doc.numero} tem linhas a mais para ser lido.`)
      this.lin = linhaVazia()
    }
  }

  private fechar(nomeCompleto: string) {
    const nome = semPrefixo(nomeCompleto)
    this.pilha.pop()
    if (this.fora) { this.fora--; return }
    const t = this.texto.trim()
    this.texto = ''
    const pai = this.pilha[this.pilha.length - 1]
    if (this.bloco === 'Invoice') this.campoDocumento(nome, pai, t)
    else if (this.bloco === 'Customer') {
      if (nome === 'CustomerID') this.cli.id = t
      else if (nome === 'CustomerTaxID') this.cli.nif = t
      else if (nome === 'CompanyName') this.cli.nome = t
      else if (nome === 'Country' && pai === 'BillingAddress') this.cli.pais = t
    } else if (this.bloco === 'Product') {
      if (nome === 'ProductCode') this.artigoAtual = t
    } else if (this.bloco === 'TaxTableEntry') this.campoImposto(this.taxa, nome, t)
    else if (this.bloco === 'Header') this.campoCabecalho(nome, pai, t)
    else if (pai === 'SalesInvoices') {
      if (nome === 'NumberOfEntries') this.controloAtual.registos = Number(t)
      else if (nome === 'TotalDebit') this.controloAtual.debito = micro(t) ?? NaN
      else if (nome === 'TotalCredit') this.controloAtual.credito = micro(t) ?? NaN
    } else if (nome === 'SalesInvoices') this.enviarControlo()

    if (nome !== this.bloco) return
    this.bloco = ''
    if (nome === 'Header') { this.viuCabecalho = true; this.destino.cabecalho(this.cab) }
    else if (nome === 'Customer') this.destino.cliente(this.cli)
    else if (nome === 'Product') this.destino.artigo(this.artigoAtual)
    else if (nome === 'TaxTableEntry') this.destino.imposto(this.taxa)
    else this.destino.documento(this.doc)
  }

  private enviarControlo() {
    if (this.controloEnviado) return
    this.controloEnviado = true
    this.destino.controlo(this.controloAtual)
  }

  private campoCabecalho(nome: string, pai: string | undefined, t: string) {
    if (pai !== 'Header') return
    const c = this.cab
    switch (nome) {
      case 'AuditFileVersion': c.versao = t; break
      case 'TaxRegistrationNumber': c.nif = t; break
      case 'TaxAccountingBasis': c.sistema = t; break
      case 'CompanyName': c.empresa = t; break
      case 'FiscalYear': c.ano = t; break
      case 'StartDate': c.inicio = t; break
      case 'EndDate': c.fim = t; break
      case 'DateCreated': c.criado = t; break
      case 'TaxEntity': c.estabelecimento = t; break
      case 'SoftwareCertificateNumber': c.certificado = t; break
      case 'ProductID': c.programa = t; break
    }
  }

  private campoImposto(i: Imposto, nome: string, t: string, linha?: string) {
    switch (nome) {
      case 'TaxType': i.tipo = t; break
      case 'TaxCountryRegion': i.regiao = t; break
      case 'TaxCode': i.codigo = t; break
      case 'TaxPercentage': i.percentagem = this.valor('TaxPercentage', t, linha) / EURO; break
      case 'TaxAmount': i.montante = this.valor('TaxAmount', t, linha); break
    }
  }

  private campoDocumento(nome: string, pai: string | undefined, t: string) {
    const d = this.doc, l = this.lin
    if (pai === 'Line') {
      switch (nome) {
        case 'LineNumber': l.numero = t; break
        case 'ProductCode': l.artigo = t; break
        case 'ProductDescription': l.descricao = t; break
        case 'Quantity': l.quantidade = this.valor(nome, t, l.numero) / EURO; break
        case 'UnitOfMeasure': l.unidade = t; break
        case 'UnitPrice': l.preco = this.valor(nome, t, l.numero); l.precoCasas = t.split('.')[1]?.length ?? 0; break
        case 'TaxBase': l.base = this.valor(nome, t, l.numero); break
        case 'TaxPointDate': l.data = t; break
        case 'DebitAmount': l.debito = this.valor(nome, t, l.numero); break
        case 'CreditAmount': l.credito = this.valor(nome, t, l.numero); break
        case 'TaxExemptionReason': l.motivo = t; break
        case 'TaxExemptionCode': l.codigoMotivo = t; break
      }
    } else if (pai === 'Tax') this.campoImposto(l.imposto, nome, t, l.numero)
    else if (pai === 'References') { if (nome === 'Reference' && t) l.referencias.push(t) }
    else if (pai === 'DocumentStatus') {
      if (nome === 'InvoiceStatus') d.estado = t
      else if (nome === 'SourceBilling') d.origem = t
      else if (nome === 'Reason') d.motivoEstado = t
    } else if (pai === 'DocumentTotals') {
      if (nome === 'TaxPayable') d.iva = this.valor(nome, t)
      else if (nome === 'NetTotal') d.liquido = this.valor(nome, t)
      else if (nome === 'GrossTotal') d.bruto = this.valor(nome, t)
    } else if (pai === 'Invoice') {
      switch (nome) {
        case 'InvoiceNo': d.numero = t; break
        case 'ATCUD': d.atcud = t; break
        case 'Hash': d.hash = t; break
        case 'HashControl': d.hashControlo = t; break
        case 'InvoiceDate': d.data = t; break
        case 'InvoiceType': d.tipo = t; break
        case 'CustomerID': d.cliente = t; break
        case 'Line': d.linhas.push(l); break
      }
    }
  }

  private valor(campo: string, t: string, linha?: string): Micro {
    const v = micro(t)
    if (v !== null) return v
    if (this.bloco === 'Invoice') this.doc.invalidos.push({ campo, valor: t.slice(0, 40), linha })
    const n = Number(t)
    return Number.isFinite(n) ? Math.round(n * EURO) : 0
  }
}

const semPrefixo = (n: string) => { const i = n.indexOf(':'); return i < 0 ? n : n.slice(i + 1) }
export function micro(t: string): Micro | null {
  return NUMERO.test(t) ? Math.round(Number(t) * EURO) : null
}

/** Procura a codificação na marca inicial ou na declaração do XML. A documentação oficial manda usar Windows-1252. */
export function codificacao(inicio: Uint8Array): { nome: string; saltar: number } {
  if (inicio[0] === 0xef && inicio[1] === 0xbb && inicio[2] === 0xbf) return { nome: 'utf-8', saltar: 3 }
  if (inicio[0] === 0xff && inicio[1] === 0xfe) return { nome: 'utf-16le', saltar: 2 }
  if (inicio[0] === 0xfe && inicio[1] === 0xff) return { nome: 'utf-16be', saltar: 2 }
  const texto = String.fromCharCode(...inicio.subarray(0, 200))
  const declarada = /^\s*<\?xml[^>]*encoding\s*=\s*["']([\w.:-]+)["']/i.exec(texto)?.[1]
  if (!declarada) return { nome: 'utf-8', saltar: 0 }
  try { return { nome: new TextDecoder(declarada).encoding, saltar: 0 } } catch { throw new ErroLeitura(`A codificação ${declarada} não é conhecida. Use Windows-1252 ou UTF-8.`) }
}

/** Lê bytes em fluxo e entrega-os ao leitor já descodificados. */
export async function lerFluxo(fluxo: ReadableStream<Uint8Array>, leitor: LeitorSaft, progresso?: (bytes: number) => void) {
  const r = fluxo.getReader()
  let descodificador: TextDecoder | undefined
  let pendente = new Uint8Array(0)
  let lidos = 0
  const iniciar = (b: Uint8Array) => {
    const c = codificacao(b)
    // Um ficheiro que se diz UTF-8 e não é deve falhar, em vez de trocar letras em silêncio.
    descodificador = new TextDecoder(c.nome, { fatal: c.nome === 'utf-8' })
    return b.subarray(c.saltar)
  }
  const texto = (b?: Uint8Array) => {
    try { return b ? descodificador!.decode(b, { stream: true }) : descodificador!.decode() } catch {
      throw new ErroLeitura('O ficheiro devia estar em UTF-8, mas tem caracteres de outra codificação. Volte a exportá-lo.')
    }
  }
  try {
    for (;;) {
      const { done, value } = await r.read()
      if (done) break
      lidos += value.length
      let b: Uint8Array = value
      if (!descodificador) {
        if (pendente.length) { const j = new Uint8Array(pendente.length + b.length); j.set(pendente); j.set(b, pendente.length); b = j }
        if (b.length < 200) { pendente = new Uint8Array(b); continue }
        b = iniciar(b)
      }
      leitor.escrever(texto(b))
      progresso?.(lidos)
    }
    if (!descodificador) {
      if (!pendente.length) throw new ErroLeitura('O ficheiro está vazio.')
      leitor.escrever(texto(iniciar(pendente)))
    }
    leitor.escrever(texto())
    leitor.terminar()
  } finally {
    r.cancel().catch(() => {})
  }
}
