import { nomeMes, type Dimensao } from './estado'

export interface PorNome { id: number; nome: string; valor: number | null; valor_homologo: number | null; margem_pct: number | null; margem_pct_homologo: number | null }
export interface Parado { id: number; nome: string; loja: string; ultima_venda: string; vendas_homologo: number }
export interface Falha { id: number; nome: string; primeiro_mes: number; ultimo_mes: number; meses: number; diferenca: number }
export interface Sinal { tipo: string; dimensao: Dimensao; id: number; titulo: string; texto: string; peso: number }

export const variacao = (agora: number | null, antes: number | null) => (antes ? (100 * ((agora ?? 0) - antes)) / antes : null)
const pct = (v: number) => `${v.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const eur = (v: number) => v.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' as unknown as boolean })

/** Regras com limiares fixos sobre a rede inteira. Apontam onde olhar; a explicação fica para quem analisa. */
export function detetarSinais(lojas: PorNome[], categorias: PorNome[], parados: Parado[], falhas: Falha[]): Sinal[] {
  const rede = variacao(lojas.reduce((s, x) => s + (x.valor ?? 0), 0), lojas.reduce((s, x) => s + (x.valor_homologo ?? 0), 0)) ?? 0
  const sinais: Sinal[] = []
  for (const l of lojas) {
    const v = variacao(l.valor, l.valor_homologo)
    if (v !== null && v - rede <= -10) sinais.push({ tipo: 'Loja em quebra', dimensao: 'loja', id: l.id, titulo: l.nome, texto: `Vendas ${pct(Math.abs(v))} abaixo do homólogo; a rede ${rede < 0 ? 'desceu' : 'subiu'} ${pct(Math.abs(rede))}.`, peso: (l.valor_homologo ?? 0) - (l.valor ?? 0) })
  }
  for (const c of categorias) {
    if (c.margem_pct === null || c.margem_pct_homologo === null || c.margem_pct - c.margem_pct_homologo > -3) continue
    sinais.push({ tipo: 'Margem a descer', dimensao: 'categoria', id: c.id, titulo: c.nome, texto: `Margem de ${pct(c.margem_pct)}, contra ${pct(c.margem_pct_homologo)} no homólogo.`, peso: ((c.margem_pct_homologo - c.margem_pct) / 100) * (c.valor ?? 0) })
  }
  for (const f of falhas) {
    const meses = f.primeiro_mes === f.ultimo_mes ? nomeMes(f.primeiro_mes) : `${nomeMes(f.primeiro_mes)} ${f.meses === 2 ? 'e' : 'a'} ${nomeMes(f.ultimo_mes)}`
    sinais.push({ tipo: 'Artigo quase sem vendas', dimensao: 'produto', id: f.id, titulo: f.nome, texto: `Menos ${eur(Math.abs(f.diferenca))} em ${meses}, face ao homólogo.`, peso: -f.diferenca })
  }
  const porLoja = Map.groupBy(parados, (p) => p.loja)
  for (const [loja, ps] of porLoja) for (const p of ps) {
    sinais.push({ tipo: 'Vendedor sem vendas', dimensao: 'vendedor', id: p.id, titulo: p.nome, texto: `Loja de ${loja}. Última venda a ${p.ultima_venda.split('-').reverse().join('/')}.`, peso: p.vendas_homologo / 10 })
  }
  return sinais.sort((a, b) => b.peso - a.peso)
}
