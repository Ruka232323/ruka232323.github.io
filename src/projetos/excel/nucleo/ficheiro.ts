import type { Workbook, CellValue } from 'exceljs'
import type { Celula, Tabela } from './tipos'
import { vazia } from './tipos'

export const LIMITE_MB = 10
export const LIMITE_LINHAS = 20_000
export const LIMITE_COLUNAS = 60
const LIMITE_DESCOMPRIMIDO = 200 * 1024 * 1024
export interface OpcoesLeitura { folha?: string; separador?: string; codificacao?: string; cabecalho?: number }
/** Erro com texto para mostrar à pessoa. */
export class ErroFicheiro extends Error {}

export function detetarCodificacao(b: Uint8Array): string {
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return 'utf-8'
  if (b[0] === 0xff && b[1] === 0xfe) return 'utf-16le'
  if (b[0] === 0xfe && b[1] === 0xff) return 'utf-16be'
  try { new TextDecoder('utf-8', { fatal: true }).decode(b); return 'utf-8' } catch { return 'windows-1252' }
}

export function lerCsv(texto: string, sep: string, maximo = Infinity): string[][] {
  const linhas: string[][] = []
  let linha: string[] = [], campo = '', aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!
    if (aspas) {
      if (c !== '"') campo += c
      else if (texto[i + 1] === '"') { campo += '"'; i++ } else aspas = false
      continue
    }
    if (c === '"' && campo === '') aspas = true
    else if (c === sep) { linha.push(campo); campo = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      linha.push(campo); linhas.push(linha); linha = []; campo = ''
      if (linhas.length >= maximo) return linhas
    } else campo += c
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha) }
  return linhas
}
export const SEPARADORES: Record<string, string> = { ';': 'Ponto e vírgula', ',': 'Vírgula', '\t': 'Tabulação', '|': 'Barra vertical' }
/** Ganha o separador que divide mais linhas no mesmo número de colunas. */
export function detetarSeparador(texto: string): string {
  let melhor = ';', nota = 0
  for (const sep of Object.keys(SEPARADORES)) {
    const larguras = lerCsv(texto, sep, 40).map((l) => l.length).filter((n) => n > 1)
    const contagem = new Map<number, number>()
    for (const n of larguras) contagem.set(n, (contagem.get(n) ?? 0) + 1)
    const [largura, vezes] = [...contagem].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0]
    const n = vezes * vezes * Math.min(largura, 12)
    if (n > nota) { nota = n; melhor = sep }
  }
  return melhor
}

/** O cabeçalho é a primeira linha só com textos e quase tantas células cheias como a linha mais cheia. */
export function detetarCabecalho(linhas: Celula[][]): number {
  const cheias = (l: Celula[]) => l.filter((v) => !vazia(v))
  const alvo = Math.max(1, ...linhas.slice(0, 30).map((l) => cheias(l).length))
  const i = linhas.slice(0, 30).findIndex((l) => { const c = cheias(l); return c.length >= alvo * 0.7 && c.every((v) => typeof v === 'string' && !/^\d+$/.test(v.trim())) })
  return i < 0 ? 0 : i
}

export function montarTabela(nome: string, folha: string, folhas: string[], todas: Celula[][], cabecalho?: number): Tabela {
  if (!todas.some((l) => l.some((v) => !vazia(v)))) throw new ErroFicheiro('O ficheiro não tem dados.')
  const h = cabecalho === undefined ? detetarCabecalho(todas) : Math.min(Math.max(0, cabecalho - 1), todas.length - 1)
  const avisos: string[] = []
  const largura = Math.max(...todas.slice(h).map((l) => l.findLastIndex((v) => !vazia(v)) + 1))
  if (largura > LIMITE_COLUNAS) throw new ErroFicheiro(`O ficheiro tem ${largura} colunas. O limite é ${LIMITE_COLUNAS}.`)
  const usados = new Map<string, number>()
  const cabecalhos = Array.from({ length: largura }, (_, c) => {
    const v = todas[h]![c] ?? null
    const base = (typeof v === 'string' ? v : v === null || typeof v === 'object' ? '' : String(v)).replace(/\s+/g, ' ').trim().slice(0, 60) || `Coluna ${c + 1}`
    const n = (usados.get(base) ?? 0) + 1
    usados.set(base, n)
    return n > 1 ? `${base} (${n})` : base
  })
  const linhas: Celula[][] = [], numeros: number[] = []
  let vazias = 0
  for (let i = h + 1; i < todas.length; i++) {
    const l = Array.from({ length: largura }, (_, c) => todas[i]![c] ?? null)
    if (l.every(vazia)) { vazias++; continue }
    linhas.push(l); numeros.push(i + 1)
  }
  if (!linhas.length) throw new ErroFicheiro('Não há linhas de dados por baixo do cabeçalho.')
  if (linhas.length > LIMITE_LINHAS) throw new ErroFicheiro(`O ficheiro tem ${linhas.length} linhas. O limite é ${LIMITE_LINHAS}.`)
  if (h > 0) avisos.push(`O cabeçalho está na linha ${h + 1}. As linhas acima foram ignoradas.`)
  if (vazias) avisos.push(vazias === 1 ? 'Foi ignorada 1 linha vazia.' : `Foram ignoradas ${vazias} linhas vazias.`)
  return { nome, folha, folhas, cabecalhos, linhas, numeros, cabecalho: h + 1, inicio: todas.slice(0, 8).map((l) => l.slice(0, largura)), avisos }
}

export function abrirCsv(nome: string, bytes: Uint8Array, o: OpcoesLeitura = {}): Tabela {
  const codificacao = o.codificacao ?? detetarCodificacao(bytes)
  const texto = new TextDecoder(codificacao).decode(bytes).replace(/^\ufeff/, '')
  if (texto.includes('\0')) throw new ErroFicheiro('Este ficheiro não parece ser um CSV de texto.')
  const separador = o.separador ?? detetarSeparador(texto)
  const linhas = lerCsv(texto, separador, LIMITE_LINHAS + 100)
  const t = montarTabela(nome, '', [], linhas.map((l) => l.map((v) => (v === '' ? null : v))), o.cabecalho)
  return { ...t, separador, codificacao }
}

/** Soma os tamanhos declarados no índice do zip, para recusar um ficheiro pequeno que se expande para gigabytes. */
export function tamanhoDescomprimido(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let fim = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65558); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break }
  if (fim < 0) throw new ErroFicheiro('O ficheiro não é um Excel (.xlsx) válido ou está danificado.')
  let p = v.getUint32(fim + 16, true), total = 0
  for (let n = v.getUint16(fim + 10, true); n > 0 && p + 46 <= b.length; n--) {
    if (v.getUint32(p, true) !== 0x02014b50) break
    total += v.getUint32(p + 24, true)
    p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return total
}

function daCelula(v: CellValue): Celula {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return v === '' ? null : v
  if (typeof v === 'number' || typeof v === 'boolean') return v
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : { iso: v.toISOString().slice(0, 10) }
  if ('richText' in v) return v.richText.map((r) => r.text).join('') || null
  if ('text' in v) return typeof v.text === 'string' ? v.text : daCelula(v.text as CellValue)
  // De uma fórmula interessa o último resultado guardado; a fórmula nunca é executada.
  if ('result' in v) return daCelula(v.result as CellValue)
  return null
}
export async function abrirXlsx(nome: string, bytes: Uint8Array, criar: () => Workbook, o: OpcoesLeitura = {}): Promise<Tabela> {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new ErroFicheiro('Este ficheiro está no formato antigo do Excel (.xls) ou protegido com palavra-passe. Guarde-o como .xlsx.')
  if (tamanhoDescomprimido(bytes) > LIMITE_DESCOMPRIMIDO) throw new ErroFicheiro('O conteúdo do ficheiro é demasiado grande depois de aberto.')
  const livro = criar()
  try { await livro.xlsx.load(bytes.slice().buffer as never) } catch { throw new ErroFicheiro('Não foi possível ler o ficheiro. Pode estar danificado ou protegido.') }
  const folhas = livro.worksheets.map((f) => f.name)
  const folha = livro.worksheets.find((f) => f.name === o.folha) ?? livro.worksheets.find((f) => f.actualRowCount > 1) ?? livro.worksheets[0]
  if (!folha) throw new ErroFicheiro('O ficheiro não tem folhas com dados.')
  if (folha.rowCount > LIMITE_LINHAS + 100 && folha.actualRowCount > LIMITE_LINHAS + 100) throw new ErroFicheiro(`A folha tem mais de ${LIMITE_LINHAS} linhas, que é o limite.`)
  const largura = Math.min(folha.columnCount, LIMITE_COLUNAS + 1)
  const todas: Celula[][] = []
  folha.eachRow({ includeEmpty: false }, (linha, n) => {
    if (n > 1_048_576) return
    while (todas.length < n - 1 && todas.length < LIMITE_LINHAS * 2) todas.push([])
    todas[n - 1] = Array.from({ length: largura }, (_, c) => daCelula(linha.getCell(c + 1).value))
  })
  return montarTabela(nome, folha.name, folhas, todas, o.cabecalho)
}
