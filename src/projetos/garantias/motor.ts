import { campanhas, componentes, modelos, peca, type Componente } from './catalogo'
import { somarDias, somarMeses, uteisEntre, type Dia } from './datas'
import { centimos, ultimo, valorLinha, type Linha, type Pedido, type Revisao } from './pedido'
import { versaoEm, type Condicao, type Regra, type Valor, type VersaoRegras } from './regras'
import { examinarVin } from './vin'

export type Factos = Record<string, Valor>
export interface Resultado { regra: string; titulo: string; estado: 'cumpre' | 'falha' | 'limita' | 'dispensada' | 'dispensa'; texto: string }
export interface AvaliacaoLinha { linha: Linha; pedido: number; coberto: number; resultados: Resultado[] }
export interface Avaliacao {
  versao: string
  /** `informacao`: o valor é uma estimativa até a oficina responder. */
  conclusao: 'total' | 'parcial' | 'recusa' | 'informacao'
  geral: Resultado[]
  linhas: AvaliacaoLinha[]
  pedido: number
  coberto: number
  emFalta: string[]
}

export function verifica(c: Condicao, f: Factos): boolean {
  if ('todas' in c) return c.todas.every((x) => verifica(x, f))
  if ('alguma' in c) return c.alguma.some((x) => verifica(x, f))
  if (!(c.facto in f)) throw new Error(`Facto desconhecido: ${c.facto}`)
  const a = f[c.facto]!
  const b = c.valor !== null && typeof c.valor === 'object' ? f[c.valor.facto] : c.valor
  if (b === undefined) throw new Error(`Facto desconhecido em ${c.facto}`)
  if (c.op === '=') return a === b
  if (c.op === '!=') return a !== b
  if (a === null || b === null) return false
  return c.op === '<=' ? a <= b : a >= b
}
const texto = (v: Valor | undefined): string =>
  typeof v === 'number' ? v.toLocaleString('pt-PT', { useGrouping: 'always' as unknown as boolean, maximumFractionDigits: 2 })
    : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : String(v ?? '')
const DINHEIRO = new Set(['valorTabela', 'precoHora', 'tetoConsumiveis'])
const preencher = (modelo: string, f: Factos) => modelo.replace(/\{(\w+)\}/g, (_, k: string) => DINHEIRO.has(k) ? `${Number(f[k]).toFixed(2).replace('.', ',')} €` : texto(f[k]))

/** Percorre o plano de revisões e devolve a primeira falha, se houver. */
export function examinarRevisoes(plano: { primeiraKm: number; primeiraMeses: number; km: number; meses: number }, venda: Dia, feitas: Revisao[], avaria: Dia, km: number, tol: { km: number; dias: number }): { emDia: boolean; texto: string } {
  const lista = feitas.filter((r) => r.data <= avaria).toSorted((a, b) => a.data.localeCompare(b.data))
  let base = { data: venda, km: 0 }
  for (let i = 0; i <= lista.length; i++) {
    const atual = lista[i] ?? { data: avaria, km }
    const limiteKm = base.km + (i === 0 ? plano.primeiraKm : plano.km), limiteDia = somarMeses(base.data, i === 0 ? plano.primeiraMeses : plano.meses)
    const qual = `${i + 1}.ª revisão`
    if (atual.km > limiteKm + tol.km) return { emDia: false, texto: `A ${qual} era devida aos ${texto(limiteKm)} km e ${i < lista.length ? `foi feita aos ${texto(atual.km)} km` : 'não foi feita'}.` }
    if (atual.data > somarDias(limiteDia, tol.dias)) return { emDia: false, texto: `A ${qual} era devida até ${texto(limiteDia)} e ${i < lista.length ? `foi feita em ${texto(atual.data)}` : 'não foi feita'}.` }
    base = atual
  }
  return { emDia: true, texto: lista.length ? `${lista.length} ${lista.length === 1 ? 'revisão feita' : 'revisões feitas'} dentro do plano.` : 'Ainda não era devida nenhuma revisão.' }
}

/** Reparações da mesma peça, no mesmo veículo, já aprovadas antes deste pedido. */
export function reparacoesAnteriores(p: Pedido, todos: Pedido[]): Dia[] {
  return todos.filter((o) => o.numero !== p.numero && o.vin === p.vin && o.ref === p.ref && o.dataAvaria < p.dataAvaria && (o.estado === 'pago' || o.estado.startsWith('aprovado')))
    .map((o) => o.dataAvaria).sort()
}

function aplicar(regras: Regra[], f: Factos) {
  const resultados: Resultado[] = []
  const dispensadas = new Map<string, string>()
  let recusa = false, pede = false, limite = Infinity
  for (const r of regras) {
    if (r.efeito.tipo !== 'dispensar' || (r.quando && !verifica(r.quando, f)) || !verifica(r.exige, f)) continue
    for (const id of r.efeito.regras) dispensadas.set(id, r.titulo.toLowerCase())
    resultados.push({ regra: r.id, titulo: r.titulo, estado: 'dispensa', texto: preencher(r.cumpre, f) })
  }
  for (const r of regras) {
    if (r.efeito.tipo === 'dispensar' || (r.quando && !verifica(r.quando, f))) continue
    const ok = verifica(r.exige, f)
    if (!ok && dispensadas.has(r.id)) {
      resultados.push({ regra: r.id, titulo: r.titulo, estado: 'dispensada', texto: `Não conta: ${dispensadas.get(r.id)}. ${preencher(r.falha, f)}` })
      continue
    }
    if (!ok && r.efeito.tipo === 'recusar') recusa = true
    if (!ok && r.efeito.tipo === 'pedir') pede = true
    if (!ok && r.efeito.tipo === 'limitar') limite = Math.min(limite, Number(f[r.efeito.ate]))
    resultados.push({ regra: r.id, titulo: r.titulo, estado: ok ? 'cumpre' : r.efeito.tipo === 'limitar' ? 'limita' : 'falha', texto: preencher(ok ? r.cumpre : r.falha, f) })
  }
  return { resultados, recusa, pede, limite }
}

export function avaliar(p: Pedido, todos: Pedido[], hoje: Dia, versao: VersaoRegras = versaoEm(p.dataAvaria)): Avaliacao {
  const par = versao.parametros
  const vin = examinarVin(p.vin)
  const plano = modelos.find((m) => m.id === p.modelo)!.revisao
  const rev = examinarRevisoes(plano, p.dataVenda, p.revisoes, p.dataAvaria, p.km, { km: par.toleranciaKm, dias: par.toleranciaDias })
  const iguais = reparacoesAnteriores(p, todos)
  const recentes = iguais.filter((d) => somarMeses(d, par.garantiaPecaMeses) >= p.dataAvaria)
  const base: Factos = {
    ...par,
    vinValido: vin.valido,
    vinTexto: !vin.valido ? vin.motivo : vin.controlo === 'confirmado' ? 'Formato e algarismo de controlo confirmados.' : 'Formato confirmado. Nesta origem o algarismo de controlo não é obrigatório.',
    // Um pedido corrigido e submetido outra vez conta desde a primeira submissão.
    diasAteSubmissao: uteisEntre(p.dataAvaria, p.historico.find((h) => h.para === 'submetido')?.data ?? (p.estado === 'rascunho' ? hoje : ultimo(p, 'em_analise') ?? hoje)),
    fotos: p.fotos.length, temRelatorio: p.relatorio.trim().length >= 20,
    reparacoesIguais: iguais.length, dataAvaria: p.dataAvaria, km: p.km, revisoesEmDia: rev.emDia, revisoesTexto: rev.texto,
    fimDesgaste: somarMeses(p.dataVenda, par.desgasteMeses),
  }
  const geral = aplicar(versao.regras.filter((r) => r.ambito === 'pedido'), base)
  const daLinha = versao.regras.filter((r) => r.ambito === 'linha')
  const cobertas = new Set<string>()

  const examinar = (l: Linha): AvaliacaoLinha => {
    const pc = peca(l.ref)
    const grupo: Componente = pc?.componente ?? 'acabamentos'
    const prazo = versao.prazos[grupo]
    const campanha = vin.valido && campanhas.find((c) => c.modelo === p.modelo && c.ref === l.ref && c.desde <= p.dataAvaria && vin.serie >= c.serieDe && vin.serie <= c.serieAte)
    const pedido = valorLinha(l)
    const tabela = l.tipo === 'peca' ? l.quantidade * (pc?.preco ?? 0) : Math.min(l.quantidade, pc?.horas ?? 0) * Math.min(l.preco, par.precoHora)
    const f: Factos = {
      ...base, tipo: l.tipo, grupo, componente: componentes[grupo], desgaste: pc?.desgaste ?? false, quantidade: l.quantidade,
      prazoMeses: prazo.meses, fimPrazo: somarMeses(p.dataVenda, prazo.meses), limiteKm: prazo.km,
      campanha: campanha ? `${campanha.id} (${campanha.titulo.toLowerCase()})` : null,
      reparacoesRecentes: l.ref === p.ref ? recentes.length : 0, ultimaReparacao: recentes.at(-1) ?? null,
      temPeca: p.linhas.some((x) => x.tipo === 'peca' && x.ref === l.ref), pecaCoberta: cobertas.has(l.ref),
      valorPedido: pedido, valorTabela: centimos(tabela), horasPadrao: pc?.horas ?? 0,
    }
    const r = aplicar(daLinha, f)
    const coberto = r.recusa || geral.recusa ? 0 : centimos(Math.min(pedido, r.limite))
    if (l.tipo === 'peca' && !r.recusa) cobertas.add(l.ref)
    return { linha: l, pedido, coberto, resultados: r.resultados }
  }
  // Primeiro as peças: a mão de obra e os consumíveis dependem delas.
  const feitas = new Map<string, AvaliacaoLinha>()
  for (const l of p.linhas.toSorted((a, b) => Number(b.tipo === 'peca') - Number(a.tipo === 'peca'))) feitas.set(l.id, examinar(l))
  const linhas = p.linhas.map((l) => feitas.get(l.id)!)
  const pedido = centimos(linhas.reduce((s, l) => s + l.pedido, 0)), coberto = centimos(linhas.reduce((s, l) => s + l.coberto, 0))
  return {
    versao: versao.id, geral: geral.resultados, linhas, pedido, coberto,
    emFalta: geral.resultados.filter((r) => r.estado === 'falha' && versao.regras.find((x) => x.id === r.regra)!.efeito.tipo === 'pedir').map((r) => `${r.titulo}. ${r.texto}`),
    conclusao: geral.recusa || (pedido > 0 && coberto === 0) ? 'recusa' : geral.pede ? 'informacao' : coberto < pedido ? 'parcial' : 'total',
  }
}
