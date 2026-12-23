import iniciar, { type Highs } from 'highs'
import wasm from 'highs/runtime?url'
import { otimizar, type Progresso, type Resultado } from './otimizador'
import type { Escala, Problema } from './tipos'

export interface Pedido { problema: Problema; escala: Escala; fixos: string[]; limite: number }
export type Resposta = ({ tipo: 'progresso' } & Progresso) | { tipo: 'fim'; resultado: Resultado | null } | { tipo: 'erro'; texto: string }

let motor: Promise<Highs> | undefined
const responder = (r: Resposta) => postMessage(r)

onmessage = async ({ data }: MessageEvent<Pedido>) => {
  try {
    const highs = await (motor ??= iniciar({ locateFile: () => wasm }))
    responder({ tipo: 'fim', resultado: otimizar(highs, data.problema, data.escala, new Set(data.fixos), data.limite, (p) => responder({ tipo: 'progresso', ...p })) })
  } catch (e) {
    motor = undefined
    responder({ tipo: 'erro', texto: e instanceof Error ? e.message : String(e) })
  }
}
