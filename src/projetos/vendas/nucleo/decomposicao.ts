/** Totais de uma combinação de loja e produto: 1 é o período atual, 0 o homólogo. */
export interface Celula { loja_id: number; produto_id: number; q1: number; q0: number; b1: number; b0: number; l1: number; l0: number; c1: number; c0: number }
export type Efeito = 'volume' | 'mix' | 'preco' | 'desconto' | 'custo'
export type Efeitos = Record<Efeito, number>
export const EFEITOS: Efeito[] = ['volume', 'mix', 'preco', 'desconto', 'custo']
export interface Contributo { id: number; antes: number; depois: number; total: number; quantidade: number; preco: number; desconto: number; custo: number }
export interface Decomposicao { antes: number; depois: number; total: number; efeitos: Efeitos; lojas: Contributo[]; produtos: Contributo[] }

const centimos = (v: number) => Math.round(v * 100)

/** Arredonda parcelas ao cêntimo pelo método do maior resto, para a soma bater certo com o total. */
export function repartir(total: number, parcelas: number[]): number[] {
  const base = parcelas.map((p) => Math.floor(p))
  let falta = total - base.reduce((a, b) => a + b, 0)
  const ordem = parcelas.map((p, i) => ({ i, resto: p - Math.floor(p) })).sort((a, b) => b.resto - a.resto || a.i - b.i)
  for (let k = 0; falta !== 0 && ordem.length; k = (k + 1) % ordem.length) {
    const passo = Math.sign(falta)
    base[ordem[k]!.i]! += passo
    falta -= passo
  }
  return base
}

/**
 * Efeitos de uma célula, em euros e sem arredondar. Com n = preço líquido, g = preço de tabela e d = desconto:
 *   volume   = q0 (Q1/Q0 - 1) n0        todas as quantidades mudam na mesma proporção
 *   mix      = (q1 - q0 Q1/Q0) n0       desvio de cada artigo face a essa proporção
 *   preço    = q1 (g1 - g0)(1 - d0)
 *   desconto = q1 g1 (d0 - d1)
 *   custo    = -q1 (c1 - c0)            só quando se explica a margem
 * Um artigo sem vendas no homólogo não tem preço anterior: entra todo em mix.
 */
export function efeitosDaCelula(x: Celula, razao: number, margem: boolean): Efeitos {
  const novo = x.q0 === 0, saiu = x.q1 === 0
  const g1 = saiu ? x.b0 / x.q0 : x.b1 / x.q1
  const g0 = novo ? g1 : x.b0 / x.q0
  const d1 = saiu ? 1 - x.l0 / x.b0 : 1 - x.l1 / x.b1
  const d0 = novo ? d1 : 1 - x.l0 / x.b0
  const c1 = saiu ? x.c0 / x.q0 : x.c1 / x.q1
  const c0 = novo ? c1 : x.c0 / x.q0
  const unitario = g0 * (1 - d0) - (margem ? c0 : 0)
  return {
    volume: x.q0 * (razao - 1) * unitario,
    mix: (x.q1 - x.q0 * razao) * unitario,
    preco: x.q1 * (g1 - g0) * (1 - d0),
    desconto: x.q1 * g1 * (d0 - d1),
    custo: margem ? -x.q1 * (c1 - c0) : 0,
  }
}

const vazio = (): Efeitos => ({ volume: 0, mix: 0, preco: 0, desconto: 0, custo: 0 })

/** Os valores devolvidos estão em cêntimos inteiros. */
export function decompor(celulas: Celula[], margem: boolean): Decomposicao {
  const uteis = celulas.filter((x) => x.q0 > 0 || x.q1 > 0)
  const Q1 = uteis.reduce((s, x) => s + x.q1, 0), Q0 = uteis.reduce((s, x) => s + x.q0, 0)
  const razao = Q0 === 0 ? 1 : Q1 / Q0
  const valor = (x: Celula) => ({ depois: centimos(x.l1) - (margem ? centimos(x.c1) : 0), antes: centimos(x.l0) - (margem ? centimos(x.c0) : 0) })

  const soma = vazio()
  let antes = 0, depois = 0
  const grupos = { loja: new Map<number, { antes: number; depois: number; e: Efeitos }>(), produto: new Map<number, { antes: number; depois: number; e: Efeitos }>() }
  for (const x of uteis) {
    const e = efeitosDaCelula(x, razao, margem)
    const v = valor(x)
    antes += v.antes; depois += v.depois
    for (const k of EFEITOS) soma[k] += e[k]
    for (const [mapa, id] of [[grupos.loja, x.loja_id], [grupos.produto, x.produto_id]] as const) {
      const g = mapa.get(id) ?? { antes: 0, depois: 0, e: vazio() }
      g.antes += v.antes; g.depois += v.depois
      for (const k of EFEITOS) g.e[k] += e[k]
      mapa.set(id, g)
    }
  }
  const chaves = margem ? EFEITOS : EFEITOS.slice(0, 4)
  const inteiros = repartir(depois - antes, chaves.map((k) => soma[k] * 100))
  const efeitos = vazio()
  chaves.forEach((k, i) => { efeitos[k] = inteiros[i]! })

  // Por loja ou produto, volume e mix juntam-se em "quantidade": a proporção global não diz nada sobre uma loja isolada.
  const contributos = (mapa: typeof grupos.loja): Contributo[] => [...mapa].map(([id, g]) => {
    const partes = [g.e.volume + g.e.mix, g.e.preco, g.e.desconto, ...(margem ? [g.e.custo] : [])].map((v) => v * 100)
    const [quantidade, preco, desconto, custo] = repartir(g.depois - g.antes, partes)
    return { id, antes: g.antes, depois: g.depois, total: g.depois - g.antes, quantidade: quantidade!, preco: preco!, desconto: desconto!, custo: custo ?? 0 }
  }).sort((a, b) => Math.abs(b.total) - Math.abs(a.total) || a.id - b.id)

  return { antes, depois, total: depois - antes, efeitos, lojas: contributos(grupos.loja), produtos: contributos(grupos.produto) }
}
