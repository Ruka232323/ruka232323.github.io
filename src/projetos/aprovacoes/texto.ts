import { diasEntre } from './calendario'
import { FUNCOES, tituloNo, type Desenho, type Evento, type Motivo, type Organizacao, type Tarefa } from './modelo'

export const nomeDe = (org: Organizacao, id: string | null) => org.pessoas.find((p) => p.id === id)?.nome ?? 'Pessoa desconhecida'
export const quando = (iso: string | Date) => new Date(iso).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')
export const diaCurto = (iso: string | Date) => new Date(iso).toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')

export function porque(motivo: Motivo | 'escalada', titular: string | null, org: Organizacao): string {
  const t = titular ? nomeDe(org, titular) : ''
  switch (motivo) {
    case 'titular': return ''
    case 'delegacao': return `em nome de ${t}, ausente`
    case 'substituto': return t ? `como substituto de ${t}` : 'como substituto'
    case 'superior': return `no lugar de ${t}`
    case 'escalada': return `porque ${t || 'o responsável'} não respondeu a tempo`
  }
}
export function prazo(t: Tarefa, agora: string): { texto: string; cor: string } {
  const d = diasEntre(new Date(new Date(agora).toDateString()), new Date(new Date(t.limite).toDateString()))
  if (t.vencida || new Date(t.limite) <= new Date(agora)) return { texto: 'Prazo ultrapassado', cor: 'mau' }
  return d <= 0 ? { texto: 'Termina hoje', cor: 'atencao' } : d === 1 ? { texto: 'Termina amanhã', cor: 'atencao' } : { texto: `Até ${diaCurto(t.limite)}`, cor: '' }
}

export interface Linha { em: string; texto: string; pessoa: string; comentario?: string; cor?: 'bom' | 'mau' | 'atencao' }
/** Traduz o registo para frases. Passagens automáticas por passos sem nada a dizer ficam de fora. */
export function linhas(eventos: Evento[], org: Organizacao, d: Desenho): Linha[] {
  const n = (id: string) => nomeDe(org, id)
  const passo = (id: string) => { const no = d.nos.find((x) => x.id === id); return no ? tituloNo(no) : 'Passo' }
  const saida: Linha[] = []
  for (const e of eventos) {
    const por = (texto: string, pessoa = '', resto: Partial<Linha> = {}) => saida.push({ em: e.em, texto, pessoa, ...resto })
    switch (e.tipo) {
      case 'submetido': por(`${n(e.por)} submeteu o pedido`, n(e.por)); break
      case 'reenviado': por(`${n(e.por)} corrigiu e voltou a submeter`, n(e.por)); break
      case 'condicao': por(`${passo(e.no)} ${e.resultado ? 'Sim' : 'Não'}`); break
      case 'notificado': por(`Aviso enviado a ${n(e.para)}`, n(e.para)); break
      case 'tarefa': { const m = porque(e.motivo, e.titular, org); por(`Pedida decisão a ${n(e.pessoa)}, ${FUNCOES[e.funcao]}${m && `, ${m}`}`, n(e.pessoa)); break }
      case 'venceu': por(`${n(e.pessoa)} não respondeu dentro do prazo`, n(e.pessoa), { cor: 'atencao' }); break
      case 'passou': por(e.razao === 'prazo' ? `A decisão subiu para ${n(e.para)}` : `${n(e.para)} passou a decidir durante a ausência de ${n(e.de)}`, n(e.para)); break
      case 'decidiu': por(`${n(e.por)} ${e.decisao === 'aprovar' ? 'aprovou' : e.decisao === 'recusar' ? 'recusou' : 'devolveu para correção'}`, n(e.por), { comentario: e.comentario, cor: e.decisao === 'aprovar' ? 'bom' : e.decisao === 'recusar' ? 'mau' : 'atencao' }); break
      case 'dispensada': por(`${n(e.pessoa)} já não precisa de decidir`, n(e.pessoa)); break
      case 'bloqueado': por(`Não há ninguém disponível para decidir "${passo(e.no)}"`, '', { cor: 'mau' }); break
      case 'concluido': por(e.resultado === 'aprovado' ? 'Pedido aprovado' : 'Pedido recusado', '', { cor: e.resultado === 'aprovado' ? 'bom' : 'mau' }); break
      case 'cancelado': por(`${n(e.por)} cancelou o pedido`, n(e.por)); break
      case 'entrou': break
    }
  }
  return saida
}

/** Um texto começado por =, +, - ou @ seria lido como fórmula pelo Excel: leva um apóstrofo à frente. */
export const celula = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`
export const registoCSV = (l: Linha[]) => '\uFEFF' + [['Data', 'Acontecimento', 'Pessoa', 'Comentário'], ...l.map((x) => [quando(x.em), x.texto, x.pessoa, x.comentario ?? ''])].map((c) => c.map(celula).join(';')).join('\r\n')
