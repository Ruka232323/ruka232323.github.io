import { gerar, pintar, type Ajustes, type Camada } from './mundo'

export interface Pedido { id: number; ajustes: Ajustes; camada: Camada }
/** Prévia pequena, enviada antes para a tela responder logo. */
export interface Rascunho { id: number; rascunho: true; px: Uint8ClampedArray<ArrayBuffer>; largura: number; altura: number }
export type Resposta = { id: number; ms: number; px: Uint8ClampedArray<ArrayBuffer>; altitude: Float32Array; bioma: Uint8Array; fluxo: Float32Array; limiarRio: number; largura: number; altura: number }

const escopo = self as unknown as DedicatedWorkerGlobalScope
let ultimo: { chave: string; mundo: ReturnType<typeof gerar> } | undefined

escopo.onmessage = ({ data }: MessageEvent<Pedido>) => {
  const t0 = performance.now()
  // Trocar só a camada não refaz o mundo.
  const chave = JSON.stringify(data.ajustes)
  if (ultimo?.chave !== chave) {
    // As coordenadas do ruído são relativas ao mapa: a prévia mostra os mesmos continentes.
    const largura = Math.round(data.ajustes.largura / 4)
    const altura = Math.round(data.ajustes.altura / 4)
    const px = pintar(gerar({ ...data.ajustes, largura, altura }), data.camada)
    escopo.postMessage({ id: data.id, rascunho: true, px, largura, altura } satisfies Rascunho, [px.buffer])
    ultimo = { chave, mundo: gerar(data.ajustes) }
  }
  const m = ultimo.mundo
  const px = pintar(m, data.camada)
  const r: Resposta = { id: data.id, ms: performance.now() - t0, px, altitude: m.altitude, bioma: m.bioma, fluxo: m.fluxo, limiarRio: m.limiarRio, largura: m.largura, altura: m.altura }
  escopo.postMessage(r, [px.buffer])
}
