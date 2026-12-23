import type { Caixa } from './terreno'

export type Lado = 'dir' | 'esq' | 'cima' | 'baixo'
const LADOS: Lado[] = ['dir', 'esq', 'cima', 'baixo']
const TOQUE = 44, RAIO = 12

const cruza = (a: Caixa, b: Caixa) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
function caixa(p: { x: number; y: number; w: number; h: number }, lado: Lado): Caixa {
  const { x, y, w, h } = p
  if (lado === 'dir') return { x: x + RAIO, y: y - h / 2, w, h }
  if (lado === 'esq') return { x: x - RAIO - w, y: y - h / 2, w, h }
  return { x: x - w / 2, y: lado === 'cima' ? y - RAIO - h : y + RAIO, w, h }
}

/** Escolhe um lado para cada rótulo sem sobrepor rótulos, pontos ou bordas. Prefere manter o lado atual. */
export function posicionar(pts: { x: number; y: number; w: number; h: number }[], limites: Caixa, atual: Lado[]): Lado[] {
  const toques = pts.map((p) => ({ x: p.x - TOQUE / 2, y: p.y - TOQUE / 2, w: TOQUE, h: TOQUE }))
  let melhor = Infinity
  let escolha: Lado[] = pts.map((_, i) => atual[i] ?? 'dir')
  const usados: Caixa[] = [], lados: Lado[] = []
  const tentar = (i: number, custo: number) => {
    if (custo >= melhor) return
    if (i === pts.length) { melhor = custo; escolha = [...lados]; return }
    for (const lado of LADOS) {
      const c = caixa(pts[i]!, lado)
      let soma = custo + LADOS.indexOf(lado) + (atual[i] === lado ? 0 : 1.5)
      if (c.x < limites.x || c.y < limites.y || c.x + c.w > limites.x + limites.w || c.y + c.h > limites.y + limites.h) soma += 100
      for (let k = 0; k < toques.length; k++) if (k !== i && cruza(c, toques[k]!)) soma += 60
      for (const u of usados) if (cruza(c, u)) soma += 80
      usados.push(c); lados.push(lado)
      tentar(i + 1, soma)
      usados.pop(); lados.pop()
    }
  }
  tentar(0, 0)
  return escolha
}
