import { useEffect, useRef, useState, type PointerEvent as EventoPonteiro, type RefObject } from 'react'
import type { Coluna } from '../../lib/api'
import { alvoEm, type Posicao } from './movimento'

export interface Arrasto { id: string; pos: Posicao; largura: number }
const LIMIAR = 6
const BORDA = 70

/** Lugar sob o ponteiro. Fora de qualquer coluna, vale a mais próxima. */
function posicaoSob(raiz: HTMLElement, x: number, y: number, id: string): Posicao {
  const distancia = (r: DOMRect) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
  const colunas = [...raiz.querySelectorAll<HTMLElement>('[data-coluna]')]
  const perto = colunas.reduce((a, b) => (distancia(b.getBoundingClientRect()) < distancia(a.getBoundingClientRect()) ? b : a))
  const caixas = [...perto.querySelectorAll<HTMLElement>('[data-id]')].filter((e) => e.dataset.id !== id).map((e) => {
    const r = e.getBoundingClientRect()
    return { id: e.dataset.id!, meio: r.top + r.height / 2 }
  })
  return { coluna: perto.dataset.coluna as Coluna, antesDe: alvoEm(y, caixas) }
}

/**
 * Arrastar com Pointer Events. No toque só a alça inicia (ela tem touch-action: none),
 * então o dedo no resto da tira rola a página normalmente. No mouse, a tira toda serve.
 */
export function usarArrasto(raiz: RefObject<HTMLElement | null>, aoComecar: () => void, aoSoltar: (id: string, pos: Posicao) => void) {
  const [arrasto, setArrasto] = useState<Arrasto | null>(null)
  const fantasma = useRef<HTMLDivElement>(null)
  const parar = useRef<(() => void) | null>(null)
  useEffect(() => () => parar.current?.(), [])

  const aoApertar = (e: EventoPonteiro<HTMLElement>) => {
    const alvo = e.target as HTMLElement
    const tira = alvo.closest<HTMLElement>('[data-id]')
    if (!tira || !e.isPrimary || e.button !== 0 || alvo.closest('.qd-passos')) return
    if (e.pointerType !== 'mouse' && !alvo.closest('.qd-alca')) return
    parar.current?.()

    const id = tira.dataset.id!
    const caixa = tira.getBoundingClientRect()
    const inicio = { x: e.clientX, y: e.clientY }
    const ponto = { ...inicio }
    let atual: Arrasto | null = null
    let quadro = 0

    const atualizar = () => {
      const pos = posicaoSob(raiz.current!, ponto.x, ponto.y, id)
      if (!atual || pos.coluna !== atual.pos.coluna || pos.antesDe !== atual.pos.antesDe) {
        atual = { id, pos, largura: caixa.width }
        setArrasto(atual)
      }
    }
    const animar = () => {
      const falta = ponto.y < BORDA ? ponto.y - BORDA : Math.max(0, ponto.y - (innerHeight - BORDA))
      if (falta) { scrollBy({ top: falta / 5, behavior: 'instant' }); atualizar() }
      if (fantasma.current) fantasma.current.style.transform = `translate(${caixa.left + ponto.x - inicio.x}px, ${caixa.top + ponto.y - inicio.y}px)`
      quadro = requestAnimationFrame(animar)
    }
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      ponto.x = ev.clientX
      ponto.y = ev.clientY
      if (!atual) {
        if (Math.hypot(ponto.x - inicio.x, ponto.y - inicio.y) < LIMIAR) return
        aoComecar()
        quadro = requestAnimationFrame(animar)
      }
      atualizar()
    }
    const terminar = (soltar: boolean) => {
      controle.abort()
      cancelAnimationFrame(quadro)
      parar.current = null
      if (!atual) return
      // O clique que o navegador gera ao soltar não deve abrir a tarefa.
      const engolir = (ev: Event) => { ev.preventDefault(); ev.stopPropagation() }
      addEventListener('click', engolir, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', engolir, { capture: true }), 0)
      setArrasto(null)
      if (soltar) aoSoltar(id, atual.pos)
    }
    const controle = new AbortController()
    const { signal } = controle
    window.addEventListener('pointermove', mover, { signal })
    window.addEventListener('pointerup', (ev) => { if (ev.pointerId === e.pointerId) terminar(true) }, { signal })
    window.addEventListener('pointercancel', (ev) => { if (ev.pointerId === e.pointerId) terminar(false) }, { signal })
    window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && atual) { ev.preventDefault(); terminar(false) } }, { signal })
    window.addEventListener('blur', () => terminar(false), { signal })
    parar.current = () => terminar(false)
  }

  return { arrasto, fantasma, aoApertar }
}
