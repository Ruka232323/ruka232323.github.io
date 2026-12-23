import { ErroImportacao, type Centimos, type Extrato, type Fatura, type Movimento } from './tipos'

export const MAX_BYTES = 10 * 1024 ** 2
export const MAX_MOVIMENTOS = 5000
export const MAX_FATURAS = 10_000

// Metade alta da página 850, ainda usada por programas antigos. O navegador não a sabe ler.
const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0'

/** Transforma os bytes em texto. A codificação declarada é só uma pista: há bancos que a declaram mal. */
export function descodificar(bytes: Uint8Array): { texto: string; codificacao: string } {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { texto: new TextDecoder('utf-16le').decode(bytes), codificacao: 'UTF-16' }
  const cabeca = String.fromCharCode(...bytes.subarray(0, 600))
  if (/^\s*CHARSET\s*:\s*(850|CP850|IBM850|437)\s*$/im.test(cabeca)) {
    let t = ''
    for (const b of bytes) t += b < 128 ? String.fromCharCode(b) : CP850[b - 128]
    return { texto: t, codificacao: 'CP850' }
  }
  // Texto com acentos que seja UTF-8 válido é, na prática, sempre UTF-8. O contrário também: se falha, não é.
  try { return { texto: new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\ufeff/, ''), codificacao: 'UTF-8' } } catch { return { texto: new TextDecoder('windows-1252').decode(bytes), codificacao: 'Windows-1252' } }
}

/** Lê 1.234,56, 1,234.56, 1234.5, (12,00) e -12,00 sem passar por números decimais. */
export function centimos(texto: string): Centimos | null {
  let t = texto.replace(/[\s\u00a0€]|EUR/gi, '')
  if (!t) return null
  let sinal = 1
  if (/^\(.*\)$/.test(t)) { sinal = -1; t = t.slice(1, -1) }
  if (/^[+-]/.test(t)) { if (t[0] === '-') sinal = -sinal; t = t.slice(1) } else if (t.endsWith('-')) { sinal = -sinal; t = t.slice(0, -1) }
  if (!/^\d[\d.,']*$|^[.,]\d+$/.test(t)) return null
  t = t.replaceAll("'", '')
  const u = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'))
  let inteiro = t, resto = ''
  if (u >= 0) {
    const sep = t[u]!, depois = t.slice(u + 1), outro = sep === ',' ? '.' : ','
    // Um separador repetido, ou seguido de três algarismos sem outro separador, é de milhares.
    const milhares = t.split(sep).length > 2 || (depois.length === 3 && !t.includes(outro) && u <= 3 && u > 0 && t[0] !== '0')
    if (milhares) { if (depois.length !== 3) return null } else { inteiro = t.slice(0, u); resto = depois }
  }
  inteiro = inteiro.replace(/[.,]/g, '')
  if (!/^\d*$/.test(inteiro) || !/^\d*$/.test(resto) || inteiro.length > 12) return null
  let c = Number(inteiro || 0) * 100 + Number(resto.slice(0, 2).padEnd(2, '0'))
  if (resto.length > 2 && Number(resto[2]) >= 5) c++
  return sinal * c || 0
}

const existe = (a: number, m: number, d: number) => { const t = new Date(Date.UTC(a, m - 1, d)); return a > 1970 && a < 2200 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d }
export function dataIso(texto: string): string | null {
  const t = texto.trim()
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t) ?? /^(\d{4})(\d{2})(\d{2})/.exec(t)
  const p = m ? [m[1], m[2], m[3]] : /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(t)?.slice(1, 4).reverse()
  if (!p) return null
  const a = Number(p[0]!.length === 2 ? `20${p[0]}` : p[0]), mes = Number(p[1]), d = Number(p[2])
  return existe(a, mes, d) ? `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null
}

/** CSV com aspas, quebras de linha dentro de campos e separador descoberto pela primeira linha com vários campos. */
export function lerCsv(texto: string): string[][] {
  const amostra = texto.split(/\r?\n/).slice(0, 15)
  const sep = [';', '\t', ',', '|'].map((s) => ({ s, n: Math.max(...amostra.map((l) => l.split(s).length)) })).sort((a, b) => b.n - a.n)[0]!.s
  const linhas: string[][] = []
  let campo = '', linha: string[] = [], aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!
    if (aspas) {
      if (c !== '"') campo += c
      else if (texto[i + 1] === '"') { campo += '"'; i++ } else aspas = false
    } else if (c === '"' && !campo.trim()) { aspas = true; campo = '' }
    else if (c === sep) { linha.push(campo.trim()); campo = '' }
    else if (c === '\n') { linha.push(campo.trim()); linhas.push(linha); linha = []; campo = '' }
    else if (c !== '\r') campo += c
  }
  if (campo || linha.length) { linha.push(campo.trim()); linhas.push(linha) }
  return linhas.filter((l) => l.some(Boolean))
}

const chave = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** Procura a linha de títulos: os bancos costumam pôr antes dela o nome da conta e o período. */
function colunas<K extends string>(linhas: string[][], nomes: Record<K, string[]>, obrigatorias: NoInfer<K>[]) {
  for (let i = 0; i < Math.min(linhas.length, 30); i++) {
    const titulos = linhas[i]!.map(chave)
    const c = {} as Record<K, number>
    for (const k of Object.keys(nomes) as K[]) c[k] = titulos.findIndex((t) => nomes[k].includes(t))
    if (obrigatorias.every((k) => c[k] >= 0)) return { c, inicio: i + 1 }
  }
  return null
}

export function lerExtratoCsv(texto: string): Extrato {
  const linhas = lerCsv(texto)
  const achado = colunas(linhas, {
    data: ['data', 'data mov', 'data movimento', 'data do movimento', 'data lancamento', 'data operacao', 'date'],
    descricao: ['descricao', 'descritivo', 'movimento', 'descricao do movimento', 'historico', 'description'],
    valor: ['valor', 'montante', 'importancia', 'amount', 'valor eur', 'montante eur'],
    debito: ['debito', 'debitos', 'saida'], credito: ['credito', 'creditos', 'entrada'], saldo: ['saldo', 'saldo contabilistico', 'saldo apos movimento', 'balance'],
  }, ['data', 'descricao'])
  if (!achado || (achado.c.valor < 0 && (achado.c.debito < 0 || achado.c.credito < 0))) throw new ErroImportacao('O extrato em CSV precisa das colunas Data, Descrição e Valor, ou Débito e Crédito no lugar do Valor.')
  const { c, inicio } = achado
  const avisos: string[] = [], movimentos: Movimento[] = []
  const saldos: { data: string; saldo: Centimos }[] = []
  let maus = 0
  for (const l of linhas.slice(inicio)) {
    const data = dataIso(l[c.data] ?? '')
    const deb = c.debito >= 0 ? centimos(l[c.debito] ?? '') : null, cre = c.credito >= 0 ? centimos(l[c.credito] ?? '') : null
    const valor = c.valor >= 0 ? centimos(l[c.valor] ?? '') : deb === null && cre === null ? null : Math.abs(cre ?? 0) - Math.abs(deb ?? 0)
    if (!data || valor === null) { maus++; continue }
    movimentos.push({ id: `M${movimentos.length + 1}`, data, valor, descricao: l[c.descricao] ?? '', tipo: '' })
    const saldo = c.saldo >= 0 ? centimos(l[c.saldo] ?? '') : null
    if (saldo !== null) saldos.push({ data, saldo })
  }
  if (maus) avisos.push(`${maus} ${maus === 1 ? 'linha ignorada' : 'linhas ignoradas'} por não ter data ou valor legível.`)
  // Há bancos que listam do mais recente para o mais antigo.
  const decrescente = saldos.length > 1 && saldos[0]!.data > saldos[saldos.length - 1]!.data
  return fechar({ banco: '', conta: '', moeda: 'EUR', saldoFinal: (decrescente ? saldos[0] : saldos[saldos.length - 1])?.saldo ?? null, movimentos: decrescente ? movimentos.reverse() : movimentos, avisos })
}

export function fechar(e: Omit<Extrato, 'inicio' | 'fim'>): Extrato {
  if (!e.movimentos.length) throw new ErroImportacao('O extrato não tem movimentos que se consigam ler.')
  if (e.movimentos.length > MAX_MOVIMENTOS) throw new ErroImportacao(`O extrato tem mais de ${MAX_MOVIMENTOS} movimentos. Importe um período mais curto.`)
  const datas = e.movimentos.map((m) => m.data).sort()
  return { ...e, inicio: datas[0]!, fim: datas[datas.length - 1]! }
}

export function lerFaturasCsv(texto: string): { faturas: Fatura[]; avisos: string[] } {
  const linhas = lerCsv(texto)
  const achado = colunas(linhas, {
    numero: ['documento', 'numero', 'n documento', 'fatura', 'factura', 'n fatura', 'numero documento'],
    lado: ['tipo', 'tipo de entidade', 'cliente ou fornecedor'], entidade: ['entidade', 'nome', 'cliente', 'fornecedor', 'nome da entidade'], nif: ['nif', 'contribuinte', 'nipc'],
    data: ['data', 'data emissao', 'data de emissao', 'emissao'], vencimento: ['vencimento', 'data vencimento', 'data de vencimento'], total: ['total', 'valor', 'valor total'], aberto: ['em aberto', 'valor em aberto', 'saldo', 'por liquidar', 'pendente'],
  }, ['numero', 'entidade', 'data'])
  if (!achado || (achado.c.aberto < 0 && achado.c.total < 0)) throw new ErroImportacao('O ficheiro de faturas precisa das colunas Documento, Entidade, Data e Em aberto. Tipo, NIF, Vencimento e Total são opcionais.')
  const { c, inicio } = achado
  const faturas: Fatura[] = [], vistos = new Set<string>(), avisos: string[] = []
  let maus = 0, repetidos = 0
  for (const l of linhas.slice(inicio)) {
    const id = l[c.numero] ?? '', data = dataIso(l[c.data] ?? '')
    const valor = centimos(l[c.aberto >= 0 ? c.aberto : c.total] ?? '')
    if (!id || !data || valor === null || !valor) { maus++; continue }
    if (vistos.has(id)) { repetidos++; continue }
    vistos.add(id)
    const lado = /^f/i.test(l[c.lado] ?? '') ? 'fornecedor' as const : 'cliente' as const
    const credito = valor < 0 || /^NC\b/i.test(id)
    const sinal = (lado === 'cliente' ? 1 : -1) * (credito ? -1 : 1)
    faturas.push({ id, lado, entidade: l[c.entidade] ?? '', nif: (l[c.nif] ?? '').replace(/\D/g, ''), data, vencimento: dataIso(l[c.vencimento] ?? '') ?? data, total: Math.abs(centimos(l[c.total] ?? '') ?? valor), aberto: sinal * Math.abs(valor) })
  }
  if (!faturas.length) throw new ErroImportacao('O ficheiro não tem faturas que se consigam ler.')
  if (faturas.length > MAX_FATURAS) throw new ErroImportacao(`O ficheiro tem mais de ${MAX_FATURAS} faturas.`)
  if (maus) avisos.push(`${maus} ${maus === 1 ? 'linha de faturas ignorada' : 'linhas de faturas ignoradas'} por falta de número, data ou valor.`)
  if (repetidos) avisos.push(`${repetidos} ${repetidos === 1 ? 'fatura repetida foi ignorada' : 'faturas repetidas foram ignoradas'}.`)
  return { faturas, avisos }
}
