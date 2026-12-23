import { otimizar, type Opcoes, type Passo } from './otimizador'
import type { Problema } from './tipos'

export type Pedido = { tipo: 'comecar'; problema: Problema; opcoes: Opcoes } | { tipo: 'parar' }
export interface Resposta { passo: Passo; fim: boolean; segundos: number }

let parar = false
/** Devolve o controlo ao navegador para que a mensagem de parar possa chegar a meio do cálculo. */
const respirar = () => new Promise<void>((r) => setTimeout(r, 0))

onmessage = async ({ data }: MessageEvent<Pedido>) => {
  if (data.tipo === 'parar') { parar = true; return }
  parar = false
  const inicio = performance.now(), segundos = () => (performance.now() - inicio) / 1000
  const g = otimizar(data.problema, data.opcoes)
  let x = g.next(), passo = x.value, avisado = 0
  while (!x.done && !parar) {
    if (segundos() - avisado > 0.12) { avisado = segundos(); postMessage({ passo, fim: false, segundos: avisado } satisfies Resposta); await respirar() }
    x = g.next()
    passo = x.value
  }
  postMessage({ passo, fim: true, segundos: segundos() } satisfies Resposta)
}
