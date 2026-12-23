import { nifValido } from '../../comum/nif'
import { CENTIMO, EURO, type Cabecalho, type Cliente, type Controlo, type Destino, type Documento, type Imposto, type Linha, type Micro } from './tipos'
import { IDS_REGRA, REGRAS, type IdRegra } from './regras'
import { INICIO_ATCUD, MOTIVOS_ISENCAO, NOME_REGIAO, NOME_TAXA, VERSAO, ehCodigoTaxa, ehRegiao, taxaEm, taxasAte } from './tabelas'

export interface Ocorrencia {
  id: number
  regra: IdRegra
  /** Documento, série, cliente ou campo do cabeçalho. */
  alvo: string
  linha?: string
  detalhe: string
  esperado?: string
  encontrado?: string
  data?: string
  /** Chave em `documentos`, quando o detalhe foi guardado. */
  documento?: string
}
export interface DocumentoGuardado extends Documento { nomeCliente: string }
export interface ResumoSerie { serie: string; tipos: string[]; primeiro: number; ultimo: number; documentos: number; anulados: number; emFalta: number; liquido: Micro }
export interface LinhaIva { mes: string; regiao: string; codigo: string; taxa: number; base: Micro; imposto: Micro; documentos: number }
export interface Resultado {
  cabecalho: Cabecalho
  documentos: number; anulados: number; linhas: number; clientes: number; artigos: number
  liquido: Micro; iva: Micro
  porRegra: Partial<Record<IdRegra, number>>
  ocorrencias: Ocorrencia[]
  guardados: Record<string, DocumentoGuardado>
  series: ResumoSerie[]
  mapa: LinhaIva[]
  ignorados: string[]
}

/** Tetos do que fica em memória para mostrar. As contagens continuam para lá deles. */
export const MAX_POR_REGRA = 2000
const MAX_GUARDADOS = 4000

const FORMATO_NUMERO = /^([^ ]+) ([^/ ]+)\/(\d+)$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const HASH = /^[A-Za-z0-9+/]{171}=$/
const HASH_CONTROLO = /^(?:\d+|\d+\.\d+|\d+-[A-Z]{2}(?:M [^/^ ]+\/\d+|D [^ ]+ [^/^ ]+\/\d+))$/
const TIPOS_CREDITO = new Set(['FT', 'FS', 'FR', 'ND', 'VD', 'TV'])

interface Serie {
  tipos: Set<string>; tipo: string; numeros: number[]; datas: number[]; vistos: Set<number>
  anulados: number; liquido: Micro; validacoes: Set<string>; anterior?: Documento
}

export const euro = (m: Micro) => {
  const c = Math.round(Math.abs(m) / CENTIMO)
  const inteiro = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')
  return `${m < 0 && c ? '-' : ''}${inteiro},${String(c % 100).padStart(2, '0')}\u00a0€`
}
const pct = (n: number) => `${String(n).replace('.', ',')}%`
const dataPt = (d: string) => (DATA.test(d) ? d.split('-').reverse().join('/') : d)
const cont = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Recebe os registos à medida que são lidos e aplica as regras. */
export class Auditor implements Destino {
  private cab!: Cabecalho
  private ctl: Controlo = { registos: 0, debito: 0, credito: 0 }
  private clientes = new Map<string, string>()
  private artigos = new Set<string>()
  private impostos = new Set<string>()
  private impostosEmFalta = new Set<string>()
  private nifMau = new Map<string, Ocorrencia & { usos: number }>()
  private series = new Map<string, Serie>()
  private codigosTipo = new Map<string, string>()
  private validacoes = new Map<string, string>()
  private ocorrencias: Ocorrencia[] = []
  private porRegra: Partial<Record<IdRegra, number>> = {}
  private guardados = new Map<string, DocumentoGuardado>()
  private mapa = new Map<string, LinhaIva>()
  private n = 0; private nAnulados = 0; private nLinhas = 0
  private debito = 0; private credito = 0; private debitoFora = 0; private creditoFora = 0
  private iva = 0
  private proximo = 1

  get documentosLidos() { return this.n }

  private achar(regra: IdRegra, alvo: string, detalhe: string, extra: Partial<Ocorrencia> = {}): Ocorrencia {
    const o: Ocorrencia = { id: this.proximo++, regra, alvo, detalhe, ...extra }
    const n = (this.porRegra[regra] = (this.porRegra[regra] ?? 0) + 1)
    if (n <= MAX_POR_REGRA) this.ocorrencias.push(o)
    return o
  }

  cabecalho(c: Cabecalho) {
    this.cab = c
    if (c.versao !== VERSAO) this.achar('versao', 'Cabeçalho', 'Versão declarada no início do ficheiro', { esperado: VERSAO, encontrado: c.versao || 'em falta' })
    if (!nifValido(c.nif)) this.achar('nif-invalido', 'Cabeçalho', `NIF da empresa ${c.empresa}`, { esperado: 'NIF português válido', encontrado: c.nif || 'em falta' })
  }

  cliente(c: Cliente) {
    if (this.clientes.has(c.id)) this.achar('tabela-repetida', `Cliente ${c.id}`, `O código volta a aparecer com o nome ${c.nome}`, { esperado: 'um só registo', encontrado: 'código repetido' })
    this.clientes.set(c.id, c.nome)
    if (c.pais === 'PT' && !nifValido(c.nif)) {
      this.nifMau.set(c.id, Object.assign(this.achar('nif-invalido', `Cliente ${c.id}`, c.nome, { esperado: 'NIF português válido', encontrado: c.nif || 'em falta' }), { usos: 0 }))
    }
  }
  artigo(codigo: string) {
    if (this.artigos.has(codigo)) this.achar('tabela-repetida', `Artigo ${codigo}`, 'O código aparece mais do que uma vez na tabela de artigos', { esperado: 'um só registo', encontrado: 'código repetido' })
    this.artigos.add(codigo)
  }
  imposto(i: Imposto) { this.impostos.add(chaveImposto(i)) }
  controlo(c: Controlo) { this.ctl = c }

  documento(d: Documento) {
    this.n++
    this.nLinhas += d.linhas.length
    const foraDosTotais = d.estado === 'A' || d.estado === 'F'
    if (d.estado === 'A') this.nAnulados++

    const m = FORMATO_NUMERO.exec(d.numero)
    const serie = m ? this.serieDe(`${m[1]} ${m[2]}`, d.tipo) : undefined
    const numero = m ? Number(m[3]) : NaN
    const repetido = serie?.vistos.has(numero) ?? false
    const chave = repetido ? `${d.numero} (repetido ${this.n})` : d.numero
    const antes = this.proximo
    const achar = (regra: IdRegra, detalhe: string, extra: Partial<Ocorrencia> = {}) => this.achar(regra, d.numero || `Documento ${this.n}`, detalhe, { data: d.data, documento: chave, ...extra })

    for (const v of d.invalidos) achar('valor-invalido', `Campo ${v.campo}`, { linha: v.linha, esperado: 'número igual ou superior a zero', encontrado: v.valor || 'vazio' })

    // Numeração, datas e certificação
    const dataBoa = DATA.test(d.data)
    if (!dataBoa || d.data < this.cab.inicio || d.data > this.cab.fim) {
      achar('data-periodo', 'Data do documento', { esperado: `entre ${dataPt(this.cab.inicio)} e ${dataPt(this.cab.fim)}`, encontrado: dataPt(d.data) || 'em falta' })
    }
    if (!m || !serie) achar('numero-formato', 'Número do documento', { esperado: 'como em FT A2026/15', encontrado: d.numero || 'em falta' })
    else {
      if (repetido) achar('numero-repetido', 'O número já foi usado noutro documento', { esperado: 'número único', encontrado: d.numero })
      else {
        serie.vistos.add(numero)
        if (dataBoa && d.origem !== 'M' && d.origem !== 'I') {
          serie.numeros.push(numero)
          serie.datas.push(Number(d.data.replaceAll('-', '')))
          // A regra da ordem só se decide no fim; guardam-se já os dois candidatos para se poder abrir o detalhe.
          const a = serie.anterior
          if (a && (a.data > d.data)) { this.guardar(a.numero, a); this.guardar(chave, d) }
          serie.anterior = d
        }
      }
      const dono = this.codigosTipo.get(m[1]!)
      if (dono === undefined) this.codigosTipo.set(m[1]!, d.tipo)
      else if (dono !== d.tipo) achar('serie-tipo', `O código ${m[1]} já é usado noutro tipo de documento`, { esperado: dono, encontrado: d.tipo })
      if (d.estado === 'A') serie.anulados++
    }
    this.atcud(d, m ? `${m[1]} ${m[2]}` : '', m?.[3] ?? '', serie, achar)
    if (d.hash === '0' ? this.cab.certificado !== '0' : !HASH.test(d.hash)) {
      achar('hash-formato', 'Assinatura do documento', { esperado: '172 caracteres', encontrado: d.hash === '0' ? 'zero, num programa certificado' : d.hash ? cont(d.hash.length, 'caractere', 'caracteres') : 'em falta' })
    }
    if (!HASH_CONTROLO.test(d.hashControlo)) achar('hash-controlo', 'Versão da chave', { esperado: 'número da versão', encontrado: d.hashControlo || 'em falta' })

    // Cliente
    if (!this.clientes.has(d.cliente)) achar('cliente-inexistente', 'Cliente do documento', { esperado: 'cliente da tabela', encontrado: d.cliente || 'em falta' })
    const mau = this.nifMau.get(d.cliente)
    if (mau) {
      mau.usos++
      if (!mau.documento) { mau.documento = chave; this.guardar(chave, d) }
    }

    // Linhas
    let debito = 0, credito = 0, imposto = 0, impostoLinhas = 0
    for (const l of d.linhas) {
      debito += l.debito ?? 0
      credito += l.credito ?? 0
      const sinal = l.debito !== null ? -1 : 1
      const base = l.base !== null ? l.base * l.quantidade : (l.debito ?? l.credito ?? 0)
      const i = l.imposto
      if (i.percentagem !== null) imposto += sinal * (base * i.percentagem) / 100
      else if (i.montante !== null) imposto += sinal * i.montante * l.quantidade
      if (i.percentagem || i.montante) impostoLinhas++
      this.linha(d, l, achar)
      if (!foraDosTotais && i.tipo === 'IVA') this.somarIva(d, i, sinal * base)
    }
    const aZeros = d.estado === 'A' && debito === 0 && credito === 0 && d.linhas.every((l) => l.base === null)
    if (aZeros) achar('anulado-zerado', 'Documento anulado sem valores', { esperado: 'valores do documento original', encontrado: euro(0) })

    // Totais do documento
    const saldo = credito - debito
    if (Math.abs(Math.abs(saldo) - d.liquido) > CENTIMO) achar('doc-liquido', 'Total sem imposto', { esperado: euro(Math.abs(saldo)), encontrado: euro(d.liquido) })
    // Cada linha pode ter sido arredondada por si: meio cêntimo de folga por linha, mais um cêntimo.
    if (Math.abs(Math.abs(imposto) - d.iva) > CENTIMO + (CENTIMO / 2) * impostoLinhas) achar('doc-iva', 'Imposto do documento', { esperado: euro(Math.abs(imposto)), encontrado: euro(d.iva) })
    if (Math.abs(d.liquido + d.iva - d.bruto) > CENTIMO) achar('doc-bruto', 'Total com imposto', { esperado: euro(d.liquido + d.iva), encontrado: euro(d.bruto) })
    if ((d.tipo === 'NC' && saldo > 0) || (TIPOS_CREDITO.has(d.tipo) && saldo < 0)) {
      achar('sinal', d.tipo === 'NC' ? 'Nota de crédito com o valor a crédito' : 'Documento de venda com o valor a débito', { esperado: d.tipo === 'NC' ? 'débito' : 'crédito', encontrado: d.tipo === 'NC' ? 'crédito' : 'débito' })
    }
    if (d.tipo === 'NC' && !d.linhas.some((l) => l.referencias.length)) achar('nc-referencia', 'Nota de crédito', { esperado: 'número da fatura corrigida', encontrado: 'em falta' })

    // Totais do ficheiro
    if (foraDosTotais) { this.debitoFora += debito; this.creditoFora += credito } else {
      this.debito += debito; this.credito += credito
      this.iva += saldo < 0 ? -d.iva : d.iva
      if (serie) serie.liquido += saldo
    }
    if (this.proximo > antes) this.guardar(chave, d)
  }

  private atcud(d: Documento, nomeSerie: string, sequencia: string, serie: Serie | undefined, achar: (r: IdRegra, detalhe: string, extra?: Partial<Ocorrencia>) => void) {
    if (d.data < INICIO_ATCUD && (d.atcud === '0' || !d.atcud)) return
    const m = /^([^\s-]{8,})-(\d+)$/.exec(d.atcud)
    if (!m) { achar('atcud-formato', 'Código único do documento', { esperado: `código da série, hífen e ${sequencia || 'número'}`, encontrado: d.atcud || 'em falta' }); return }
    if (sequencia && Number(m[2]) !== Number(sequencia)) achar('atcud-numero', 'Número no fim do ATCUD', { esperado: sequencia, encontrado: m[2] })
    if (!serie) return
    const codigo = m[1]!
    const dono = this.validacoes.get(codigo)
    if (dono === undefined) this.validacoes.set(codigo, nomeSerie)
    if (serie.validacoes.has(codigo)) return
    // Assinala-se uma vez por série e código, e não em cada documento.
    if (dono !== undefined && dono !== nomeSerie) achar('atcud-serie', `Código de validação da série ${nomeSerie}`, { esperado: 'código próprio da série', encontrado: `${codigo}, da série ${dono}` })
    else if (serie.validacoes.size) achar('atcud-serie', `Código de validação da série ${nomeSerie}`, { esperado: [...serie.validacoes][0], encontrado: codigo })
    serie.validacoes.add(codigo)
  }

  private linha(d: Documento, l: Linha, achar: (r: IdRegra, detalhe: string, extra?: Partial<Ocorrencia>) => void) {
    const onde = { linha: l.numero }
    const i = l.imposto
    if (!this.artigos.has(l.artigo)) achar('artigo-inexistente', l.descricao, { ...onde, esperado: 'artigo da tabela', encontrado: l.artigo || 'em falta' })
    if (l.base === null && !d.invalidos.some((v) => v.linha === l.numero)) {
      const esperado = l.quantidade * l.preco
      const valor = l.debito ?? l.credito ?? 0
      // O preço unitário vem arredondado: a folga cresce com a quantidade.
      const folga = CENTIMO + (l.quantidade * EURO) / 10 ** Math.min(l.precoCasas, 6) / 2
      if (Math.abs(esperado - valor) > folga) achar('linha-valor', l.descricao, { ...onde, esperado: euro(esperado), encontrado: euro(valor) })
    }
    const semImposto = i.percentagem === 0 || (i.percentagem === null && i.montante === 0)
    if (semImposto && !(l.motivo && l.codigoMotivo)) {
      const falta = [!l.motivo && 'o motivo', !l.codigoMotivo && 'o código'].filter(Boolean).join(' e ')
      achar('isencao-falta', l.descricao, { ...onde, esperado: 'motivo e código', encontrado: `falta ${falta}` })
    } else if (!semImposto && (l.motivo || l.codigoMotivo)) achar('isencao-indevida', l.descricao, { ...onde, esperado: 'sem motivo de isenção', encontrado: `${l.codigoMotivo || l.motivo}, com ${i.percentagem === null ? 'imposto' : pct(i.percentagem)}` })
    if (semImposto && l.codigoMotivo && !MOTIVOS_ISENCAO.has(l.codigoMotivo)) achar('isencao-codigo', l.descricao, { ...onde, esperado: 'código da tabela da AT', encontrado: l.codigoMotivo })

    if (i.tipo === 'IVA' && i.percentagem !== null && ehRegiao(i.regiao) && (ehCodigoTaxa(i.codigo) || i.codigo === 'ISE')) {
      let certas: number[] = [0]
      if (ehCodigoTaxa(i.codigo)) {
        const c = i.codigo, r = i.regiao
        const datas = [l.data, d.data].filter((x) => DATA.test(x))
        // Uma nota de crédito ou de débito segue a taxa da fatura que corrige, que pode ser anterior.
        certas = d.tipo === 'NC' || d.tipo === 'ND' ? taxasAte(r, c, d.data) : datas.map((x) => taxaEm(r, c, x)).filter((x) => x !== undefined)
      }
      if (certas.length && !certas.includes(i.percentagem)) {
        achar('iva-taxa', `Taxa ${(NOME_TAXA[i.codigo] ?? i.codigo).toLowerCase()}, ${NOME_REGIAO[i.regiao]}`, { ...onde, esperado: pct(certas[certas.length - 1]!), encontrado: pct(i.percentagem) })
        return
      }
    }
    const k = chaveImposto(i)
    if (!this.impostos.has(k) && !this.impostosEmFalta.has(k)) {
      this.impostosEmFalta.add(k)
      achar('imposto-tabela', `${i.tipo} ${i.regiao} ${i.codigo}`, { ...onde, esperado: 'taxa na tabela de impostos', encontrado: i.percentagem === null ? 'em falta' : `${pct(i.percentagem)}, em falta na tabela` })
    }
  }

  private somarIva(d: Documento, i: Imposto, base: Micro) {
    const mes = d.data.slice(0, 7)
    const k = `${mes}|${i.regiao}|${i.codigo}|${i.percentagem}`
    let r = this.mapa.get(k)
    if (!r) this.mapa.set(k, (r = { mes, regiao: i.regiao, codigo: i.codigo, taxa: i.percentagem ?? 0, base: 0, imposto: 0, documentos: 0 }))
    r.base += base
    r.imposto += (base * (i.percentagem ?? 0)) / 100
    r.documentos++
  }

  private serieDe(nome: string, tipo: string): Serie {
    let s = this.series.get(nome)
    if (!s) this.series.set(nome, (s = { tipo, tipos: new Set(), numeros: [], datas: [], vistos: new Set(), anulados: 0, liquido: 0, validacoes: new Set() }))
    s.tipos.add(tipo)
    return s
  }

  private guardar(chave: string, d: Documento) {
    if (this.guardados.has(chave) || this.guardados.size >= MAX_GUARDADOS) return
    this.guardados.set(chave, { ...d, nomeCliente: this.clientes.get(d.cliente) ?? 'Cliente que não está na tabela' })
  }

  /** Regras que só se decidem com o ficheiro todo lido. */
  terminar(ignorados: Iterable<string> = []): Resultado {
    const resumo: ResumoSerie[] = []
    for (const [nome, s] of this.series) {
      const ordenados = [...s.vistos].sort((a, b) => a - b)
      let emFalta = 0
      for (let i = 1; i < ordenados.length; i++) {
        const de = ordenados[i - 1]! + 1, ate = ordenados[i]! - 1
        if (de > ate) continue
        emFalta += ate - de + 1
        this.achar('numero-salto', `Série ${nome}`, de === ate ? `Falta o documento ${nome}/${de}` : `Faltam os documentos ${nome}/${de} a ${nome}/${ate}`, { esperado: `${de} a seguir a ${de - 1}`, encontrado: String(ate + 1) })
      }
      for (const { numero, data, limite } of foraDeOrdem(s.numeros, s.datas)) {
        const doc = `${nome}/${numero}`
        this.achar('data-ordem', doc, 'Data do documento face aos vizinhos da série', { esperado: limite, encontrado: dataPt(comHifens(data)), data: comHifens(data), documento: this.guardados.has(doc) ? doc : undefined })
      }
      resumo.push({ serie: nome, tipos: [...s.tipos], primeiro: ordenados[0]!, ultimo: ordenados[ordenados.length - 1]!, documentos: ordenados.length, anulados: s.anulados, emFalta, liquido: s.liquido })
    }
    for (const o of this.nifMau.values()) o.detalhe += o.usos ? `, usado em ${cont(o.usos, 'documento', 'documentos')}` : ', sem documentos no período'

    if (this.ctl.registos !== this.n) this.achar('cab-registos', 'Cabeçalho das vendas', 'Número de documentos declarado (NumberOfEntries)', { esperado: String(this.n), encontrado: String(this.ctl.registos) })
    for (const [campo, declarado, certo, fora] of [['TotalDebit', this.ctl.debito, this.debito, this.debitoFora], ['TotalCredit', this.ctl.credito, this.credito, this.creditoFora]] as const) {
      if (Math.abs(declarado - certo) <= CENTIMO) continue
      const lado = campo === 'TotalDebit' ? 'débitos' : 'créditos'
      const comAnulados = fora > 0 && Math.abs(declarado - certo - fora) <= CENTIMO
      this.achar(comAnulados ? 'anulados-totais' : 'cab-total', 'Cabeçalho das vendas', `Total dos ${lado} (${campo})`, { esperado: euro(certo), encontrado: Number.isNaN(declarado) ? 'ilegível' : euro(declarado) })
    }

    const peso = new Map(IDS_REGRA.map((r, i) => [r, (REGRAS[r].gravidade === 'erro' ? 0 : 1000) + i]))
    // Só os campos de Ocorrencia: a contagem de usos dos NIF é interna.
    const ocorrencias = this.ocorrencias.map(({ id, regra, alvo, linha, detalhe, esperado, encontrado, data, documento }) => ({ id, regra, alvo, linha, detalhe, esperado, encontrado, data, documento: documento && this.guardados.has(documento) ? documento : undefined }))
      .sort((a, b) => peso.get(a.regra)! - peso.get(b.regra)! || a.id - b.id)
    return {
      cabecalho: this.cab, documentos: this.n, anulados: this.nAnulados, linhas: this.nLinhas, clientes: this.clientes.size, artigos: this.artigos.size,
      liquido: this.credito - this.debito, iva: this.iva, porRegra: this.porRegra, ocorrencias, guardados: Object.fromEntries(this.guardados),
      series: resumo.sort((a, b) => a.serie.localeCompare(b.serie)),
      mapa: [...this.mapa.values()].sort((a, b) => a.mes.localeCompare(b.mes) || a.regiao.localeCompare(b.regiao) || b.taxa - a.taxa || a.codigo.localeCompare(b.codigo)),
      ignorados: [...ignorados],
    }
  }
}

const chaveImposto = (i: Imposto) => `${i.tipo}|${i.regiao}|${i.codigo}|${i.percentagem ?? 'fixo'}`
const comHifens = (n: number) => { const t = String(n); return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` }

/**
 * Devolve o menor conjunto de documentos que, retirado, deixa as datas por ordem (o complemento da maior subsequência não decrescente).
 * Comparar só com o anterior culparia todos os documentos a seguir a uma única data errada para a frente.
 */
export function foraDeOrdem(numeros: number[], datas: number[]): { numero: number; data: number; limite: string }[] {
  const ordem = numeros.map((_, i) => i).sort((a, b) => numeros[a]! - numeros[b]!)
  const cauda: number[] = [], anterior = new Int32Array(ordem.length).fill(-1)
  for (let i = 0; i < ordem.length; i++) {
    const d = datas[ordem[i]!]!
    let a = 0, b = cauda.length
    while (a < b) { const m = (a + b) >> 1; if (datas[ordem[cauda[m]!]!]! <= d) a = m + 1; else b = m }
    if (a > 0) anterior[i] = cauda[a - 1]!
    cauda[a] = i
  }
  if (cauda.length === ordem.length) return []
  const boa = new Uint8Array(ordem.length)
  for (let i = cauda[cauda.length - 1] ?? -1; i >= 0; i = anterior[i]!) boa[i] = 1
  const vizinha = (i: number, passo: number) => { for (let k = i + passo; k >= 0 && k < ordem.length; k += passo) if (boa[k]) return dataPt(comHifens(datas[ordem[k]!]!)); return '' }
  return ordem.flatMap((o, i) => {
    if (boa[i]) return []
    const de = vizinha(i, -1), ate = vizinha(i, 1)
    return [{ numero: numeros[o]!, data: datas[o]!, limite: de && ate ? (de === ate ? de : `entre ${de} e ${ate}`) : de ? `${de} ou depois` : `${ate} ou antes` }]
  })
}

/** Uma célula que comece por =, +, - ou @ seria executada como fórmula ao abrir o CSV numa folha de cálculo. */
const celula = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) && !/^-?[\d\s\u00a0.,]+(?: ?€)?$/.test(v) ? `'${v}` : v; return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }
export const csv = (linhas: string[][]) => '\ufeff' + linhas.map((l) => l.map((v) => celula(v.replaceAll('\u00a0', ' '))).join(';')).join('\r\n') + '\r\n'

export function relatorioCsv(r: Resultado, ocorrencias = r.ocorrencias): string {
  return csv([
    ['Gravidade', 'Regra', 'Documento ou registo', 'Linha', 'Data', 'Detalhe', 'Esperado', 'Encontrado', 'O que significa', 'Como corrigir', 'Fonte'],
    ...ocorrencias.map((o) => {
      const g = REGRAS[o.regra]
      return [g.gravidade === 'erro' ? 'Erro' : 'Aviso', g.titulo, o.alvo, o.linha ?? '', o.data ? dataPt(o.data) : '', o.detalhe, o.esperado ?? '', o.encontrado ?? '', g.explicacao, g.corrigir, g.fonte]
    }),
  ])
}
