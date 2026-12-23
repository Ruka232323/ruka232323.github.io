/** Uma data sem hora, para não haver enganos de fuso horário. */
export interface DataIso { iso: string }
export type Celula = string | number | boolean | DataIso | null
export type TipoColuna = 'nome' | 'nif' | 'telefone' | 'email' | 'data' | 'codigo_postal' | 'localidade' | 'morada' | 'valor' | 'codigo' | 'texto'
export const NOME_TIPO: Record<TipoColuna, string> = {
  nome: 'Nome', nif: 'NIF', telefone: 'Telefone', email: 'E-mail', data: 'Data', codigo_postal: 'Código postal',
  localidade: 'Localidade', morada: 'Morada', valor: 'Valor', codigo: 'Código', texto: 'Texto livre',
}
export const TIPOS = Object.keys(NOME_TIPO) as TipoColuna[]

export interface Tabela {
  nome: string
  folha: string
  folhas: string[]
  cabecalhos: string[]
  linhas: Celula[][]
  /** Número, no ficheiro original, de cada linha de dados. */
  numeros: number[]
  /** Linha do cabeçalho no ficheiro original (a partir de 1). */
  cabecalho: number
  separador?: string
  codificacao?: string
  /** Primeiras linhas tal como vieram, para escolher o cabeçalho. */
  inicio: Celula[][]
  avisos: string[]
}

export const eData = (v: Celula): v is DataIso => typeof v === 'object' && v !== null
export const vazia = (v: Celula) => v === null || (typeof v === 'string' && v.trim() === '')
export const iguais = (a: Celula, b: Celula) => (eData(a) && eData(b) ? a.iso === b.iso : a === b)
export function mostrar(v: Celula): string {
  if (v === null) return ''
  if (eData(v)) return v.iso.split('-').reverse().join('/')
  if (typeof v === 'number') return String(v).replace('.', ',')
  if (typeof v === 'boolean') return v ? 'Verdadeiro' : 'Falso'
  return v
}
/** 0 é A, 26 é AA. */
export function letra(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
export const semAcentos = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')
