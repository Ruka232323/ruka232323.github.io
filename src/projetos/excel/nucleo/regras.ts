import { nifValido } from '../../../comum/nif'
import { reconhecerLocalidade } from './localidades'
import { eData, semAcentos, type Celula, type TipoColuna } from './tipos'

export type IdRegra = 'vazios' | 'espacos' | 'maiusculas' | 'nif' | 'telefone' | 'email' | 'data' | 'codigo_postal' | 'localidade' | 'valor'
export interface Regra { id: IdRegra; nome: string; descricao: string; tipos: TipoColuna[] | 'todos'; aplicar: (v: Exclude<Celula, null>) => Celula }

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const doisDigitos = (n: number) => String(n).padStart(2, '0')
export function dataValida(a: number, m: number, d: number): string | null {
  if (a < 1900 || a > 2100 || m < 1 || m > 12 || d < 1) return null
  const t = new Date(Date.UTC(a, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${a}-${doisDigitos(m)}-${doisDigitos(d)}` : null
}
/** Número de série do Excel: dias desde 30/12/1899. */
export const deSerie = (n: number) => (n >= 367 && n < 73051 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10) : null)

/** O dia vem primeiro; só se troca com o mês quando a outra leitura é impossível. */
export function lerData(texto: string): string | null {
  const s = semAcentos(texto).toLowerCase().trim().replace(/[ t]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?z?$/, '')
  if (/^\d{5}$/.test(s)) return deSerie(Number(s))
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s)
  if (m) return dataValida(+m[1]!, +m[2]!, +m[3]!)
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(s)
  if (m) {
    const ano = m[3]!.length === 2 ? +m[3]! + (+m[3]! < 50 ? 2000 : 1900) : +m[3]!
    return dataValida(ano, +m[2]!, +m[1]!) ?? dataValida(ano, +m[1]!, +m[2]!)
  }
  m = /^(\d{1,2})(?: de |[-/. ])([a-z]{3,9})\.?(?: de |[-/. ])(\d{4}|\d{2})$/.exec(s)
  if (m) {
    const mes = MESES.indexOf(m[2]!.slice(0, 3)) + 1
    return mes ? dataValida(m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!, mes, +m[1]!) : null
  }
  return null
}

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o'])
const FORMAS: Record<string, string> = { lda: 'Lda.', 'lda.': 'Lda.', 'sa': 'S.A.', 's.a.': 'S.A.', 's.a': 'S.A.' }
export function capitalizar(s: string): string {
  const letras = s.replace(/[^\p{L}]/gu, '')
  // Só mexe no que está todo em maiúsculas ou todo em minúsculas: "MacDonald" ou "EDP Norte" ficam como estão.
  if (letras.length < 2 || (letras !== letras.toUpperCase() && letras !== letras.toLowerCase())) return s
  return s.toLowerCase().split(/(\s+)/).map((p, i) => {
    if (FORMAS[p]) return FORMAS[p]
    if (i > 0 && PARTICULAS.has(p)) return p
    return p.replace(/(^|[-'’(/."])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/^D([’'])/, 'd$1')
  }).join('')
}

export function lerNumero(texto: string): number | null {
  const s = texto.replace(/[\s\u00a0€]|eur(os)?/gi, '')
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^-?\d+,\d+$/.test(s)) return Number(s.replaceAll('.', '').replace(',', '.'))
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replaceAll(',', ''))
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null
}
export function telefoneNacional(v: string): string | null {
  const d = v.replace(/[^\d+]/g, '').replace(/^\+|^00/, '+')
  const n = d.startsWith('+351') ? d.slice(4) : d.length === 12 && d.startsWith('351') ? d.slice(3) : d
  return /^[239]\d{8}$/.test(n) ? n : null
}

const comTexto = (f: (s: string) => Celula) => (v: Exclude<Celula, null>): Celula => (typeof v === 'string' ? f(v) : typeof v === 'number' ? f(String(v)) : v)
const soTexto = (f: (s: string) => Celula) => (v: Exclude<Celula, null>): Celula => (typeof v === 'string' ? f(v) : v)

/** A ordem conta: cada regra recebe o resultado da anterior. */
export const REGRAS: Regra[] = [
  { id: 'vazios', nome: 'Apagar marcas de vazio', descricao: 'Trata "N/A", "-", "sem" e semelhantes como célula vazia.', tipos: 'todos', aplicar: soTexto((s) => (/^\s*(n\/?[ad]\.?|-+|\.+|\?+|_+|sem( dados| info)?|null|nenhum|x+)?\s*$/i.test(s) ? null : s)) },
  { id: 'espacos', nome: 'Retirar espaços a mais', descricao: 'Espaços no início, no fim, repetidos ou invisíveis.', tipos: 'todos', aplicar: soTexto((s) => s.replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim()) },
  { id: 'maiusculas', nome: 'Acertar maiúsculas', descricao: 'MARIA DA SILVA passa a Maria da Silva. Só mexe em textos todos em maiúsculas ou todos em minúsculas.', tipos: ['nome', 'morada', 'localidade'], aplicar: soTexto(capitalizar) },
  { id: 'nif', nome: 'Uniformizar NIF', descricao: 'Nove algarismos seguidos, sem espaços, pontos nem prefixo PT.', tipos: ['nif'], aplicar: comTexto((s) => { const d = s.replace(/^\s*(pt|nif)\s*[:.]?/i, '').replace(/[\s.\-]/g, ''); return /^\d{9}$/.test(d) ? d : s }) },
  { id: 'telefone', nome: 'Uniformizar telefones', descricao: 'Grupos de três algarismos, sem indicativo nacional.', tipos: ['telefone'], aplicar: comTexto((s) => { const n = telefoneNacional(s); return n ? n.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : s }) },
  { id: 'email', nome: 'Corrigir e-mails', descricao: 'Minúsculas, sem espaços, arrobas repetidas, vírgulas por pontos nem pontuação no fim.', tipos: ['email'], aplicar: soTexto((s) => s.toLowerCase().replace(/^mailto:/, '').replace(/\s+/g, '').replace(/\(at\)|\[at\]/, '@').replace(/@+/g, '@').replace(/[.,;:]+$/, '').replace(/,(?=[a-z]{2,}$)/, '.').replace(/\.{2,}/g, '.')) },
  { id: 'data', nome: 'Converter datas', descricao: 'Textos, números de série e meses por extenso passam a datas do Excel. O dia vem antes do mês.', tipos: ['data'], aplicar: (v) => { const iso = eData(v) ? null : typeof v === 'number' ? deSerie(v) : typeof v === 'string' ? lerData(v) : null; return iso ? { iso } : v } },
  { id: 'codigo_postal', nome: 'Completar códigos postais', descricao: 'Quatro algarismos, hífen e três algarismos.', tipos: ['codigo_postal'], aplicar: comTexto((s) => { const m = /^\s*(\d{4})[\s.\-–]*(\d{3})(?!\d)/.exec(s); return m ? `${m[1]}-${m[2]}` : s }) },
  { id: 'localidade', nome: 'Corrigir localidades', descricao: 'Compara com uma lista de concelhos e repõe acentos e letras trocadas.', tipos: ['localidade'], aplicar: soTexto((s) => reconhecerLocalidade(s) ?? s) },
  { id: 'valor', nome: 'Converter valores em números', descricao: '"1.234,50 €" passa a 1234,5 e já pode ser somado.', tipos: ['valor'], aplicar: soTexto((s) => lerNumero(s) ?? s) },
]
export const regra = (id: string) => REGRAS.find((r) => r.id === id)
export const serve = (r: Regra, t: TipoColuna) => r.tipos === 'todos' || r.tipos.includes(t)

/** O que continua errado depois das regras. Null se a célula estiver bem ou vazia. */
export function problema(v: Celula, tipo: TipoColuna): string | null {
  if (v === null || v === '') return null
  const s = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''
  switch (tipo) {
    case 'nif': return !/^\d{9}$/.test(s) ? 'NIF sem nove algarismos' : nifValido(s) ? null : 'NIF com algarismo de controlo errado'
    case 'telefone': return telefoneNacional(s) ? null : /^(\+|00)(?!351)\d/.test(s.replace(/\s/g, '')) ? null : 'Telefone incompleto ou inválido'
    case 'email': return /^[a-z0-9._%+\-]+@[a-z0-9\-]+(\.[a-z0-9\-]+)*\.[a-z]{2,}$/i.test(s) ? null : 'E-mail inválido'
    case 'data': return !eData(v) ? 'Data não reconhecida' : null
    case 'codigo_postal': return /^\d{4}-\d{3}$/.test(s) ? null : 'Código postal incompleto'
    case 'valor': return typeof v === 'number' ? null : 'Valor que não é número'
    case 'nome': return /\d/.test(s) ? 'Nome com algarismos' : null
    default: return null
  }
}
