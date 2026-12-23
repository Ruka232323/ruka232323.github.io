/** Núcleo do Relevo: funções puras, sem DOM, usadas pelo worker e pelos testes. */

export interface Ajustes {
  semente: string
  largura: number
  altura: number
  /** Fração aproximada do mapa coberta por água, de 0 a 1. */
  mar: number
  /** Tamanho dos continentes: valores maiores geram massas de terra maiores. */
  escala: number
  /** Desvio de umidade, de -0.5 (seco) a 0.5 (úmido). */
  umidade: number
}

export const BIOMAS = ['oceano', 'costa', 'praia', 'deserto', 'campo', 'floresta', 'mata', 'taiga', 'tundra', 'rocha', 'neve'] as const
export type Bioma = (typeof BIOMAS)[number]

export interface Mundo {
  largura: number
  altura: number
  /** Altitude: negativa no mar, de 0 a 1 em terra. */
  altitude: Float32Array
  umidade: Float32Array
  /** Índice em BIOMAS. */
  bioma: Uint8Array
  /** Água acumulada rio acima, em número de células. */
  fluxo: Float32Array
  /** Célula seguinte rio abaixo, ou -1 na borda e no mar. */
  jusante: Int32Array
  /** Fluxo a partir do qual se desenha um rio. */
  limiarRio: number
}

/** xmur3: transforma texto em um inteiro de 32 bits. */
export function semear(texto: string): number {
  let h = 1779033703 ^ texto.length
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

/** mulberry32: gerador pseudoaleatório pequeno e determinístico. */
export function aleatorio(semente: number): () => number {
  let a = semente
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GRAD = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1]

/** Ruído simplex 2D, com saída aproximada entre -1 e 1. */
export function ruido2D(rnd: () => number): (x: number, y: number) => number {
  const p = new Uint8Array(512)
  const base = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[base[i], base[j]] = [base[j]!, base[i]!]
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255]!
  const F = (Math.sqrt(3) - 1) / 2
  const G = (3 - Math.sqrt(3)) / 6
  const canto = (x: number, y: number, h: number) => {
    const t = 0.5 - x * x - y * y
    if (t <= 0) return 0
    const g = (h & 7) * 2
    return t * t * t * t * (GRAD[g]! * x + GRAD[g + 1]! * y)
  }
  return (x, y) => {
    const s = (x + y) * F
    const i = Math.floor(x + s)
    const j = Math.floor(y + s)
    const u = (i + j) * G
    const x0 = x - i + u
    const y0 = y - j + u
    const a = x0 > y0 ? 1 : 0
    const b = 1 - a
    const ii = i & 255
    const jj = j & 255
    return 70 * (
      canto(x0, y0, p[ii + p[jj]!]!) +
      canto(x0 - a + G, y0 - b + G, p[ii + a + p[jj + b]!]!) +
      canto(x0 - 1 + 2 * G, y0 - 1 + 2 * G, p[ii + 1 + p[jj + 1]!]!)
    )
  }
}

function camadas(r: (x: number, y: number) => number, x: number, y: number, n: number): number {
  let soma = 0
  let amp = 1
  let total = 0
  for (let i = 0; i < n; i++) {
    soma += amp * r(x, y)
    total += amp
    amp *= 0.5
    x = x * 2 + 17.3
    y = y * 2 - 9.1
  }
  return soma / total
}

/** Fila de prioridade mínima sobre índices, com a altura como chave. */
class Fila {
  private ids: number[] = []
  private ks: number[] = []
  get tamanho() { return this.ids.length }
  por(id: number, k: number) {
    let i = this.ids.length
    while (i > 0) {
      const pai = (i - 1) >> 1
      if (this.ks[pai]! <= k) break
      this.ids[i] = this.ids[pai]!
      this.ks[i] = this.ks[pai]!
      i = pai
    }
    this.ids[i] = id
    this.ks[i] = k
  }
  tirar(): [number, number] {
    const id = this.ids[0]!
    const k = this.ks[0]!
    const uid = this.ids.pop()!
    const uk = this.ks.pop()!
    const n = this.ids.length
    if (n) {
      let i = 0
      for (;;) {
        let f = 2 * i + 1
        if (f >= n) break
        if (f + 1 < n && this.ks[f + 1]! < this.ks[f]!) f++
        if (this.ks[f]! >= uk) break
        this.ids[i] = this.ids[f]!
        this.ks[i] = this.ks[f]!
        i = f
      }
      this.ids[i] = uid
      this.ks[i] = uk
    }
    return [id, k]
  }
}

export function classificar(alt: number, umid: number, frio: number): Bioma {
  if (alt < -0.12) return 'oceano'
  if (alt < 0) return 'costa'
  if (alt < 0.018) return 'praia'
  if (alt > 0.78 || (alt > 0.55 && frio > 0.75)) return 'neve'
  if (alt > 0.58) return 'rocha'
  if (frio > 0.8) return 'tundra'
  if (frio > 0.62) return umid > 0.4 ? 'taiga' : 'tundra'
  if (umid < 0.33) return 'deserto'
  if (umid < 0.5) return 'campo'
  return umid < 0.66 ? 'floresta' : 'mata'
}

export function gerar(a: Ajustes): Mundo {
  const { largura: w, altura: h } = a
  const n = w * h
  const rnd = aleatorio(semear(a.semente))
  const rAlt = ruido2D(rnd)
  const rCrista = ruido2D(rnd)
  const rUmid = ruido2D(rnd)
  const rDesvio = ruido2D(rnd)
  const bruto = new Float32Array(n)
  const umidade = new Float32Array(n)
  const passo = 3.2 / (a.escala * Math.max(w, h))

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const u = x * passo
      const v = y * passo
      // Distorcer as coordenadas quebra o aspecto regular do ruído puro.
      const du = camadas(rDesvio, u * 1.3, v * 1.3, 3) * 0.35
      const dv = camadas(rDesvio, u * 1.3 + 40, v * 1.3 - 40, 3) * 0.35
      const base = camadas(rAlt, u + du, v + dv, 6)
      const crista = 1 - Math.abs(camadas(rCrista, u * 1.7 + dv, v * 1.7 - du, 5))
      const nx = (x / (w - 1)) * 2 - 1
      const ny = (y / (h - 1)) * 2 - 1
      const borda = Math.max(Math.abs(nx), Math.abs(ny)) ** 4
      bruto[i] = base + crista ** 3 * 0.55 * Math.max(0, base + 0.25) - borda * 0.9
      const um = camadas(rUmid, u * 1.4, v * 1.4, 4) * 0.7 + 0.5 + a.umidade
      umidade[i] = Math.min(1, Math.max(0, um))
    }
  }

  // O nível do mar sai da distribuição real das alturas, então o controle cumpre o que diz.
  const ordenado = Float32Array.from(bruto).sort()
  const nivel = ordenado[Math.min(n - 1, Math.floor(n * a.mar))]!
  const min = ordenado[0]!
  const max = ordenado[n - 1]!
  const altitude = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const b = bruto[i]!
    altitude[i] = b < nivel ? (b - nivel) / (nivel - min || 1) : ((b - nivel) / (max - nivel || 1)) ** 1.35
  }

  // Inundação por prioridade: parte do mar e da borda e sobe sempre pela célula mais
  // baixa. Quem descobre uma célula vira sua saída, então todo rio chega à água.
  const jusante = new Int32Array(n).fill(-1)
  const visto = new Uint8Array(n)
  const ordem: number[] = []
  const fila = new Fila()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (altitude[i]! < 0 || x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        visto[i] = 1
        fila.por(i, altitude[i]!)
      }
    }
  }
  while (fila.tamanho) {
    const [i, nivelAgua] = fila.tirar()
    ordem.push(i)
    const x = i % w
    const y = (i - x) / w
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const j = yy * w + xx
        if (visto[j]) continue
        visto[j] = 1
        jusante[j] = i
        fila.por(j, Math.max(altitude[j]!, nivelAgua + 1e-6))
      }
    }
  }
  const fluxo = new Float32Array(n)
  for (let k = ordem.length - 1; k >= 0; k--) {
    const i = ordem[k]!
    fluxo[i]! += altitude[i]! >= 0 ? umidade[i]! * 2 : 0
    const j = jusante[i]!
    if (j >= 0) fluxo[j]! += fluxo[i]!
  }

  const bioma = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const lat = Math.abs(Math.floor(i / w) / (h - 1) - 0.5) * 2
    const frio = lat * 0.75 + Math.max(0, altitude[i]!) * 0.5
    bioma[i] = BIOMAS.indexOf(classificar(altitude[i]!, umidade[i]!, frio))
  }
  return { largura: w, altura: h, altitude, umidade, bioma, fluxo, jusante, limiarRio: n / 420 }
}

export type Camada = 'biomas' | 'altitude' | 'umidade'
type RGB = [number, number, number]
const hex = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]
export const CORES: Record<Bioma, string> = {
  oceano: '#5b9dbb', costa: '#8fc1d6', praia: '#ecdfb4', deserto: '#e0c489', campo: '#c6cf8d', floresta: '#8fb37c',
  mata: '#5f9468', taiga: '#7fa594', tundra: '#c3cbbd', rocha: '#a78f7c', neve: '#f7fafb',
}
const BIOMA_RGB = BIOMAS.map((b) => hex(CORES[b]))
const mistura = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
function rampa(paradas: [number, RGB][], v: number): RGB {
  for (let i = 1; i < paradas.length; i++) {
    const [p1, c1] = paradas[i]!
    if (v <= p1) {
      const [p0, c0] = paradas[i - 1]!
      return mistura(c0, c1, Math.max(0, (v - p0) / (p1 - p0)))
    }
  }
  return paradas.at(-1)![1]
}
const ALTAS: [number, RGB][] = [[-1, hex('#3f7f9f')], [-0.001, hex('#a5d0e0')], [0, hex('#a9c79a')], [0.25, hex('#ead9a0')], [0.6, hex('#c79a63')], [1, hex('#8c5f45')]]
const UMIDAS: [number, RGB][] = [[0, hex('#f3ead0')], [1, hex('#1f6a86')]]

/** Pinta o mundo em pixels RGBA, com sombra de relevo (luz a noroeste) e rios. */
export function pintar(m: Mundo, camada: Camada): Uint8ClampedArray<ArrayBuffer> {
  const { largura: w, altura: h, altitude: alt } = m
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const e = alt[i]!
      let c: RGB = camada === 'biomas' ? BIOMA_RGB[m.bioma[i]!]! : camada === 'altitude' ? rampa(ALTAS, e) : rampa(UMIDAS, m.umidade[i]!)
      if (camada === 'biomas' && e < 0) c = rampa(ALTAS, e)
      let luz = 1
      if (e >= 0) {
        const dx = alt[y * w + Math.min(w - 1, x + 1)]! - alt[y * w + Math.max(0, x - 1)]!
        const dy = alt[Math.min(h - 1, y + 1) * w + x]! - alt[Math.max(0, y - 1) * w + x]!
        luz = Math.min(1.18, Math.max(0.62, 1 - (dx + dy) * -4.5))
        if (m.fluxo[i]! > m.limiarRio) {
          c = mistura(c, hex('#3f86a8'), Math.min(1, 0.55 + (m.fluxo[i]! / m.limiarRio) * 0.06))
          luz = 1
        }
      }
      px[i * 4] = c[0] * luz
      px[i * 4 + 1] = c[1] * luz
      px[i * 4 + 2] = c[2] * luz
      px[i * 4 + 3] = 255
    }
  }
  return px
}
