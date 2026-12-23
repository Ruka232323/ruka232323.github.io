export type Funcao = 'superior' | 'compras' | 'controlo' | 'ti' | 'financeira' | 'administracao'
export const FUNCOES: Record<Funcao, string> = { superior: 'Superior direto', compras: 'Compras', controlo: 'Controlo de gestão', ti: 'Informática', financeira: 'Direção financeira', administracao: 'Administração' }
export const DEPARTAMENTOS = ['Operações', 'Comercial', 'Financeiro', 'Informática', 'Administração'] as const
export const CATEGORIAS = ['Equipamento', 'Material de escritório', 'Software', 'Serviços', 'Deslocações'] as const

export interface Pessoa { id: string; nome: string; cargo: string; departamento: string; superior: string | null; funcao: Exclude<Funcao, 'superior'> | null }
/** Dias completos, de e até incluídos, no formato AAAA-MM-DD. */
export interface Ausencia { pessoa: string; de: string; ate: string; delegado: string }
export interface Organizacao { pessoas: Pessoa[]; ausencias: Ausencia[] }

interface Base { id: string; x: number; y: number }
export type No = Base & (
  | { tipo: 'inicio' }
  | { tipo: 'aprovacao'; funcao: Funcao; prazo: number; substituto: Funcao | '' }
  | { tipo: 'paralelo'; funcoes: Funcao[]; regra: 'todos' | 'qualquer'; prazo: number; substituto: Funcao | '' }
  | { tipo: 'condicao'; campo: 'valor' | 'departamento' | 'categoria'; valor: string }
  | { tipo: 'notificacao'; para: Funcao | 'requerente' }
  | { tipo: 'fim' })
export type TipoNo = No['tipo']
export type Saida = 'seguinte' | 'sim' | 'nao'
export interface Ligacao { de: string; saida: Saida; para: string }
export interface Desenho { nos: No[]; ligacoes: Ligacao[] }
export interface Versao extends Desenho { numero: number; publicadaEm: string }
/** Cada versão publicada fica guardada para sempre: há pedidos que ainda dependem dela. */
export interface Fluxo { id: string; nome: string; versoes: Versao[]; rascunho: Desenho }

export const saidasDe = (n: No): Saida[] => (n.tipo === 'fim' ? [] : n.tipo === 'condicao' ? ['sim', 'nao'] : ['seguinte'])
export const NOME_SAIDA: Record<Saida, string> = { seguinte: 'A seguir', sim: 'Se sim', nao: 'Se não' }
export const TIPOS: Record<TipoNo, string> = { inicio: 'Início', aprovacao: 'Aprovação', paralelo: 'Aprovação em paralelo', condicao: 'Condição', notificacao: 'Notificação', fim: 'Fim' }
export const seguinte = (d: Desenho, no: string, saida: Saida) => d.ligacoes.find((l) => l.de === no && l.saida === saida)?.para

export function tituloNo(n: No): string {
  switch (n.tipo) {
    case 'inicio': return 'Pedido submetido'
    case 'fim': return 'Pedido aprovado'
    case 'aprovacao': return FUNCOES[n.funcao] ?? 'Aprovação sem função'
    case 'paralelo': return n.funcoes.length ? n.funcoes.map((f) => FUNCOES[f]).join(n.regra === 'todos' ? ' e ' : ' ou ') : 'Paralelo sem aprovadores'
    case 'condicao': return n.campo === 'valor' ? `Valor acima de ${Number(n.valor || 0).toLocaleString('pt-PT', { useGrouping: 'always' as unknown as boolean })} €?` : `${n.campo === 'departamento' ? 'Departamento' : 'Categoria'}: ${n.valor || 'por escolher'}?`
    case 'notificacao': return `Avisar ${n.para === 'requerente' ? 'quem pediu' : FUNCOES[n.para]}`
  }
}
const dias = (n: number) => `${n} ${n === 1 ? 'dia útil' : 'dias úteis'}`
export function detalheNo(n: No): string {
  if (n.tipo === 'aprovacao') return `Aprova em ${dias(n.prazo)}`
  if (n.tipo === 'paralelo') return `${n.regra === 'todos' ? 'Todos aprovam' : 'Basta um'}, em ${dias(n.prazo)}`
  return n.tipo === 'inicio' || n.tipo === 'fim' ? '' : TIPOS[n.tipo]
}

export interface Dados { titulo: string; justificacao: string; valor: number; departamento: string; categoria: string }
export type Decisao = 'aprovar' | 'recusar' | 'devolver'
export type Motivo = 'titular' | 'delegacao' | 'substituto' | 'superior'

/** Tudo o que acontece a um pedido. O estado nunca é guardado: é sempre reconstruído a partir desta lista. */
export type Evento = { em: string } & (
  | { tipo: 'submetido'; pedido: string; fluxo: string; versao: number; por: string; dados: Dados }
  | { tipo: 'reenviado'; por: string; dados: Dados }
  | { tipo: 'entrou'; no: string }
  | { tipo: 'condicao'; no: string; resultado: boolean }
  | { tipo: 'notificado'; no: string; para: string }
  | { tipo: 'tarefa'; tarefa: string; no: string; funcao: Funcao; pessoa: string; titular: string | null; motivo: Motivo; limite: string }
  | { tipo: 'venceu'; tarefa: string; pessoa: string }
  | { tipo: 'passou'; tarefa: string; de: string; para: string; razao: 'prazo' | 'ausencia'; limite: string }
  | { tipo: 'decidiu'; tarefa: string; por: string; decisao: Decisao; comentario: string }
  | { tipo: 'dispensada'; tarefa: string; pessoa: string }
  | { tipo: 'bloqueado'; no: string }
  | { tipo: 'concluido'; resultado: 'aprovado' | 'recusado' }
  | { tipo: 'cancelado'; por: string })

export type Situacao = 'em_curso' | 'devolvido' | 'bloqueado' | 'aprovado' | 'recusado' | 'cancelado'
export const SITUACOES: Record<Situacao, { nome: string; cor: string }> = {
  em_curso: { nome: 'Em curso', cor: 'info' }, devolvido: { nome: 'Devolvido', cor: 'atencao' }, bloqueado: { nome: 'Sem decisor', cor: 'mau' },
  aprovado: { nome: 'Aprovado', cor: 'bom' }, recusado: { nome: 'Recusado', cor: 'mau' }, cancelado: { nome: 'Cancelado', cor: '' },
}
export interface Tarefa { id: string; no: string; funcao: Funcao; pessoa: string; titular: string | null; motivo: Motivo | 'escalada'; limite: string; vencida: boolean; situacao: 'pendente' | 'aprovada' | 'recusada' | 'devolvida' | 'dispensada' }
export interface Pedido {
  id: string; fluxo: string; versao: number; requerente: string; dados: Dados; submetidoEm: string; atualizadoEm: string
  situacao: Situacao; no: string | null
  /** Passos percorridos e tarefas da volta atual. Uma correção recomeça as duas listas. */
  percurso: string[]; tarefas: Tarefa[]; volta: number; criadas: number
}
