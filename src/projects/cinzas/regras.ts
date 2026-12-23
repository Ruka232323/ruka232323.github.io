/** Regras de Cinzas: simulação pura em passos fixos, sem three.js nem DOM. */
export const PASSO = 1 / 60
export const RAIO_ARENA = 17

export type Tipo = 'brasa' | 'bruto' | 'cuspidor'
export interface Inimigo { id: number; tipo: Tipo; x: number; z: number; vida: number; raio: number; vel: number; dano: number; recarga: number; atingido: number }
export interface Tiro { x: number; z: number; vx: number; vz: number; resta: number; inimigo: boolean; atravessa: number; feridos: number[] }
export interface Faisca { x: number; z: number; t: number; cor: 'brasa' | 'vida' | 'dano' }
export const MELHORIAS = ['cadencia', 'dano', 'tiros', 'velocidade', 'vida', 'perfurar', 'cura', 'esquiva'] as const
export type Melhoria = (typeof MELHORIAS)[number]
export interface Entrada { mx: number; mz: number; mira?: [number, number]; atirar: boolean; esquivar: boolean }

export interface Jogo {
  fase: 'jogando' | 'melhoria' | 'fim'
  onda: number
  abates: number
  tempo: number
  semente: number
  x: number; z: number; angulo: number
  vida: number; vidaMax: number
  vel: number; dano: number; cadencia: number; tiros: number; perfura: number; cura: number
  recarga: number; invencivel: number; esquivaEspera: number; esquivaRecarga: number; impulso: number; ix: number; iz: number
  inimigos: Inimigo[]
  projeteis: Tiro[]
  faiscas: Faisca[]
  aNascer: Tipo[]
  nascer: number
  proximoId: number
  opcoes: Melhoria[]
}

const BASE: Record<Tipo, Pick<Inimigo, 'vida' | 'raio' | 'vel' | 'dano'>> = {
  brasa: { vida: 20, raio: 0.45, vel: 4, dano: 10 },
  bruto: { vida: 85, raio: 0.95, vel: 2, dano: 22 },
  cuspidor: { vida: 32, raio: 0.55, vel: 2.7, dano: 11 },
}

function sorte(j: Jogo): number {
  j.semente = (j.semente + 0x6d2b79f5) | 0
  let t = Math.imul(j.semente ^ (j.semente >>> 15), 1 | j.semente)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function novo(semente: number): Jogo {
  const j: Jogo = {
    fase: 'jogando', onda: 0, abates: 0, tempo: 0, semente, x: 0, z: 0, angulo: 0, vida: 100, vidaMax: 100, vel: 7, dano: 12, cadencia: 4.5, tiros: 1, perfura: 0, cura: 0,
    recarga: 0, invencivel: 0, esquivaEspera: 0, esquivaRecarga: 1.6, impulso: 0, ix: 0, iz: 0, inimigos: [], projeteis: [], faiscas: [], aNascer: [], nascer: 0, proximoId: 1, opcoes: [],
  }
  comecarOnda(j)
  return j
}

export function composicao(onda: number): Record<Tipo, number> {
  return { brasa: 5 + onda * 3, bruto: Math.floor(onda / 3) + (onda > 6 ? onda - 6 : 0), cuspidor: onda < 2 ? 0 : Math.floor(onda * 0.9) }
}

function comecarOnda(j: Jogo) {
  j.onda++
  j.fase = 'jogando'
  j.projeteis = []
  j.nascer = 0.8
  j.aNascer = Object.entries(composicao(j.onda)).flatMap(([t, n]) => Array<Tipo>(n).fill(t as Tipo))
  for (let i = j.aNascer.length - 1; i > 0; i--) {
    const k = Math.floor(sorte(j) * (i + 1))
    ;[j.aNascer[i], j.aNascer[k]] = [j.aNascer[k]!, j.aNascer[i]!]
  }
}

export function escolher(j: Jogo, m: Melhoria) {
  if (j.fase !== 'melhoria' || !j.opcoes.includes(m)) return
  if (m === 'cadencia') j.cadencia *= 1.22
  else if (m === 'dano') j.dano *= 1.28
  else if (m === 'tiros') j.tiros++
  else if (m === 'velocidade') j.vel *= 1.1
  else if (m === 'vida') { j.vidaMax += 25; j.vida += 25 }
  else if (m === 'perfurar') j.perfura++
  else if (m === 'cura') j.cura++
  else j.esquivaRecarga = Math.max(0.5, j.esquivaRecarga * 0.75)
  j.vida = Math.min(j.vidaMax, j.vida + 15)
  j.opcoes = []
  comecarOnda(j)
}

function ferir(j: Jogo, dano: number) {
  if (j.invencivel > 0) return
  j.vida = Math.max(0, j.vida - dano)
  j.invencivel = 0.55
  j.faiscas.push({ x: j.x, z: j.z, t: 0.35, cor: 'dano' })
  if (j.vida === 0) j.fase = 'fim'
}

function prender(o: { x: number; z: number }, raio: number) {
  const d = Math.hypot(o.x, o.z)
  if (d > raio) { o.x *= raio / d; o.z *= raio / d }
}

/** Avança a partida em exatamente um PASSO. */
export function avancar(j: Jogo, e: Entrada) {
  if (j.fase !== 'jogando') return
  const dt = PASSO
  j.tempo += dt
  j.recarga -= dt
  j.invencivel -= dt
  j.esquivaEspera -= dt
  j.impulso -= dt

  let { mx, mz } = e
  const m = Math.hypot(mx, mz)
  if (m > 1) { mx /= m; mz /= m }
  if (e.esquivar && j.esquivaEspera <= 0) {
    const parado = m < 0.1
    j.ix = parado ? Math.sin(j.angulo) : mx / Math.min(1, m)
    j.iz = parado ? Math.cos(j.angulo) : mz / Math.min(1, m)
    j.impulso = 0.17
    j.invencivel = Math.max(j.invencivel, 0.28)
    j.esquivaEspera = j.esquivaRecarga
  }
  const rapido = j.impulso > 0
  j.x += (rapido ? j.ix * 24 : mx * j.vel) * dt
  j.z += (rapido ? j.iz * 24 : mz * j.vel) * dt
  prender(j, RAIO_ARENA - 0.5)

  // Sem mira explícita (toque ou só teclado), aponta para o inimigo mais próximo.
  let alvo = e.mira
  if (!alvo) {
    let perto = Infinity
    for (const i of j.inimigos) {
      const d = Math.hypot(i.x - j.x, i.z - j.z)
      if (d < perto) { perto = d; alvo = [i.x, i.z] }
    }
  }
  if (alvo) j.angulo = Math.atan2(alvo[0] - j.x, alvo[1] - j.z)
  if (alvo && e.atirar && j.recarga <= 0) {
    j.recarga = 1 / j.cadencia
    for (let k = 0; k < j.tiros; k++) {
      const a = j.angulo + (k - (j.tiros - 1) / 2) * 0.13
      j.projeteis.push({ x: j.x + Math.sin(a) * 0.6, z: j.z + Math.cos(a) * 0.6, vx: Math.sin(a) * 23, vz: Math.cos(a) * 23, resta: 1.3, inimigo: false, atravessa: j.perfura, feridos: [] })
    }
  }

  j.nascer -= dt
  if (j.aNascer.length && j.nascer <= 0 && j.inimigos.length < 60) {
    const tipo = j.aNascer.pop()!
    const a = sorte(j) * Math.PI * 2
    const n = j.onda - 1
    const f = 1 + n * 0.16 + n * n * 0.035
    const b = BASE[tipo]
    j.inimigos.push({ ...b, id: j.proximoId++, tipo, x: Math.sin(a) * RAIO_ARENA, z: Math.cos(a) * RAIO_ARENA, vida: b.vida * f, dano: b.dano * (1 + n * 0.08), vel: b.vel * Math.min(1.7, 1 + n * 0.05), recarga: 1 + sorte(j), atingido: 0 })
    j.nascer = Math.max(0.14, 0.75 - j.onda * 0.045)
  }

  for (const i of j.inimigos) {
    const dx = j.x - i.x
    const dz = j.z - i.z
    const d = Math.hypot(dx, dz) || 1e-6
    i.atingido -= dt
    i.recarga -= dt
    let sentido = 1
    if (i.tipo === 'cuspidor') {
      sentido = d > 9 ? 1 : d < 6 ? -0.8 : 0
      if (d < 12 && i.recarga <= 0) {
        i.recarga = 2.1
        j.projeteis.push({ x: i.x, z: i.z, vx: (dx / d) * 8.5, vz: (dz / d) * 8.5, resta: 3, inimigo: true, atravessa: 0, feridos: [] })
      }
    }
    i.x += (dx / d) * i.vel * sentido * dt
    i.z += (dz / d) * i.vel * sentido * dt
    for (const o of j.inimigos) {
      if (o.id <= i.id) continue
      const ox = i.x - o.x
      const oz = i.z - o.z
      const od = Math.hypot(ox, oz) || 1e-6
      const falta = i.raio + o.raio - od
      if (falta > 0) { const p = falta * 0.25 / od; i.x += ox * p; i.z += oz * p; o.x -= ox * p; o.z -= oz * p }
    }
    prender(i, RAIO_ARENA)
    if (d < i.raio + 0.5) ferir(j, i.dano)
  }

  for (const p of j.projeteis) {
    p.x += p.vx * dt
    p.z += p.vz * dt
    p.resta -= dt
    if (Math.hypot(p.x, p.z) > RAIO_ARENA + 1) p.resta = 0
    if (p.resta <= 0) continue
    if (p.inimigo) {
      if (Math.hypot(p.x - j.x, p.z - j.z) < 0.65) { ferir(j, BASE.cuspidor.dano * (1 + (j.onda - 1) * 0.08)); p.resta = 0 }
      continue
    }
    for (const i of j.inimigos) {
      if (i.vida <= 0 || p.feridos.includes(i.id) || Math.hypot(p.x - i.x, p.z - i.z) > i.raio + 0.18) continue
      i.vida -= j.dano
      i.atingido = 0.09
      p.feridos.push(i.id)
      if (i.vida <= 0) {
        j.abates++
        j.faiscas.push({ x: i.x, z: i.z, t: 0.45, cor: 'brasa' })
        if (j.cura) j.vida = Math.min(j.vidaMax, j.vida + j.cura)
      }
      if (p.feridos.length > p.atravessa) { p.resta = 0; break }
    }
  }
  j.projeteis = j.projeteis.filter((p) => p.resta > 0)
  j.inimigos = j.inimigos.filter((i) => i.vida > 0)
  for (const f of j.faiscas) f.t -= dt
  j.faiscas = j.faiscas.filter((f) => f.t > 0)

  if (j.fase === 'jogando' && !j.aNascer.length && !j.inimigos.length) {
    j.fase = 'melhoria'
    j.projeteis = []
    const sobra = MELHORIAS.filter((x) => (x !== 'tiros' || j.tiros < 5) && (x !== 'esquiva' || j.esquivaRecarga > 0.5))
    j.opcoes = []
    while (j.opcoes.length < 3) j.opcoes.push(...sobra.splice(Math.floor(sorte(j) * sobra.length), 1))
  }
}

export const pontos = (j: Jogo) => j.abates * 10 + (j.onda - 1) * 100
