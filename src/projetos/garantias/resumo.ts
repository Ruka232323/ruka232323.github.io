import { avaliar } from './motor'
import { oficina, nomeModelo, modelos, peca, type Modelo } from './catalogo'
import { uteisEntre, type Dia } from './datas'
import { centimos, dataDecisao, estados, nomePeca, prazoDe, valorPedido, type Estado, type Pedido } from './pedido'

export interface Filtros { texto: string; estado: Estado | 'abertos' | 'todos'; oficina: string; modelo: Modelo | ''; urgente: boolean }
export const semFiltros: Filtros = { texto: '', estado: 'abertos', oficina: '', modelo: '', urgente: false }
export const aberto = (p: Pedido) => p.estado !== 'pago' && p.estado !== 'recusado'
const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function filtrar(lista: Pedido[], f: Filtros, hoje: Dia): Pedido[] {
  const palavras = simples(f.texto).split(/\s+/).filter(Boolean)
  return lista.filter((p) => {
    if (f.estado === 'abertos' ? !aberto(p) : f.estado !== 'todos' && p.estado !== f.estado) return false
    if (f.oficina && p.oficina !== f.oficina || f.modelo && p.modelo !== f.modelo) return false
    if (f.urgente && !['vencido', 'hoje', 'proximo'].includes(prazoDe(p, hoje)?.nivel ?? '')) return false
    if (!palavras.length) return true
    const alvo = simples([p.numero, p.vin, p.matricula, nomePeca(p.ref), p.ref, p.descricao, nomeModelo(p.modelo), oficina(p.oficina).nome].join(' '))
    return palavras.every((w) => alvo.includes(w))
  }).toSorted((a, b) => {
    const x = prazoDe(a, hoje)?.data ?? '9999', y = prazoDe(b, hoje)?.data ?? '9999'
    return x === y ? b.numero.localeCompare(a.numero) : x < y ? -1 : 1
  })
}

export function painel(lista: Pedido[], hoje: Dia) {
  const decididos = lista.filter((p) => dataDecisao(p))
  const tempos = decididos.map((p) => uteisEntre(p.historico.find((h) => h.para === 'submetido')!.data, dataDecisao(p)!))
  const soma = (l: Pedido[], v: (p: Pedido) => number) => centimos(l.reduce((s, p) => s + v(p), 0))
  const pagos = lista.filter((p) => p.estado === 'pago'), porPagar = lista.filter((p) => p.estado.startsWith('aprovado'))
  const semDecisao = lista.filter((p) => ['submetido', 'em_analise', 'pedido_info'].includes(p.estado))
  const alertas = lista.filter(aberto).map((p) => ({ p, prazo: prazoDe(p, hoje)! })).filter((x) => x.prazo.nivel !== 'normal').sort((a, b) => a.prazo.data.localeCompare(b.prazo.data))
  const refs = [...new Set(lista.map((p) => p.ref))]
  const avarias = refs.map((ref) => {
    const da = lista.filter((p) => p.ref === ref)
    return { ref, nome: nomePeca(ref), aplicavel: peca(ref)?.modelos ?? [], porModelo: Object.fromEntries(modelos.map((m) => [m.id, da.filter((p) => p.modelo === m.id).length])) as Record<Modelo, number>, total: da.length, valor: soma(da, valorPedido) }
  }).sort((a, b) => b.total - a.total || b.valor - a.valor)
  const recusas = new Map<string, number>()
  for (const p of decididos) {
    const titulos = new Set(avaliar(p, lista, hoje).linhas.flatMap((l) => l.resultados).concat(avaliar(p, lista, hoje).geral).filter((r) => r.estado === 'falha' && r.regra !== 'ligacao').map((r) => r.titulo))
    for (const t of titulos) recusas.set(t, (recusas.get(t) ?? 0) + 1)
  }
  const porOficina = [...new Set(lista.map((p) => p.oficina))].map((id) => {
    const da = lista.filter((p) => p.oficina === id), d = da.filter((p) => p.decisao)
    const pedido = soma(d, valorPedido)
    return { id, nome: oficina(id).nome, pedidos: da.length, abertos: da.filter(aberto).length, pago: soma(da.filter((p) => p.estado === 'pago'), (p) => p.decisao!.total), cobertura: pedido ? soma(d, (p) => p.decisao!.total) / pedido : null }
  }).sort((a, b) => b.pedidos - a.pedidos)
  return {
    abertos: lista.filter(aberto).length, alertas,
    tempoMedio: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null, decididos: decididos.length,
    recuperado: soma(pagos, (p) => p.decisao!.total), pagos: pagos.length,
    aprovadoPorPagar: soma(porPagar, (p) => p.decisao!.total), porPagar: porPagar.length,
    estimado: soma(semDecisao, (p) => avaliar(p, lista, hoje).coberto), semDecisao: semDecisao.length,
    recusado: soma(decididos, (p) => valorPedido(p) - p.decisao!.total),
    avarias, recusas: [...recusas].sort((a, b) => b[1] - a[1]), porOficina,
  }
}

/** Uma célula que começa por estes caracteres pode ser executada como fórmula pelo Excel. */
export const celula = (v: string | number) => {
  const t = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}
export function csv(lista: Pedido[], todos: Pedido[], hoje: Dia): string {
  const cab = ['Pedido', 'Estado', 'Oficina', 'Modelo', 'Número de quadro', 'Matrícula', 'Data de venda', 'Entrada na oficina', 'Quilómetros', 'Peça', 'Avaria', 'Valor pedido', 'Valor coberto', 'Situação do valor', 'Prazo', 'Ação em falta']
  const linhas = lista.map((p) => {
    const prazo = prazoDe(p, hoje)
    return [p.numero, estados[p.estado].nome, oficina(p.oficina).nome, nomeModelo(p.modelo), p.vin, p.matricula, p.dataVenda, p.dataAvaria, String(p.km), `${p.ref} ${nomePeca(p.ref)}`, p.descricao, valorPedido(p), p.decisao?.total ?? avaliar(p, todos, hoje).coberto, p.decisao ? 'decidido' : 'estimado', prazo?.data ?? '', prazo ? `${prazo.quem}: ${prazo.oQue}` : '']
  })
  return `\uFEFF${[cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`
}
