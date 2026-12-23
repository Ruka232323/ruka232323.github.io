/**
 * Rotas com capacidade e janelas horárias (CVRPTW).
 *
 * 1. Construção por inserção com arrependimento: coloca primeiro a entrega que mais perde se ficar para depois.
 * 2. Pesquisa em vizinhança alargada: retira várias entregas, volta a inseri-las e aceita alguns passos piores
 *    no início (arrefecimento simulado) para sair de becos.
 * 3. Cada novo melhor plano é polido com 2-opt, Or-opt, trocas entre rotas e troca de finais de rota.
 *
 * É um gerador: quem o usa decide quando continuar ou parar. Com a mesma semente, o resultado é sempre igual.
 */
import { gerador } from './acaso'
import { matriz, type Matriz } from './simulacao'
import type { Problema, Rotas } from './tipos'

/** Deixar uma entrega por fazer custa mais do que qualquer desvio, em euros. */
export const POR_COLOCAR = 100_000
export interface Opcoes { semente: number; iteracoes: number; partida?: Rotas }
export interface Passo { iteracao: number; rotas: Rotas; custo: number }
interface Estado { rotas: Rotas; custos: number[]; fora: number[]; total: number }

const INF = Infinity
const EPS = 1e-7
/** Afinação da pesquisa: iterações por volta, temperaturas em relação ao custo e em euros, e peso provisório de uma entrega de fora. */
const VOLTA = 2500, QUENTE = 0.02, FRIO = 0.05, DE_FORA = 60, DE_FORA_ALTO = 150, ACASO = 0.25, RUIDOS = [0, 0, 0.3, 0.3, 2]

export function* otimizar(pr: Problema, { semente, iteracoes, partida }: Opcoes): Generator<Passo, Passo> {
  const m = matriz(pr), aleatorio = gerador(semente), n = pr.entregas.length
  const sorte = (k: number) => Math.floor(aleatorio() * k)
  const custo = avaliador(pr, m)
  const presa = pr.entregas.map((e) => pr.fixas[e.id])

  // Uma entrega que nem sozinha cabe numa carrinha não entra na pesquisa.
  const cabe = pr.entregas.map((_, i) => pr.carrinhas.map((_, v) => (presa[i] === undefined || presa[i] === v) && custo([i], v) < INF))
  const possiveis = pr.entregas.map((_, i) => i).filter((i) => cabe[i]!.some(Boolean))
  const impossiveis = n - possiveis.length

  const fechar = (rotas: Rotas, custos: number[], fora: number[]): Estado => ({ rotas, custos, fora, total: custos.reduce((s, c) => s + c, 0) + (fora.length + impossiveis) * POR_COLOCAR })

  /**
   * Volta a colocar entregas, sempre a que tem maior diferença entre a melhor e a segunda melhor carrinha.
   * Com `aoAcaso`, a ordem é sorteada: quando nem tudo cabe, é o que permite experimentar deixar outra de fora.
   */
  function inserir(rotas: Rotas, custos: number[], pendentes: number[], ruido: number, aoAcaso = false): Estado {
    const V = rotas.length
    const melhor = new Map<number, { ganho: number; pos: number }[]>()
    const calcular = (i: number, v: number) => {
      let ganho = INF, pos = -1
      if (cabe[i]![v]) for (let k = 0; k <= rotas[v]!.length; k++) {
        const c = (custo(rotas[v]!, v, i, k) - custos[v]!) * (ruido ? 1 + ruido * aleatorio() : 1)
        if (c < ganho) { ganho = c; pos = k }
      }
      return { ganho, pos }
    }
    for (const i of pendentes) melhor.set(i, rotas.map((_, v) => calcular(i, v)))
    const fora: number[] = []
    while (melhor.size) {
      let escolha = -1, van = -1, valor = -INF, menor = INF
      for (const [i, ops] of melhor) {
        let a = INF, b = INF, onde = -1
        for (let v = 0; v < V; v++) { const g = ops[v]!.ganho; if (g < a) { b = a; a = g; onde = v } else if (g < b) b = g }
        if (onde < 0) { melhor.delete(i); fora.push(i); continue }
        const arrependimento = aoAcaso ? aleatorio() : b === INF ? 1e9 - a : b - a
        if (arrependimento > valor + EPS || (Math.abs(arrependimento - valor) <= EPS && a < menor)) { valor = arrependimento; menor = a; escolha = i; van = onde }
      }
      if (escolha < 0) break
      const { pos } = melhor.get(escolha)![van]!
      rotas[van] = rotas[van]!.toSpliced(pos, 0, escolha)
      custos[van] = custo(rotas[van]!, van)
      melhor.delete(escolha)
      for (const [i, ops] of melhor) ops[van] = calcular(i, van)
    }
    return fechar(rotas, custos, fora)
  }

  /** Escolhe o que retirar: ao acaso, o que sai mais caro, entregas parecidas entre si ou uma rota inteira. */
  function retirar(e: Estado, quantas: number): Estado {
    const postas = e.rotas.flat(), sai = new Set<number>(e.fora)
    const alvo = Math.min(postas.length, quantas) + sai.size
    const modo = aleatorio()
    if (modo < 0.45 && postas.length) {
      const base = postas[sorte(postas.length)]!, E = pr.entregas[base]!
      const parecidas = postas.map((i) => ({ i, d: m.km[(base + 1) * m.n + i + 1]! + Math.abs(pr.entregas[i]!.abre - E.abre) / 15 })).sort((a, b) => a.d - b.d || a.i - b.i)
      while (sai.size < alvo) sai.add(parecidas.splice(Math.floor(aleatorio() ** 4 * parecidas.length), 1)[0]!.i)
    } else if (modo < 0.7) {
      const caras = e.rotas.flatMap((r, v) => r.map((i, k) => ({ i, d: e.custos[v]! - custo(r.toSpliced(k, 1), v) }))).sort((a, b) => b.d - a.d || a.i - b.i)
      while (sai.size < alvo) sai.add(caras.splice(Math.floor(aleatorio() ** 3 * caras.length), 1)[0]!.i)
    } else if (modo < 0.78) {
      for (const i of e.rotas[sorte(e.rotas.length)]!) sai.add(i)
    } else while (sai.size < alvo) sai.add(postas[sorte(postas.length)]!)
    const rotas = e.rotas.map((r) => (r.some((i) => sai.has(i)) ? r.filter((i) => !sai.has(i)) : r))
    return { rotas, custos: rotas.map((r, v) => (r === e.rotas[v] ? e.custos[v]! : custo(r, v))), fora: [...sai], total: 0 }
  }

  /** Descida até nenhum movimento simples melhorar o plano. */
  function polir(e: Estado): Estado {
    const { rotas, custos } = e
    const tentar = (a: number, ra: number[], b = a, rb = ra): boolean => {
      const ca = custo(ra, a), cb = a === b ? 0 : custo(rb, b)
      if (ca + cb >= custos[a]! + (a === b ? 0 : custos[b]!) - EPS) return false
      if (a !== b && (ra.some((i) => !cabe[i]![a]) || rb.some((i) => !cabe[i]![b]))) return false
      rotas[a] = ra; custos[a] = ca
      if (a !== b) { rotas[b] = rb; custos[b] = cb }
      return true
    }
    const umPasso = (): boolean => {
      for (let a = 0; a < rotas.length; a++) {
        const r = rotas[a]!
        // 2-opt: inverte um troço.
        for (let i = 0; i < r.length - 1; i++) for (let j = i + 1; j < r.length; j++) if (tentar(a, [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)])) return true
        // Or-opt: muda uma, duas ou três entregas seguidas de sítio, na mesma rota ou noutra.
        for (let t = 1; t <= 3; t++) for (let i = 0; i + t <= r.length; i++) {
          const troco = r.slice(i, i + t), resto = r.toSpliced(i, t)
          for (let k = 0; k <= resto.length; k++) if (tentar(a, resto.toSpliced(k, 0, ...troco))) return true
          for (let b = 0; b < rotas.length; b++) if (b !== a) for (let k = 0; k <= rotas[b]!.length; k++) if (tentar(a, resto, b, rotas[b]!.toSpliced(k, 0, ...troco))) return true
        }
        for (let b = a + 1; b < rotas.length; b++) {
          const s = rotas[b]!
          // Troca de duas entregas entre rotas.
          for (let i = 0; i < r.length; i++) for (let j = 0; j < s.length; j++) if (tentar(a, r.with(i, s[j]!), b, s.with(j, r[i]!))) return true
          // Troca dos finais de duas rotas.
          for (let i = 0; i <= r.length; i++) for (let j = 0; j <= s.length; j++) if (tentar(a, [...r.slice(0, i), ...s.slice(j)], b, [...s.slice(0, j), ...r.slice(i)])) return true
        }
      }
      return false
    }
    while (umPasso());
    return fechar(rotas, custos, e.fora)
  }

  const vazias = () => pr.carrinhas.map((): number[] => [])
  let atual = polir(inserir(vazias(), pr.carrinhas.map(() => 0), possiveis, 0))
  if (partida) {
    // Começa do plano que já existe, se for válido, para nunca devolver pior do que está no ecrã.
    const rotas = pr.carrinhas.map((_, v) => (partida[v] ?? []).filter((i) => cabe[i]?.[v])), custos = rotas.map((r, v) => custo(r, v))
    if (custos.every((c) => c < INF)) {
      const dentro = new Set(rotas.flat()), e = inserir(rotas, custos, possiveis.filter((i) => !dentro.has(i)), 0)
      if (e.total < atual.total) atual = polir(e)
    }
  }
  let melhor = atual
  const passo = (iteracao: number): Passo => ({ iteracao, rotas: melhor.rotas.map((r) => [...r]), custo: melhor.total })
  yield passo(0)
  const quente = Math.max(1, (melhor.total % POR_COLOCAR) * QUENTE)
  let temperatura = quente
  const arrefece = (FRIO / quente) ** (1 / VOLTA)
  // Durante a pesquisa, uma entrega de fora pesa pouco: permite trocas que passam por um plano incompleto.
  const valor = (e: Estado) => e.total - e.fora.length * (POR_COLOCAR - (melhor.fora.length ? DE_FORA_ALTO : DE_FORA))
  if (possiveis.length > 1) for (let k = 1; k <= iteracoes; k++) {
    // Cada volta recomeça de um plano construído de novo, com algum acaso, e arrefece outra vez.
    if (k % VOLTA === 0) { atual = inserir(vazias(), pr.carrinhas.map(() => 0), possiveis, 1); temperatura = quente }
    const retirado = retirar(atual, 2 + sorte(Math.min(14, Math.ceil(possiveis.length * 0.35))))
    const novo = inserir([...retirado.rotas], [...retirado.custos], retirado.fora, RUIDOS[sorte(RUIDOS.length)]!, aleatorio() < ACASO)
    const pior = valor(novo) - valor(atual)
    if (pior < 0 || aleatorio() < Math.exp(-pior / temperatura)) atual = novo
    if (novo.total < melhor.total - EPS) atual = melhor = polir({ ...novo, rotas: [...novo.rotas], custos: [...novo.custos] })
    temperatura *= arrefece
    if (k % 50 === 0) yield passo(k)
  }
  return passo(iteracoes)
}

/**
 * Custo de uma rota em euros, ou infinito se quebrar a capacidade, uma janela ou o horário.
 * Com `extra` e `pos`, avalia a rota com mais uma entrega sem criar listas: é a conta mais repetida de todas.
 */
function avaliador(pr: Problema, m: Matriz) {
  const { pausa, maxSeguido, custoKm, custoHora } = pr.parametros
  const de = (f: (e: Problema['entregas'][number]) => number) => Float64Array.from(pr.entregas, f)
  const peso = de((e) => e.peso), abre = de((e) => e.abre), fecha = de((e) => e.fecha), descarga = de((e) => e.descarga)
  return (rota: number[], v: number, extra = -1, pos = -1): number => {
    const c = pr.carrinhas[v]!, total = rota.length + (pos >= 0 ? 1 : 0)
    if (!total) return 0
    let t = 0, partida = 0, km = 0, carga = 0, em = 0, pausou = pausa === 0
    for (let k = 0; k < total; k++) {
      const i = pos < 0 || k < pos ? rota[k]! : k === pos ? extra : rota[k - 1]!
      const a = em * m.n + i + 1
      if (k === 0) t = partida = Math.max(c.inicio, abre[i]! - m.min[a]!)
      carga += peso[i]!
      if (carga > c.capacidade) return INF
      t += m.min[a]!
      km += m.km[a]!
      if (!pausou) {
        const j = k + 1 === total ? -1 : pos < 0 || k + 1 < pos ? rota[k + 1]! : k + 1 === pos ? extra : rota[k]!
        if (Math.max(t, abre[i]!) + descarga[i]! + m.min[(i + 1) * m.n + j + 1]! - partida > maxSeguido) { t += pausa; pausou = true }
      }
      if (t < abre[i]!) t = abre[i]!
      if (t > fecha[i]!) return INF
      t += descarga[i]!
      em = i + 1
    }
    t += m.min[em * m.n]!
    km += m.km[em * m.n]!
    return t > c.fim ? INF : km * custoKm + ((t - partida) / 60) * custoHora
  }
}
