import { numero } from '../../comum/ui'
import { modelos } from './modelos'
import type { Artigo } from './tipos'
import type { Plano, Simulacao, Situacao } from './politica'
import type { Analise } from './validacao'

const un = (v: number) => numero(Math.round(v))
const pc = (v: number, casas = 0) => `${numero(v * 100, casas)}%`
export const nomeSituacao = (p: Plano) => p.situacao === 'encomendar' ? 'Encomendar hoje' : p.situacao === 'excesso' ? 'Excesso' : p.dias >= 364 ? 'Mais de um ano' : `Em ${p.dias} ${p.dias === 1 ? 'dia' : 'dias'}`
export const tomSituacao: Record<Situacao, string> = { encomendar: 'mau', breve: 'atencao', ok: '', excesso: 'info' }

export function sugestao(a: Artigo, p: Plano, nivel: number, prazoDias: number): { titulo: string; texto: string } {
  const tem = a.encomendado ? `Tem ${un(a.stock)} em stock e ${un(a.encomendado)} a caminho` : `Tem ${un(a.stock)} em stock`
  const base = `Até chegar uma encomenda (${prazoDias} dias) deve vender cerca de ${un(p.procura)}. Mais ${un(p.seguranca)} de reserva cobrem os desvios em ${pc(nivel)} das reposições.`
  if (p.situacao === 'encomendar') return { titulo: `Encomendar ${un(p.encomendar)} unidades hoje`, texto: `${tem}. ${base}` }
  if (p.situacao === 'excesso') return { titulo: `Não encomendar: há ${un(p.excesso)} unidades a mais`, texto: `${tem}, o que chega para ${p.coberturaSemanas >= 77 ? 'mais de um ano e meio' : `${un(p.coberturaSemanas)} semanas`} ao ritmo previsto. ${base}` }
  return { titulo: `Encomendar dentro de ${p.dias} ${p.dias === 1 ? 'dia' : 'dias'}`, texto: `${tem}. ${base} O stock chega a esse ponto daqui a ${p.dias} ${p.dias === 1 ? 'dia' : 'dias'}.` }
}
export function veredicto(an: Analise): { tom: 'bom' | 'atencao'; texto: string } {
  const nome = modelos[an.escolhido].nome
  if (an.escolhido === 'ingenuo') return { tom: 'atencao', texto: 'Nenhum modelo errou menos do que repetir o ano anterior. Usa-se por isso o método ingénuo.' }
  if (!an.ganhou) return { tom: 'atencao', texto: `${nome} foi o melhor na escolha, mas nas semanas de prova não ganhou: errou mais ${pc(Math.max(0, -an.melhoria))} do que repetir o ano anterior. Use esta previsão com reserva.` }
  return { tom: 'bom', texto: `${nome} errou menos ${pc(an.melhoria)} do que repetir o ano anterior, medido em semanas que não serviram para o escolher.` }
}
export function lerSimulacao(s: Simulacao, nivel: number): { tom: 'bom' | 'atencao'; texto: string } {
  if (!s.ciclos) return { tom: 'atencao', texto: 'Com este stock não foi preciso repor nenhuma vez durante o ano simulado.' }
  const t = `Em ${numero(s.corridas)} anos simulados, ${pc(s.servico, 1)} das reposições chegaram sem faltar stock (pedido: ${pc(nivel)}).`
  return s.servico < nivel - 0.03 ? { tom: 'atencao', texto: `${t} Fica abaixo do pedido: a previsão erra mais nas semanas de maior venda. Um nível de serviço mais alto compensa.` } : { tom: 'bom', texto: t }
}
