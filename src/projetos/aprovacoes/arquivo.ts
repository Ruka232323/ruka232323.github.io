import { maisDiasUteis } from './calendario'
import { arrumar } from './desenho'
import { executar, passarTempo, pendentes, proximaMudanca, Recusa, reconstruir, type Comando } from './motor'
import type { Ausencia, Dados, Desenho, Evento, Fluxo, Organizacao } from './modelo'
import { validar } from './validar'

/** Todo o estado da aplicação. Os pedidos existem apenas como listas de acontecimentos. */
export interface Arquivo { formato: 1; relogio: string; org: Organizacao; fluxos: Fluxo[]; pedidos: Evento[][] }

export const desenhoDe = (a: Arquivo, fluxo: string, versao: number): Desenho => {
  const v = a.fluxos.find((f) => f.id === fluxo)?.versoes.find((x) => x.numero === versao)
  if (!v) throw new Recusa('A versão do fluxo deste pedido já não existe.')
  return v
}
export const ultima = (f: Fluxo) => f.versoes.at(-1)!
const origem = (e: Evento[]) => e[0] as Extract<Evento, { tipo: 'submetido' }>
const desenhoDoPedido = (a: Arquivo, e: Evento[]) => desenhoDe(a, origem(e).fluxo, origem(e).versao)

export function submeter(a: Arquivo, fluxo: string, por: string, dados: Dados): { arquivo: Arquivo; pedido: string } {
  const f = a.fluxos.find((x) => x.id === fluxo)
  if (!f) throw new Recusa('Escolha o tipo de pedido.')
  const agora = new Date(a.relogio)
  const pedido = `P${String(a.pedidos.length + 1).padStart(4, '0')}`
  const v = ultima(f)
  const eventos = executar([], { tipo: 'submeter', pedido, fluxo, versao: v.numero, por, dados: { ...dados, titulo: dados.titulo.trim(), justificacao: dados.justificacao.trim() } }, v, a.org, agora)
  return { arquivo: { ...a, pedidos: [...a.pedidos, eventos] }, pedido }
}
/** O pedido corre sempre com a versão do desenho em que foi submetido. */
export function agir(a: Arquivo, pedido: string, c: Exclude<Comando, { tipo: 'submeter' }>): Arquivo {
  return { ...a, pedidos: a.pedidos.map((e) => (origem(e).pedido === pedido ? [...e, ...executar(e, c, desenhoDoPedido(a, e), a.org, new Date(a.relogio))] : e)) }
}
export function avancar(a: Arquivo, ate: Date): Arquivo {
  const de = new Date(a.relogio)
  if (ate < de) throw new Recusa('O relógio só anda para a frente.')
  return { ...a, relogio: ate.toISOString(), pedidos: a.pedidos.map((e) => { const novos = passarTempo(e, desenhoDoPedido(a, e), a.org, de, ate); return novos.length ? [...e, ...novos] : e }) }
}
export const maisUmDia = (a: Arquivo) => avancar(a, maisDiasUteis(new Date(a.relogio), 1))
export function proximoPrazo(a: Arquivo): Date | null {
  const datas = a.pedidos.map((e) => proximaMudanca(e, desenhoDoPedido(a, e), a.org, new Date(a.relogio))).filter((d) => d !== null)
  return datas.length ? new Date(Math.min(...datas.map(Number))) : null
}
export function mudarAusencias(a: Arquivo, ausencias: Ausencia[]): Arquivo {
  for (const x of ausencias) {
    if (!x.de || !x.ate || x.ate < x.de) throw new Recusa('A data de fim não pode ser anterior à de início.')
    if (x.delegado === x.pessoa || !a.org.pessoas.some((p) => p.id === x.delegado)) throw new Recusa('Escolha outra pessoa para decidir durante a ausência.')
    if (ausencias.some((y) => y !== x && y.pessoa === x.pessoa && y.de <= x.ate && x.de <= y.ate)) throw new Recusa('Já existe uma ausência marcada nessas datas.')
  }
  return avancar({ ...a, org: { ...a.org, ausencias } }, new Date(a.relogio))
}
export const guardarRascunho = (a: Arquivo, fluxo: string, rascunho: Desenho): Arquivo => ({ ...a, fluxos: a.fluxos.map((f) => (f.id === fluxo ? { ...f, rascunho } : f)) })
export function publicar(a: Arquivo, fluxo: string): Arquivo {
  const f = a.fluxos.find((x) => x.id === fluxo)!
  if (validar(f.rascunho, a.org).some((p) => p.nivel === 'erro')) throw new Recusa('Corrija os erros do desenho antes de publicar.')
  return { ...a, fluxos: a.fluxos.map((x) => (x === f ? { ...f, versoes: [...f.versoes, { ...structuredClone(f.rascunho), numero: f.versoes.length + 1, publicadaEm: a.relogio }] } : x)) }
}
export function criarFluxo(a: Arquivo, nome: string, base?: string): { arquivo: Arquivo; id: string } {
  if (nome.trim().length < 3) throw new Recusa('Dê um nome ao fluxo, com pelo menos três letras.')
  if (a.fluxos.some((f) => f.nome.toLowerCase() === nome.trim().toLowerCase())) throw new Recusa('Já existe um fluxo com esse nome.')
  const id = `f${a.fluxos.length + 1}`
  const origem = a.fluxos.find((f) => f.id === base)
  const rascunho: Desenho = origem ? structuredClone(origem.rascunho) : arrumar({
    nos: [{ id: 'n1', x: 0, y: 0, tipo: 'inicio' }, { id: 'n2', x: 0, y: 0, tipo: 'aprovacao', funcao: 'superior', prazo: 2, substituto: 'financeira' }, { id: 'n3', x: 0, y: 0, tipo: 'fim' }],
    ligacoes: [{ de: 'n1', saida: 'seguinte', para: 'n2' }, { de: 'n2', saida: 'seguinte', para: 'n3' }],
  })
  return { id, arquivo: { ...a, fluxos: [...a.fluxos, { id, nome: nome.trim(), versoes: [], rascunho }] } }
}
export const emCurso = (a: Arquivo, fluxo: string) => a.pedidos.map(reconstruir).filter((p) => p.fluxo === fluxo && ['em_curso', 'devolvido', 'bloqueado'].includes(p.situacao)).length
export const aEsperaDe = (a: Arquivo, pessoa: string) => a.pedidos.map(reconstruir).filter((p) => pendentes(p).some((t) => t.pessoa === pessoa)).length
