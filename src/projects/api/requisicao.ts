import type { Documento, Esquema, Operacao } from '../../../server/openapi'
import type { Idioma } from '../../lib/i18n'

export interface OperacaoListada { metodo: string; caminho: string; op: Operacao }
export interface Requisicao { url: string; cabecalhos: Record<string, string>; corpo: string | undefined }

export const listarOperacoes = (doc: Documento): OperacaoListada[] =>
  Object.entries(doc.paths).flatMap(([caminho, item]) =>
    Object.entries(item).map(([metodo, op]) => ({ metodo: metodo.toUpperCase(), caminho: doc.servers[0]!.url + caminho, op })))

const nomeRef = (e: Esquema) => e.$ref?.split('/').pop()
export const resolver = (doc: Documento, e: Esquema): Esquema => (e.$ref ? doc.components.schemas[nomeRef(e)!]! : e)

export function montarRequisicao({ caminho, op }: OperacaoListada, valores: Record<string, string>, corpo: string, idioma: Idioma): Requisicao {
  let url = caminho
  const consulta = new URLSearchParams()
  const cabecalhos: Record<string, string> = { 'Accept-Language': idioma }
  for (const p of op.parameters ?? []) {
    const v = valores[p.name]?.trim() ?? ''
    if (p.in === 'path') url = url.replace(`{${p.name}}`, encodeURIComponent(v))
    else if (!v) continue
    else if (p.in === 'query') consulta.set(p.name, v)
    else cabecalhos[p.name] = v
  }
  if (consulta.size) url += `?${consulta}`
  if (op.requestBody) cabecalhos['Content-Type'] = 'application/json'
  return { url, cabecalhos, corpo: op.requestBody ? corpo : undefined }
}

const nomes: Record<string, Record<Idioma, string>> = {
  string: { pt: 'texto', en: 'text' }, number: { pt: 'número', en: 'number' }, integer: { pt: 'inteiro', en: 'integer' },
  object: { pt: 'objeto', en: 'object' }, array: { pt: 'lista', en: 'list' }, null: { pt: 'null', en: 'null' },
}
const formatos: Record<string, Record<Idioma, string>> = { uuid: { pt: 'UUID', en: 'UUID' }, 'date-time': { pt: 'data e hora ISO 8601', en: 'ISO 8601 date and time' } }
/** Limites que o conversor preenche só para dizer "inteiro seguro" não ajudam ninguém. */
const util = (n: number | undefined) => (n !== undefined && Math.abs(n) < Number.MAX_SAFE_INTEGER ? n : undefined)

export function descreverTipo(e: Esquema, idioma: Idioma): string {
  const en = idioma === 'en'
  const n = (x: number) => (Math.abs(x) >= 1e6 ? x.toLocaleString(en ? 'en-US' : 'pt-BR') : String(x))
  const ou = en ? ' or ' : ' ou '
  const faixa = (min: number | undefined, max: number | undefined, unidade: string) => {
    if (max !== undefined) return min ? (en ? `, ${n(min)} to ${n(max)}${unidade}` : `, de ${n(min)} a ${n(max)}${unidade}`) : en ? `, up to ${max}${unidade}` : `, até ${max}${unidade}`
    return min !== undefined ? (en ? `, at least ${min}${unidade}` : `, no mínimo ${min}${unidade}`) : ''
  }
  let texto: string
  if (e.$ref) texto = nomeRef(e)!
  else if (e.enum) texto = `${e.enum.slice(0, -1).join(', ')}${ou}${e.enum.at(-1)}`
  else if (e.const !== undefined) texto = JSON.stringify(e.const)
  else if (e.items) texto = (en ? 'list of ' : 'lista de ') + descreverTipo(e.items, idioma)
  else if (e.format && formatos[e.format]) texto = formatos[e.format]![idioma]
  else {
    texto = [e.type ?? 'object'].flat().map((t) => nomes[t]?.[idioma] ?? t).join(ou)
    texto += e.maxLength !== undefined ? faixa(e.minLength, e.maxLength, en ? ' characters' : ' caracteres') : faixa(util(e.minimum), util(e.maximum), '')
  }
  if (e.default !== undefined) texto += en ? `, ${JSON.stringify(e.default)} by default` : `, ${JSON.stringify(e.default)} por padrão`
  return texto
}

const aspas = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`
export const comoCurl = (metodo: string, origem: string, r: Requisicao) => [
  `curl ${metodo === 'GET' ? '' : `-X ${metodo} `}${aspas(origem + r.url)}`,
  ...Object.entries(r.cabecalhos).map(([k, v]) => `-H ${aspas(`${k}: ${v}`)}`),
  ...(r.corpo === undefined ? [] : [`-d ${aspas(r.corpo)}`]),
].join(' \\\n  ')

export interface Parte { tipo: 'chave' | 'texto' | 'valor' | 'resto'; texto: string }
export function pintar(json: string): Parte[] {
  const partes: Parte[] = []
  let fim = 0
  for (const m of json.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|\b(?:true|false|null)\b/gi)) {
    if (m.index > fim) partes.push({ tipo: 'resto', texto: json.slice(fim, m.index) })
    partes.push({ tipo: m[1] ? (m[2] ? 'chave' : 'texto') : 'valor', texto: m[1] ?? m[0] })
    if (m[2]) partes.push({ tipo: 'resto', texto: m[2] })
    fim = m.index + m[0].length
  }
  if (fim < json.length) partes.push({ tipo: 'resto', texto: json.slice(fim) })
  return partes
}
