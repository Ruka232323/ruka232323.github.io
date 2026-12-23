import type { Pedido, Respostas } from './protocolo'

let trabalhador: Worker | null = null
let proximo = 1
const espera = new Map<number, { certo: (v: never) => void; errado: (e: Error) => void }>()

/** Envia um pedido ao Worker e devolve a resposta com o tipo certo. */
export function pedir<T extends Pedido['tipo']>(pedido: Extract<Pedido, { tipo: T }>): Promise<Respostas[T]> {
  if (!trabalhador) {
    trabalhador = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' })
    trabalhador.onmessage = (e: MessageEvent<{ id: number; resposta?: never; erro?: string }>) => {
      const p = espera.get(e.data.id)
      espera.delete(e.data.id)
      if (e.data.erro) p?.errado(new Error(e.data.erro)); else p?.certo(e.data.resposta as never)
    }
    trabalhador.onerror = () => {
      for (const p of espera.values()) p.errado(new Error('O tratamento do ficheiro parou. Tente de novo.'))
      espera.clear(); trabalhador?.terminate(); trabalhador = null
    }
  }
  const id = proximo++
  return new Promise((certo, errado) => { espera.set(id, { certo, errado }); trabalhador!.postMessage({ id, pedido }) })
}
