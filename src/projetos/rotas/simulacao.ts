import { duracao, horas, type Carrinha, type Problema, type Rotas } from './tipos'

const RAIO = 6371
export function linhaReta(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2
  return 2 * RAIO * Math.asin(Math.sqrt(h))
}
/**
 * Minutos estimados: os primeiros 5 km a 30 km/h (dentro das localidades), os 20 seguintes a 55 (estrada nacional)
 * e o resto a 80 (via rápida). Uma viagem maior nunca demora menos do que uma mais curta.
 */
export const VELOCIDADES = [{ ate: 5, kmh: 30 }, { ate: 25, kmh: 55 }, { ate: Infinity, kmh: 80 }]
export function minutos(km: number): number {
  let total = 0, antes = 0
  for (const { ate, kmh } of VELOCIDADES) { total += (Math.max(0, Math.min(km, ate) - antes) / kmh) * 60; antes = ate }
  return total
}

/** Distâncias e tempos entre todos os pontos. O índice 0 é o armazém; a entrega i está em i + 1. */
export interface Matriz { n: number; km: Float64Array; min: Float64Array }
export function matriz(pr: Pick<Problema, 'armazem' | 'entregas' | 'parametros'>): Matriz {
  const pontos = [pr.armazem, ...pr.entregas], n = pontos.length
  const km = new Float64Array(n * n), min = new Float64Array(n * n)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue
    // Uma casa decimal e minutos inteiros: as contas no ecrã batem certo com as do cálculo.
    const d = Math.round(linhaReta(pontos[i]!, pontos[j]!) * pr.parametros.fatorEstrada * 10) / 10
    km[i * n + j] = d
    min[i * n + j] = Math.ceil(minutos(d))
  }
  return { n, km, min }
}

export interface Paragem { entrega: number; chegada: number; pausa: number; espera: number; inicio: number; saida: number; km: number; viagem: number; folga: number }
export interface Percurso { carrinha: number; paragens: Paragem[]; partida: number; regresso: number; km: number; viagem: number; carga: number; custo: number; problemas: string[]; foraDeHorario: number }

/** Percorre uma rota minuto a minuto e devolve tudo o que o ecrã mostra, mesmo quando a rota não é válida. */
export function simular(pr: Problema, m: Matriz, rota: number[], v: number): Percurso {
  const c = pr.carrinhas[v]!, { pausa, maxSeguido, custoKm, custoHora } = pr.parametros
  const r: Percurso = { carrinha: v, paragens: [], partida: c.inicio, regresso: c.inicio, km: 0, viagem: 0, carga: 0, custo: 0, problemas: [], foraDeHorario: 0 }
  if (!rota.length) return r
  const primeira = pr.entregas[rota[0]!]!
  // Sai mais tarde se só fosse esperar à porta do primeiro cliente.
  r.partida = Math.max(c.inicio, primeira.abre - m.min[rota[0]! + 1]!)
  let t = r.partida, em = 0, pausou = pausa === 0
  for (const [n, i] of rota.entries()) {
    const e = pr.entregas[i]!, k = em * m.n + i + 1
    const chegada = t + m.min[k]!
    // Para antes de descarregar se, sem pausa, já passasse o limite quando chegasse à paragem seguinte.
    const aSeguir = Math.max(chegada, e.abre) + e.descarga + m.min[(i + 1) * m.n + (rota[n + 1] ?? -1) + 1]!
    const descanso = !pausou && aSeguir - r.partida > maxSeguido ? pausa : 0
    if (descanso) pausou = true
    const inicio = Math.max(chegada + descanso, e.abre)
    r.paragens.push({ entrega: i, chegada, pausa: descanso, espera: inicio - chegada - descanso, inicio, saida: inicio + e.descarga, km: m.km[k]!, viagem: m.min[k]!, folga: e.fecha - inicio })
    r.km += m.km[k]!; r.viagem += m.min[k]!; r.carga += e.peso
    if (inicio > e.fecha) { r.foraDeHorario++; r.problemas.push(`${e.localidade}: começa ${duracao(inicio - e.fecha)} depois da hora limite`) }
    t = inicio + e.descarga
    em = i + 1
  }
  r.km += m.km[em * m.n]!; r.viagem += m.min[em * m.n]!
  r.regresso = t + m.min[em * m.n]!
  if (r.carga > c.capacidade) r.problemas.unshift(`${r.carga - c.capacidade} kg acima da capacidade`)
  if (r.regresso > c.fim) r.problemas.push(`regressa às ${horas(r.regresso)}, ${duracao(r.regresso - c.fim)} depois do fim do horário`)
  r.custo = r.km * custoKm + ((r.regresso - r.partida) / 60) * custoHora
  return r
}

export interface Plano { percursos: Percurso[]; porColocar: number[]; km: number; minutos: number; custo: number; foraDeHorario: number; problemas: number; colocadas: number }
export function plano(pr: Problema, m: Matriz, rotas: Rotas): Plano {
  const percursos = pr.carrinhas.map((_, v) => simular(pr, m, rotas[v] ?? [], v))
  const usadas = new Set(rotas.flat())
  const soma = (f: (p: Percurso) => number) => percursos.reduce((s, p) => s + f(p), 0)
  return { percursos, porColocar: pr.entregas.map((_, i) => i).filter((i) => !usadas.has(i)), km: soma((p) => p.km), minutos: soma((p) => p.regresso - p.partida), custo: soma((p) => p.custo), foraDeHorario: soma((p) => p.foraDeHorario), problemas: soma((p) => p.problemas.length), colocadas: usadas.size }
}

/** Melhor posição para uma entrega numa rota: primeiro a que cria menos problemas, depois a mais barata. */
export function melhorPosicao(pr: Problema, m: Matriz, rota: number[], v: number, i: number): { rota: number[]; percurso: Percurso } {
  let melhor: { rota: number[]; percurso: Percurso } | undefined
  for (let k = 0; k <= rota.length; k++) {
    const nova = rota.toSpliced(k, 0, i), p = simular(pr, m, nova, v)
    if (!melhor || p.problemas.length < melhor.percurso.problemas.length || (p.problemas.length === melhor.percurso.problemas.length && p.custo < melhor.percurso.custo - 1e-9)) melhor = { rota: nova, percurso: p }
  }
  return melhor!
}

/** Entregas pela ordem de entrada, cheias carrinha a carrinha. É o ponto de partida sem planeamento. */
export function ordemOriginal(pr: Problema): Rotas {
  const rotas: Rotas = pr.carrinhas.map(() => []), porCarrinha = Math.ceil(pr.entregas.length / pr.carrinhas.length)
  let v = 0, carga = 0
  pr.entregas.forEach((e, i) => {
    if (v < rotas.length - 1 && (rotas[v]!.length >= porCarrinha || carga + e.peso > pr.carrinhas[v]!.capacidade)) { v++; carga = 0 }
    rotas[v]!.push(i); carga += e.peso
  })
  return rotas
}
/** Cada carrinha segue sempre para a entrega mais próxima que ainda cabe: o que se faz à mão, a olhar para o mapa. */
export function maisProxima(pr: Problema, m: Matriz): Rotas {
  const livres = new Set(pr.entregas.map((_, i) => i)), porCarrinha = Math.ceil(pr.entregas.length / pr.carrinhas.length)
  const rotas = pr.carrinhas.map((c) => {
    const rota: number[] = []
    let em = 0, carga = 0
    while (rota.length < porCarrinha) {
      const i = [...livres].filter((x) => carga + pr.entregas[x]!.peso <= c.capacidade).sort((a, b) => m.km[em * m.n + a + 1]! - m.km[em * m.n + b + 1]!)[0]
      if (i === undefined) break
      rota.push(i); livres.delete(i); carga += pr.entregas[i]!.peso; em = i + 1
    }
    return rota
  })
  // O que sobra segue na última carrinha, mesmo sem caber, para as versões se compararem com as mesmas entregas.
  rotas.at(-1)!.push(...livres)
  return rotas
}

/** Porque é que uma entrega não pode ser feita, em linguagem simples. */
export function motivos(pr: Problema, m: Matriz, rotas: Rotas, i: number): string[] {
  const e = pr.entregas[i]!
  const sozinha = pr.carrinhas.map((_, v) => simular(pr, m, [i], v))
  const nome = (c: Carrinha) => c.nome
  if (pr.carrinhas.every((c) => e.peso > c.capacidade)) return [`Pesa ${e.peso} kg e nenhuma carrinha leva mais de ${Math.max(...pr.carrinhas.map((c) => c.capacidade))} kg.`]
  if (sozinha.every((p) => p.foraDeHorario > 0)) return [`Mesmo indo direta do armazém, a carrinha só pode começar a descarga às ${horas(Math.min(...sozinha.map((p) => p.paragens[0]!.inicio)))}, e o limite é ${horas(e.fecha)}.`]
  if (sozinha.every((p) => p.problemas.length > 0)) return ['Não é possível ir e voltar dentro do horário do motorista, nem fazendo só esta entrega.']
  return pr.carrinhas.map((c, v) => {
    if (pr.fixas[e.id] !== undefined && pr.fixas[e.id] !== v) return `${nome(c)}: a entrega está presa à ${pr.carrinhas[pr.fixas[e.id]!]?.nome ?? 'outra carrinha'}.`
    const { percurso } = melhorPosicao(pr, m, rotas[v] ?? [], v, i)
    return `${nome(c)}: ${percurso.problemas.length ? percurso.problemas[0] : 'tem lugar; mova a entrega para aqui'}.`
  })
}
