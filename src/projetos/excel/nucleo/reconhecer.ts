import { nifValido } from '../../../comum/nif'
import { reconhecerLocalidade } from './localidades'
import { lerData, lerNumero, telefoneNacional } from './regras'
import { eData, semAcentos, vazia, type Celula, type TipoColuna } from './tipos'

export interface Reconhecimento { tipo: TipoColuna; confianca: number; motivo: string }

const CABECALHO: [TipoColuna, RegExp][] = [
  ['nif', /\b(nif|nipc|contribuinte|n\W*contrib)/], ['telefone', /telef|telem|\btlm\b|\btlf\b|contacto|phone/], ['email', /e-?mail|correio/],
  ['codigo_postal', /cod\w*\W*postal|\bcp\b|\bc\.?p\.?\b|postal/], ['localidade', /localidade|cidade|concelho/], ['morada', /morada|endereco|rua/],
  ['data', /data|desde|nascim|registo em/], ['valor', /valor|total|preco|saldo|compras|montante|limite/], ['codigo', /^(id|cod|codigo|n\W*cliente|numero|ref)/], ['nome', /nome|cliente|empresa|designacao/],
]
const so = (v: Celula) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const parece: Record<Exclude<TipoColuna, 'texto'>, (v: Celula) => boolean> = {
  nif: (v) => nifValido(so(v).replace(/^pt/i, '').replace(/[\s.\-]/g, '')),
  telefone: (v) => telefoneNacional(so(v)) !== null,
  email: (v) => /@/.test(so(v)),
  data: (v) => eData(v) || (typeof v === 'string' && !/^\d+$/.test(v.trim()) && lerData(v) !== null),
  codigo_postal: (v) => /^\d{4}[\s.\-]?\d{3}$/.test(so(v)),
  localidade: (v) => typeof v === 'string' && reconhecerLocalidade(v) !== null,
  morada: (v) => /^\s*(r\.|rua|av\.?|avenida|trav|travessa|largo|lg\.|praca|estrada|beco|urb|quinta)\b/i.test(semAcentos(so(v))),
  valor: (v) => (typeof v === 'number' && !Number.isInteger(v)) || (typeof v === 'string' && /[,.€]/.test(v) && lerNumero(v) !== null),
  codigo: (v) => /^[a-z]{0,4}[-/.]?\d{1,8}$/i.test(so(v)),
  nome: (v) => typeof v === 'string' && /^[\p{L}.,&'’\- ]+$/u.test(v) && v.trim().split(/\s+/).length >= 2,
}

/** Junta duas pistas: o cabeçalho e a parte dos valores que tem o aspeto do tipo. */
export function reconhecer(cabecalho: string, valores: Celula[]): Reconhecimento {
  const amostra = valores.filter((v) => !vazia(v)).slice(0, 400)
  const titulo = semAcentos(cabecalho).toLowerCase().trim()
  const pista = CABECALHO.find(([, r]) => r.test(titulo))?.[0]
  if (!amostra.length) return { tipo: pista ?? 'texto', confianca: pista ? 0.5 : 0, motivo: pista ? 'Pelo cabeçalho; a coluna está vazia' : 'Coluna vazia' }
  let melhor: TipoColuna = 'texto', nota = 0, parte = 0
  for (const [tipo, f] of Object.entries(parece) as [Exclude<TipoColuna, 'texto'>, (v: Celula) => boolean][]) {
    const p = amostra.filter(f).length / amostra.length
    // Códigos e nomes têm um aspeto pouco distinto: precisam do cabeçalho para ganhar.
    const base = tipo === 'codigo' || tipo === 'nome' ? p * 0.6 : p
    const n = base * 0.7 + (pista === tipo ? 0.3 : 0)
    if (n > nota) { nota = n; melhor = tipo; parte = p }
  }
  if (nota < 0.38) return { tipo: 'texto', confianca: 0.5, motivo: 'Sem padrão claro nos valores' }
  const pc = `${Math.round(parte * 100)}% dos valores`
  return { tipo: melhor, confianca: Math.min(1, nota), motivo: pista === melhor ? `Cabeçalho e ${pc}` : pc }
}
