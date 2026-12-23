import { simular, type Plano, type Simulacao } from './politica'
import { analisar, indexar, type Analise } from './validacao'
import type { Artigo, Evento } from './tipos'

export type Pedido =
  | { tipo: 'analisar'; ronda: number; inicio: string; artigos: Artigo[]; eventos: Evento[] }
  | { tipo: 'simular'; ronda: number; artigo: Artigo; analise: Analise; plano: Plano }
export type Resposta =
  | { tipo: 'analise'; ronda: number; analise: Analise }
  | { tipo: 'fim'; ronda: number }
  | { tipo: 'simulacao'; ronda: number; resultado: Simulacao }
  | { tipo: 'erro'; ronda: number; texto: string }

const responder = (r: Resposta) => (self as unknown as Worker).postMessage(r)
let ronda = 0
self.onmessage = async ({ data: p }: MessageEvent<Pedido>) => {
  try {
    if (p.tipo === 'simular') return responder({ tipo: 'simulacao', ronda: p.ronda, resultado: simular(p.artigo, p.analise, p.plano) })
    if (p.artigos.length > 1) ronda = p.ronda
    for (const a of p.artigos) {
      responder({ tipo: 'analise', ronda: p.ronda, analise: analisar(a, indexar(p.eventos, a.id, p.inicio)) })
      // Deixa entrar outros pedidos entre artigos: uma simulação ou um ficheiro novo não esperam pelo fim da lista.
      await new Promise((ok) => setTimeout(ok))
      if (p.artigos.length > 1 && ronda !== p.ronda) return
    }
    responder({ tipo: 'fim', ronda: p.ronda })
  } catch (e) { responder({ tipo: 'erro', ronda: p.ronda, texto: (e as Error).message }) }
}
