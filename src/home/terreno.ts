import { projetos, type Projeto } from '../data/projetos'

/* Relevo e projeção do mapa, sem depender de three.js: o mesmo cálculo posiciona
   os links antes de o 3D carregar e desenha o mapa estático quando não há WebGL. */

function sorteio(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
function ruido(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const a = sorteio(ix, iy), b = sorteio(ix + 1, iy), c = sorteio(ix, iy + 1), d = sorteio(ix + 1, iy + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
/** Ruído em camadas, de 0 a 1. */
export function camadas(x: number, y: number, n = 5) {
  let soma = 0, amp = 0.5, total = 0
  for (let i = 0; i < n; i++) {
    soma += amp * ruido(x, y); total += amp
    amp *= 0.5
    const nx = x * 1.6 - y * 1.2 + 11.3
    y = x * 1.2 + y * 1.6 + 5.7; x = nx
  }
  return soma / total
}
const monte = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2)

/** Altitude: 0 é o nível do mar, perto de 1 são os cumes. x cresce para leste, y para o sul. */
export function altitude(x: number, y: number) {
  const n = camadas(x * 3.1 + 4.2, y * 2.7 + 9.1)
  const costa = 0.3 + 0.07 * Math.sin(y * 6.2 + 0.8) + (camadas(y * 3 + 31, x * 1.5 + 8, 3) - 0.5) * 0.3
  const plataforma = Math.max(-0.75, Math.min(0.24, (x - costa) * 1.5))
  const crista = 1 - Math.abs(2 * camadas(x * 3.6 + 20, y * 3.4 + 3, 4) - 1)
  const serra = monte(x, y, 0.6, 0.1, 0.17, 0.2) + 0.95 * monte(x, y, 0.93, 0.28, 0.17, 0.2)
    + 0.5 * monte(x, y, 0.5, 0.86, 0.12, 0.14) + 0.75 * monte(x, y, 1.4, 0.7, 0.3, 0.4)
  const baia = 0.5 * monte(x, y, 1.08, 0.72, 0.2, 0.12) + 0.2 * monte(x, y, 0.4, 0.44, 0.16, 0.05)
  return plataforma + (n - 0.5) * 0.42 + serra * crista ** 2 * 0.75 - baia
}

/** Ordem da rota: um percurso que não cruza a si mesmo. */
export const rota: Projeto[] = (['relevo', 'cinzas', 'painel', 'api', 'quadro', 'compasso'] as const)
  .map((s) => projetos.find((p) => p.slug === s)!)

export const PIVO = [0.6, 0.54] as const
export const EXAGERO = 0.2
export const INCLINACAO = 0.76
export const DISTANCIA = 2.5
const sen = Math.sin(INCLINACAO), cos = Math.cos(INCLINACAO)

export interface Caixa { x: number; y: number; w: number; h: number }
export interface Vista { f: number; cx: number; cy: number; ex: number }

/** Ponto no espaço da câmera, dividido pela profundidade. */
function plano(x: number, y: number, alt: number, ex: number, giro: number): [number, number] {
  const X = (x - PIVO[0]) * ex, Z = y - PIVO[1], Y = Math.max(0, alt) * EXAGERO
  const c = Math.cos(giro), s = Math.sin(giro)
  const Zr = -X * s + Z * c
  const prof = DISTANCIA - (Y * sen + Zr * cos)
  return [(X * c + Z * s) / prof, (Y * cos - Zr * sen) / prof]
}
export function projetar(v: Vista, x: number, y: number, alt: number, giro = 0): [number, number] {
  const [a, b] = plano(x, y, alt, v.ex, giro)
  return [v.cx + v.f * a, v.cy - v.f * b]
}
/** Enquadra os seis pontos na região livre do mapa. */
export function enquadrar(r: Caixa): Vista {
  const pts = rota.map((p) => plano(p.mapa[0], p.mapa[1], altitude(...p.mapa), 1, 0))
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const ex = Math.max(0.95, Math.min(1.6, (r.w * (y1 - y0)) / (r.h * (x1 - x0))))
  const f = Math.min(r.w / ((x1 - x0) * ex), r.h / (y1 - y0))
  return { f, ex, cx: r.x + r.w / 2 - (f * ex * (x0 + x1)) / 2, cy: r.y + r.h / 2 + (f * (y0 + y1)) / 2 }
}

/** Contornos fechados de `campo >= nivel` (marching squares), em coordenadas da grade. */
export function contornos(campo: (i: number, j: number) => number, nx: number, ny: number, nivel: number) {
  const val = new Float32Array((nx + 2) * (ny + 2)).fill(-9)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[(j + 1) * (nx + 2) + i + 1] = campo(i, j)
  const L = nx + 2
  const V = (i: number, j: number) => val[j * L + i]!
  const prox = new Map<number, [number, [number, number]][]>()
  // arestas: horizontal (i,j)->(i+1,j) = 2k; vertical (i,j)->(i,j+1) = 2k+1
  const ponto = (i: number, j: number, vert: boolean): [number, [number, number]] => {
    const a = V(i, j), b = vert ? V(i, j + 1) : V(i + 1, j)
    let t = (nivel - a) / (b - a)
    if (a === -9) t = 1
    if (b === -9) t = 0
    return [2 * (j * L + i) + (vert ? 1 : 0), vert ? [i - 1, j - 1 + t] : [i - 1 + t, j - 1]]
  }
  for (let j = 0; j < ny + 1; j++) for (let i = 0; i < nx + 1; i++) {
    const a = V(i, j) >= nivel, b = V(i + 1, j) >= nivel, c = V(i + 1, j + 1) >= nivel, d = V(i, j + 1) >= nivel
    const cruz: { p: [number, [number, number]]; entra: boolean }[] = []
    if (a !== b) cruz.push({ p: ponto(i, j, false), entra: b })
    if (b !== c) cruz.push({ p: ponto(i + 1, j, true), entra: c })
    if (c !== d) cruz.push({ p: ponto(i, j + 1, false), entra: d })
    if (d !== a) cruz.push({ p: ponto(i, j, true), entra: a })
    for (let k = 0; k < cruz.length; k++) {
      const x = cruz[k]!, y = cruz[(k + 1) % cruz.length]!
      if (x.entra) prox.set(x.p[0], [...(prox.get(x.p[0]) ?? []), y.p])
    }
  }
  const aneis: [number, number][][] = []
  for (const inicio of prox.keys()) {
    let k = inicio
    const anel: [number, number][] = []
    for (;;) {
      const saida = prox.get(k)?.pop()
      if (!saida) break
      anel.push(saida[1]); k = saida[0]
    }
    if (anel.length > 2) aneis.push(anel)
  }
  return aneis
}
export const caminho = (aneis: [number, number][][]) =>
  aneis.map((a) => 'M' + a.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z').join('')

/** Tinta de cada faixa de altitude, a mesma no 3D e no mapa estático. */
export const FAIXAS: [number, string][] = [
  [-0.4, '#dfebf0'], [-0.25, '#cfe3eb'], [-0.12, '#b5d6e2'], [-0.03, '#9dcadb'],
  [0, '#b9d2a8'], [0.12, '#cbd9a6'], [0.24, '#ead9a0'], [0.36, '#dfc184'], [0.48, '#c79a63'], [0.62, '#b28252'],
]
