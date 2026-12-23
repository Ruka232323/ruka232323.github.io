import type { Encomenda } from './encomendas'
import { MINIMO_SEMANAS } from './validacao'
import { segunda, semanasEntre, somarSemanas, type Artigo, type Dados } from './tipos'

export const MAX_BYTES = 8e6
const MAX_ARTIGOS = 200, MAX_SEMANAS = 520

/** Uma célula que começa por estes caracteres pode ser executada como fórmula pelo Excel. */
export const celula = (v: string | number) => {
  const t = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}
const juntar = (l: (string | number)[][]) => `\uFEFF${l.map((x) => x.map(celula).join(';')).join('\r\n')}\r\n`
const CAB = ['artigo', 'descricao', 'semana', 'quantidade', 'custo', 'stock', 'encomendado', 'prazo_dias', 'minimo', 'multiplo', 'fornecedor']

export const exportarVendas = (d: Dados) => juntar([CAB, ...d.artigos.flatMap((a) => a.vendas.map((v, i) => [a.id, a.nome, somarSemanas(d.inicio, i), v, a.custo, a.stock, a.encomendado, String(a.prazoDias), a.minimo, a.multiplo, d.fornecedores.find((f) => f.id === a.fornecedor)?.nome ?? '']))])
export const exportarEncomenda = (e: Encomenda[]) => juntar([['Fornecedor', 'Artigo', 'Descrição', 'Quantidade', 'Custo unitário', 'Valor'], ...e.flatMap((x) => x.linhas.filter((l) => l.quantidade > 0).map((l) => [x.fornecedor.nome, l.artigo.id, l.artigo.nome, l.quantidade, l.artigo.custo, l.valor]))])

export function lerLinhas(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, ''), topo = t.slice(0, t.search(/[\r\n]|$/))
  const sep = [';', '\t', ','].reduce((a, b) => topo.split(b).length > topo.split(a).length ? b : a)
  const linhas: string[][] = []
  let campo = '', linha: string[] = [], aspas = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!
    if (aspas) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++ } else aspas = false } else campo += c } else if (c === '"' && !campo) aspas = true
    else if (c === sep) { linha.push(campo); campo = '' } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; linha.push(campo); if (linha.some((x) => x.trim())) linhas.push(linha); linha = []; campo = '' } else campo += c
  }
  linha.push(campo)
  if (linha.some((x) => x.trim())) linhas.push(linha)
  return linhas
}
const simples = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\W+/g, '_')
/** Aceita 1234,5 e 1.234,5 e 1234.5. */
export function lerNumero(s: string): number {
  const t = s.trim().replace(/[\s\u00a0€]/g, '')
  if (!t) return NaN
  return Number(t.includes(',') ? t.replaceAll('.', '').replace(',', '.') : t)
}
function lerData(s: string): string | null {
  const m = s.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) ?? s.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (!m) return null
  const [a, b, c] = m[1]!.length === 4 ? [m[1]!, m[2]!, m[3]!] : [m[3]!, m[2]!, m[1]!]
  const iso = `${a}-${b.padStart(2, '0')}-${c.padStart(2, '0')}`, t = Date.parse(`${iso}T00:00:00Z`)
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== iso ? null : iso
}

export interface Importacao { dados: Dados | null; avisos: string[]; erro?: string }
/** Vendas em linhas (artigo, data, quantidade). Soma por semana; semanas sem linhas contam como zero vendas. */
export function importar(texto: string): Importacao {
  const linhas = lerLinhas(texto), avisos: string[] = []
  const falha = (erro: string): Importacao => ({ dados: null, avisos, erro })
  if (linhas.length < 2) return falha('O ficheiro está vazio.')
  const cab = linhas[0]!.map(simples)
  const col = (...n: string[]) => cab.findIndex((c) => n.includes(c))
  const cs = { artigo: col('artigo', 'codigo', 'referencia', 'sku'), data: col('semana', 'data', 'dia'), q: col('quantidade', 'qtd', 'vendas', 'unidades') }
  if (cs.artigo < 0 || cs.data < 0 || cs.q < 0) return falha('Faltam colunas. São precisas pelo menos: artigo, semana e quantidade.')
  const op = { nome: col('descricao', 'nome', 'designacao'), custo: col('custo', 'preco_de_custo'), stock: col('stock', 'existencia'), encomendado: col('encomendado'), prazo: col('prazo_dias', 'prazo'), minimo: col('minimo'), multiplo: col('multiplo'), fornecedor: col('fornecedor') }
  const grupos = new Map<string, { semanas: Map<string, number>; linha: string[] }>()
  let ignoradas = 0, de = '9999', ate = '0000'
  for (const l of linhas.slice(1)) {
    const id = (l[cs.artigo] ?? '').trim().slice(0, 40), d = lerData(l[cs.data] ?? ''), q = lerNumero(l[cs.q] ?? '')
    if (!id || !d || !Number.isFinite(q) || Math.abs(q) > 1e7) { ignoradas++; continue }
    const s = segunda(d)
    if (s < de) de = s
    if (s > ate) ate = s
    if (!grupos.has(id)) { if (grupos.size >= MAX_ARTIGOS) return falha(`O limite é de ${MAX_ARTIGOS} artigos por ficheiro.`); grupos.set(id, { semanas: new Map(), linha: l }) }
    const g = grupos.get(id)!
    g.semanas.set(s, (g.semanas.get(s) ?? 0) + q)
    g.linha = l
  }
  if (!grupos.size) return falha('Nenhuma linha tem artigo, data e quantidade legíveis.')
  const n = semanasEntre(de, ate) + 1
  if (n < MINIMO_SEMANAS) return falha(`O ficheiro tem ${n} semanas. São precisas pelo menos ${MINIMO_SEMANAS} para testar as previsões.`)
  if (n > MAX_SEMANAS) return falha('As datas cobrem mais de dez anos. Confirme o formato da data.')
  if (ignoradas) avisos.push(`${ignoradas} ${ignoradas === 1 ? 'linha ignorada' : 'linhas ignoradas'} por falta de artigo, data ou quantidade.`)
  let devolucoes = 0
  const nomes = new Map<string, string>()
  const artigos: Artigo[] = [...grupos].map(([id, g]) => {
    const vendas = Array.from({ length: n }, (_, i) => { const v = g.semanas.get(somarSemanas(de, i)) ?? 0; if (v < 0) devolucoes++; return Math.max(0, v) })
    const num = (c: number, omissao: number, min: number, max: number) => { const v = c < 0 ? NaN : lerNumero(g.linha[c] ?? ''); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : omissao }
    const forn = (op.fornecedor < 0 ? '' : g.linha[op.fornecedor] ?? '').trim().slice(0, 60) || 'Sem fornecedor'
    nomes.set(simples(forn), forn)
    return { id, nome: (op.nome < 0 ? '' : g.linha[op.nome] ?? '').trim().slice(0, 80) || id, fornecedor: simples(forn), vendas, custo: num(op.custo, 1, 0.01, 1e6), stock: num(op.stock, 0, 0, 1e7), encomendado: num(op.encomendado, 0, 0, 1e7), prazoDias: Math.round(num(op.prazo, 14, 1, 84)), minimo: num(op.minimo, 1, 1, 1e6), multiplo: num(op.multiplo, 1, 1, 1e6) }
  })
  if (devolucoes) avisos.push(`${devolucoes} semanas com saldo negativo (devoluções) contam como zero.`)
  for (const [c, t] of [[op.stock, 'stock (assumido zero)'], [op.custo, 'custo (assumido 1 €)'], [op.prazo, 'prazo_dias (assumidos 14 dias)']] as const) if (c < 0) avisos.push(`Falta a coluna ${t}.`)
  return { dados: { inicio: de, artigos, fornecedores: [...nomes].map(([id, nome]) => ({ id, nome, minimo: 0 })) }, avisos }
}
