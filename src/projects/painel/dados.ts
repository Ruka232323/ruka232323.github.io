/** Acesso às fontes públicas. Toda resposta passa por um esquema antes de ser usada. */
import { z } from 'zod'

export const MOEDAS = ['USD', 'EUR', 'BRL', 'GBP', 'JPY', 'ARS'] as const
export type Moeda = (typeof MOEDAS)[number]

const Data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const Cotacoes = z.array(z.object({ date: Data, base: z.string(), quote: z.string(), rate: z.number().positive() })).min(1)
const Cidades = z.object({
  results: z.array(z.object({ id: z.number(), name: z.string(), latitude: z.number(), longitude: z.number(), country: z.string().optional(), admin1: z.string().optional() })).default([]),
})
const Tempo = z.object({
  current: z.object({ time: z.string(), temperature_2m: z.number(), apparent_temperature: z.number(), relative_humidity_2m: z.number(), wind_speed_10m: z.number(), weather_code: z.number() }),
  daily: z.object({
    time: z.array(Data), temperature_2m_max: z.array(z.number()), temperature_2m_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()), weather_code: z.array(z.number()),
  }),
}).refine(({ daily: d }) => [d.temperature_2m_max, d.temperature_2m_min, d.precipitation_probability_max, d.weather_code].every((l) => l.length === d.time.length), 'listas diárias com tamanhos diferentes')

export interface Ponto { data: string; valor: number }
export type Cidade = z.infer<typeof Cidades>['results'][number]
export type Previsao = z.infer<typeof Tempo>
/** `salvoEm` só existe quando a fonte falhou e os dados vieram da última leitura guardada. */
export interface Leitura<T> { dados: T; salvoEm?: string }

interface Armazem { getItem(k: string): string | null; setItem(k: string, v: string): void }

export async function buscar<S extends z.ZodType>(url: string, esquema: S, opcoes: { sinal?: AbortSignal; armazem?: Armazem; fetch?: typeof fetch; agora?: () => Date } = {}): Promise<Leitura<z.output<S>>> {
  const armazem = opcoes.armazem ?? globalThis.localStorage
  const chave = `painel:${url.replace(/&from=[\d-]+/, '')}`
  try {
    const limite = AbortSignal.timeout(10_000)
    const r = await (opcoes.fetch ?? fetch)(url, { signal: opcoes.sinal ? AbortSignal.any([opcoes.sinal, limite]) : limite })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const bruto: unknown = await r.json()
    const dados = esquema.parse(bruto)
    try { armazem?.setItem(chave, JSON.stringify({ em: (opcoes.agora?.() ?? new Date()).toISOString(), bruto })) } catch { /* cota cheia ou bloqueada: segue sem guardar */ }
    return { dados }
  } catch (erro) {
    if (opcoes.sinal?.aborted) throw erro
    try {
      const guardado = z.object({ em: z.iso.datetime(), bruto: z.unknown() }).parse(JSON.parse(armazem?.getItem(chave) ?? 'null'))
      return { dados: esquema.parse(guardado.bruto), salvoEm: guardado.em }
    } catch { throw erro }
  }
}

export async function cambio(de: Moeda, para: Moeda, dias: number, sinal?: AbortSignal): Promise<Leitura<Ponto[]>> {
  const inicio = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10)
  const r = await buscar(`https://api.frankfurter.dev/v2/rates?base=${de}&quotes=${para}&from=${inicio}`, Cotacoes, { sinal })
  const pontos = r.dados.filter((x) => x.quote === para && x.date >= inicio).map((x) => ({ data: x.date, valor: x.rate })).sort((a, b) => a.data.localeCompare(b.data))
  if (!pontos.length) throw new Error('sem cotações no período')
  return { ...r, dados: pontos }
}
export const cidades = (nome: string, idioma: string, sinal?: AbortSignal) =>
  buscar(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: nome, count: '6', language: idioma })}`, Cidades, { sinal }).then((r) => r.dados.results)
export const previsao = (lat: number, lon: number, sinal?: AbortSignal) =>
  buscar(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=7`, Tempo, { sinal })

/** Marcas redondas para um eixo que contém [min, max]. */
export function marcas(min: number, max: number, alvo = 4): number[] {
  if (min === max) { const f = Math.abs(min) * 0.01 || 1; min -= f; max += f }
  const bruto = (max - min) / alvo
  const mag = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= bruto)!
  const lista: number[] = []
  const ini = Math.floor(min / passo + 1e-9)
  const fim = Math.ceil(max / passo - 1e-9)
  for (let k = ini; k <= fim; k++) lista.push(Number((k * passo).toPrecision(12)))
  return lista
}

export function condicao(codigo: number): { pt: string; en: string } {
  if (codigo === 0) return { pt: 'Céu limpo', en: 'Clear sky' }
  if (codigo <= 2) return { pt: 'Poucas nuvens', en: 'Partly cloudy' }
  if (codigo === 3) return { pt: 'Nublado', en: 'Overcast' }
  if (codigo <= 48) return { pt: 'Nevoeiro', en: 'Fog' }
  if (codigo <= 57) return { pt: 'Garoa', en: 'Drizzle' }
  if (codigo <= 67) return { pt: 'Chuva', en: 'Rain' }
  if (codigo <= 77) return { pt: 'Neve', en: 'Snow' }
  if (codigo <= 82) return { pt: 'Pancadas de chuva', en: 'Rain showers' }
  if (codigo <= 86) return { pt: 'Pancadas de neve', en: 'Snow showers' }
  return { pt: 'Trovoadas', en: 'Thunderstorms' }
}
