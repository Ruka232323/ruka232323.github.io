import { centimos, dataIso, fechar } from './leitura'
import { ErroImportacao, type Extrato, type Movimento } from './tipos'

interface No { nome: string; texto: string; filhos: No[] }

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const limpar = (t: string) => t.replace(/&(#x?[\da-f]+|\w+);/gi, (tudo, e: string) => {
  if (e[0] !== '#') return ENTIDADES[e.toLowerCase()] ?? tudo
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
}).replace(/\s+/g, ' ').trim()

/**
 * O OFX 1.x é SGML: os campos simples não trazem etiqueta de fecho (<TRNAMT>-12.50) e só os grupos a trazem.
 * O 2.x é XML. A mesma leitura serve os dois: um elemento só é grupo se tiver fecho no ficheiro e não tiver texto logo a seguir.
 */
export function arvore(texto: string): No {
  const inicio = texto.search(/<OFX>/i)
  if (inicio < 0) throw new ErroImportacao('O ficheiro não é um extrato OFX: falta o elemento OFX.')
  const corpo = texto.slice(inicio)
  const comFecho = new Set([...corpo.matchAll(/<\/([\w.]+)\s*>/g)].map((m) => m[1]!.toUpperCase()))
  const raiz: No = { nome: '', texto: '', filhos: [] }
  const pilha = [raiz]
  const etiqueta = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([A-Za-z][\w.]*)[^<>]*>/g
  let anterior = 0, folha: No | null = null
  const juntar = (t: string) => { if (folha && t) folha.texto += t }
  for (let m = etiqueta.exec(corpo); m; m = etiqueta.exec(corpo)) {
    juntar(corpo.slice(anterior, m.index))
    anterior = etiqueta.lastIndex
    if (m[3] === undefined) { juntar(m[1]!.replaceAll('&', '&amp;')); continue }
    const nome = m[3].toUpperCase()
    if (m[2]) {
      folha = null
      const i = pilha.findLastIndex((n) => n.nome === nome)
      if (i > 0) pilha.length = i
      continue
    }
    const no: No = { nome, texto: '', filhos: [] }
    pilha[pilha.length - 1]!.filhos.push(no)
    const seguinte = corpo.slice(anterior, anterior + 400)
    const vazio = /^\s*</.test(seguinte) && !seguinte.trimStart().startsWith('<![CDATA[')
    const fechaJa = new RegExp(`^\\s*</${nome}\\s*>`, 'i').test(seguinte)
    if (vazio && comFecho.has(nome) && !fechaJa && !m[0].endsWith('/>')) { pilha.push(no); folha = null; if (pilha.length > 40) throw new ErroImportacao('O ficheiro OFX tem elementos a mais uns dentro dos outros.') } else folha = no
  }
  return raiz
}

function* todos(n: No, nome: string): Generator<No> { for (const f of n.filhos) { if (f.nome === nome) yield f; yield* todos(f, nome) } }
const primeiro = (n: No, nome: string): No | undefined => todos(n, nome).next().value as No | undefined
const campo = (n: No | undefined, nome: string) => { const f = n?.filhos.find((x) => x.nome === nome); return f ? limpar(f.texto) : '' }

export function lerOfx(texto: string): Extrato {
  const raiz = arvore(texto)
  const extratos = [...todos(raiz, 'STMTRS'), ...todos(raiz, 'CCSTMTRS')]
  if (!extratos.length) throw new ErroImportacao('O ficheiro OFX não tem nenhum extrato de conta.')
  const e = extratos[0]!
  const avisos: string[] = []
  if (extratos.length > 1) avisos.push(`O ficheiro tem ${extratos.length} contas. Foi lida só a primeira.`)
  const vistos = new Map<string, string>()
  const movimentos: Movimento[] = []
  let maus = 0, repetidos = 0
  for (const t of todos(e, 'STMTTRN')) {
    const data = dataIso(campo(t, 'DTPOSTED')), valor = centimos(campo(t, 'TRNAMT'))
    if (!data || valor === null) { maus++; continue }
    const nome = campo(t, 'NAME') || campo(primeiro(t, 'PAYEE'), 'NAME'), memo = campo(t, 'MEMO'), cheque = campo(t, 'CHECKNUM')
    // Alguns bancos repetem no MEMO o início do NAME, que está limitado a 32 caracteres.
    const descricao = [memo.startsWith(nome) ? memo : [nome, memo].filter(Boolean).join(' '), cheque && !`${nome}${memo}`.includes(cheque) ? `cheque ${cheque}` : ''].filter(Boolean).join(' ')
    const fitid = campo(t, 'FITID')
    const conteudo = `${data}|${valor}|${descricao}`
    // O mesmo identificador com o mesmo conteúdo é uma repetição do ficheiro. Com conteúdo diferente, é o banco que não garante identificadores únicos.
    if (fitid && vistos.get(fitid) === conteudo) { repetidos++; continue }
    let id = fitid || `M${movimentos.length + 1}`
    if (vistos.has(id)) id = `${id}#${movimentos.length + 1}`
    vistos.set(id, conteudo)
    movimentos.push({ id, data, valor, descricao, tipo: campo(t, 'TRNTYPE').toUpperCase() })
  }
  if (maus) avisos.push(`${maus} ${maus === 1 ? 'movimento ignorado' : 'movimentos ignorados'} por não ter data ou valor legível.`)
  if (repetidos) avisos.push(`${repetidos} ${repetidos === 1 ? 'movimento repetido no ficheiro foi ignorado' : 'movimentos repetidos no ficheiro foram ignorados'}.`)
  const conta = primeiro(e, 'BANKACCTFROM') ?? primeiro(e, 'CCACCTFROM')
  return fechar({ banco: campo(primeiro(raiz, 'FI'), 'ORG'), conta: campo(conta, 'ACCTID'), moeda: campo(e, 'CURDEF') || 'EUR', saldoFinal: centimos(campo(primeiro(e, 'LEDGERBAL'), 'BALAMT')), movimentos, avisos })
}
