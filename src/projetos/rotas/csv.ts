import type { Plano } from './simulacao'
import { horas, type Entrega, type Problema } from './tipos'

export const LIMITES = { bytes: 200_000, entregas: 120 }
export const COLUNAS = ['id', 'destinatario', 'localidade', 'latitude', 'longitude', 'peso_kg', 'descarga_min', 'abre', 'fecha'] as const

/** Separa um CSV em linhas e células, com aspas. Aceita ponto e vírgula ou vírgula. */
export function celulas(texto: string): string[][] {
  const t = texto.replace(/^\ufeff/, ''), cabecalho = t.slice(0, t.search(/[\r\n]|$/))
  const sep = cabecalho.includes(';') ? ';' : ','
  const linhas: string[][] = []
  let linha: string[] = [], c = '', aspas = false
  for (let i = 0; i < t.length; i++) {
    const x = t[i]!
    if (aspas) { if (x !== '"') c += x; else if (t[i + 1] === '"') { c += '"'; i++ } else aspas = false } else if (x === '"' && c === '') aspas = true
    else if (x === sep) { linha.push(c); c = '' } else if (x === '\n') { linhas.push([...linha, c]); linha = []; c = '' } else if (x !== '\r') c += x
  }
  if (c || linha.length) linhas.push([...linha, c])
  return linhas.filter((l) => l.some((x) => x.trim()))
}

const numero = (s: string) => (/^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN)
const minutos = (s: string) => { const h = /^(\d{1,2}):(\d{2})$/.exec(s); return h && +h[1]! < 24 && +h[2]! < 60 ? +h[1]! * 60 + +h[2]! : NaN }

/** Lê entregas de um ficheiro que pode ter qualquer coisa. As linhas com erro ficam de fora e são explicadas. */
export function lerEntregas(texto: string): { entregas: Entrega[]; erros: string[] } {
  const [cab, ...linhas] = celulas(texto)
  const nomes = (cab ?? []).map((x) => x.trim().toLowerCase())
  const faltam = COLUNAS.filter((c) => !nomes.includes(c))
  if (faltam.length) return { entregas: [], erros: [`Faltam colunas no ficheiro: ${faltam.join(', ')}.`] }
  const erros: string[] = [], entregas: Entrega[] = [], ids = new Set<string>()
  if (linhas.length > LIMITES.entregas) erros.push(`O ficheiro tem ${linhas.length} entregas; só são lidas as primeiras ${LIMITES.entregas}.`)
  linhas.slice(0, LIMITES.entregas).forEach((l, k) => {
    const v = (c: (typeof COLUNAS)[number]) => (l[nomes.indexOf(c)] ?? '').trim().slice(0, 80)
    const e: Entrega = { id: v('id'), destinatario: v('destinatario') || 'Sem nome', localidade: v('localidade'), lat: numero(v('latitude')), lng: numero(v('longitude')), peso: numero(v('peso_kg')), descarga: numero(v('descarga_min')), abre: minutos(v('abre')), fecha: minutos(v('fecha')) }
    const mal = !e.id ? 'falta o id'
      : ids.has(e.id) ? `o id ${e.id} está repetido`
      : !e.localidade ? 'falta a localidade'
      : !(e.lat > 36.8 && e.lat < 42.3 && e.lng > -9.7 && e.lng < -6) ? 'as coordenadas não são de Portugal continental'
      : !(e.peso > 0 && e.peso <= 20_000) ? 'o peso não é válido'
      : !(e.descarga >= 0 && e.descarga <= 480) ? 'o tempo de descarga não é válido'
      : !(e.abre <= e.fecha) ? 'o horário não é válido (use 09:00)' : null
    if (mal) erros.push(`Linha ${k + 2}: ${mal}.`)
    else { ids.add(e.id); entregas.push(e) }
  })
  if (!linhas.length) erros.push('O ficheiro não tem entregas.')
  return { entregas, erros }
}

/** Uma célula que comece por =, +, - ou @ seria lida como fórmula pelo Excel. Números negativos ficam como estão. */
export const celula = (v: string | number) => {
  const s = typeof v === 'number' ? String(v).replace('.', ',') : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
const juntar = (l: (string | number)[][]) => '\ufeff' + l.map((x) => x.map(celula).join(';')).join('\r\n') + '\r\n'

export const entregasCsv = (e: Entrega[]) => juntar([[...COLUNAS], ...e.map((x) => [x.id, x.destinatario, x.localidade, x.lat, x.lng, x.peso, x.descarga, horas(x.abre), horas(x.fecha)])])
export function planoCsv(pr: Problema, p: Plano): string {
  return juntar([
    ['Carrinha', 'Paragem', 'Id', 'Destinatário', 'Localidade', 'Chegada', 'Início da descarga', 'Saída', 'Aceita de', 'Aceita até', 'Peso (kg)', 'Km estimados'],
    ...p.percursos.flatMap((c) => c.paragens.map((s, k) => { const e = pr.entregas[s.entrega]!; return [pr.carrinhas[c.carrinha]!.nome, k + 1, e.id, e.destinatario, e.localidade, horas(s.chegada), horas(s.inicio), horas(s.saida), horas(e.abre), horas(e.fecha), e.peso, s.km] })),
    ...p.porColocar.map((i) => { const e = pr.entregas[i]!; return ['Por colocar', '', e.id, e.destinatario, e.localidade, '', '', '', horas(e.abre), horas(e.fecha), e.peso, ''] }),
  ])
}
