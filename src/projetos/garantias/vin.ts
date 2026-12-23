import { modelos, type Modelo } from './catalogo'

/** Número de quadro (VIN, ISO 3779): 17 caracteres, sem I, O nem Q. */
const VALOR: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
}
const PESO = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]

export const limparVin = (v: string) => v.toUpperCase().replace(/[\s.-]/g, '')

export function controloVin(vin: string): string {
  const r = [...vin].reduce((s, c, i) => s + (VALOR[c] ?? Number(c)) * PESO[i]!, 0) % 11
  return r === 10 ? 'X' : String(r)
}
/** O 9.º carácter só é algarismo de controlo obrigatório na América do Norte (1 a 5) e na China (L). */
export const controloObrigatorio = (vin: string) => /^[1-5L]/.test(vin)

export type ExameVin =
  | { valido: true; vin: string; modelo: Modelo | null; serie: number; controlo: 'confirmado' | 'nao_obrigatorio' }
  | { valido: false; vin: string; motivo: string }

export function examinarVin(texto: string): ExameVin {
  const vin = limparVin(texto)
  const mau = (motivo: string): ExameVin => ({ valido: false, vin, motivo })
  const proibido = vin.match(/[IOQ]/)
  if (proibido) return mau(`Um número de quadro nunca tem a letra ${proibido[0]}. Confirme se é o algarismo ${proibido[0] === 'I' ? '1' : '0'}.`)
  if (/[^A-Z0-9]/.test(vin)) return mau('Use apenas letras e algarismos.')
  if (vin.length !== 17) return mau(`Tem ${vin.length} caracteres; devem ser 17.`)
  const obrigatorio = controloObrigatorio(vin)
  if (obrigatorio && controloVin(vin) !== vin[8]) return mau(`O algarismo de controlo não confere: o 9.º carácter é ${vin[8]} e devia ser ${controloVin(vin)}. Há um carácter trocado.`)
  const modelo = modelos.find((m) => m.codigos.includes(vin.slice(0, 6)))?.id ?? null
  return { valido: true, vin, modelo, serie: Number(vin.slice(11).replace(/\D/g, '')) || 0, controlo: obrigatorio ? 'confirmado' : 'nao_obrigatorio' }
}
/** Monta um número de quadro coerente. Só para dados fictícios. */
export function criarVin(prefixo: string, ano: string, serie: number): string {
  const v = `${prefixo}AB0${ano}A${String(serie).padStart(6, '0')}`
  return controloObrigatorio(v) ? v.slice(0, 8) + controloVin(v) + v.slice(9) : v
}
