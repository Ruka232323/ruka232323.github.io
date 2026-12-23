import { agir, avancar, submeter, type Arquivo } from './arquivo'
import { diaISO, diaUtil, maisDias, maisDiasUteis } from './calendario'
import { arrumar } from './desenho'
import { pendentes, reconstruir } from './motor'
import type { Dados, Decisao, Desenho, Ligacao, No, Organizacao, Pessoa } from './modelo'

export const PESSOAS: Pessoa[] = [
  { id: 'helena', nome: 'Helena Prates', cargo: 'Administradora', departamento: 'Administração', superior: null, funcao: 'administracao' },
  { id: 'rui', nome: 'Rui Falcato', cargo: 'Diretor financeiro', departamento: 'Financeiro', superior: 'helena', funcao: 'financeira' },
  { id: 'marta', nome: 'Marta Leal', cargo: 'Controladora de gestão', departamento: 'Financeiro', superior: 'rui', funcao: 'controlo' },
  { id: 'tiago', nome: 'Tiago Serra', cargo: 'Responsável de compras', departamento: 'Financeiro', superior: 'rui', funcao: 'compras' },
  { id: 'sofia', nome: 'Sofia Abrantes', cargo: 'Responsável de informática', departamento: 'Informática', superior: 'rui', funcao: 'ti' },
  { id: 'ines', nome: 'Inês Carmo', cargo: 'Chefe de operações', departamento: 'Operações', superior: 'helena', funcao: null },
  { id: 'vasco', nome: 'Vasco Nobre', cargo: 'Chefe comercial', departamento: 'Comercial', superior: 'helena', funcao: null },
  { id: 'lara', nome: 'Lara Pimentel', cargo: 'Técnica de operações', departamento: 'Operações', superior: 'ines', funcao: null },
  { id: 'pedro', nome: 'Pedro Quintas', cargo: 'Comercial', departamento: 'Comercial', superior: 'vasco', funcao: null },
]

type SemPosicao = No extends infer N ? (N extends No ? Omit<N, 'x' | 'y'> : never) : never
/** "a>b" liga a seguir, "a+b" liga o sim e "a-b" liga o não. */
const montar = (nos: SemPosicao[], ligacoes: string): Desenho => arrumar({
  nos: nos.map((n) => ({ ...n, x: 0, y: 0 }) as No),
  ligacoes: ligacoes.split(' ').map((l): Ligacao => { const m = /^(\w+)([>+-])(\w+)$/.exec(l)!; return { de: m[1]!, saida: m[2] === '>' ? 'seguinte' : m[2] === '+' ? 'sim' : 'nao', para: m[3]! } }),
})
const compras = (limite: string) => montar([
  { id: 'n1', tipo: 'inicio' },
  { id: 'n2', tipo: 'aprovacao', funcao: 'superior', prazo: 2, substituto: 'financeira' },
  { id: 'n3', tipo: 'condicao', campo: 'valor', valor: limite },
  { id: 'n4', tipo: 'paralelo', funcoes: ['compras', 'controlo'], regra: 'todos', prazo: 3, substituto: 'administracao' },
  { id: 'n5', tipo: 'condicao', campo: 'valor', valor: '10000' },
  { id: 'n6', tipo: 'aprovacao', funcao: 'administracao', prazo: 3, substituto: 'financeira' },
  { id: 'n7', tipo: 'notificacao', para: 'requerente' },
  { id: 'n8', tipo: 'fim' },
], 'n1>n2 n2>n3 n3+n4 n3-n7 n4>n5 n5+n6 n5-n7 n6>n7 n7>n8')
const deslocacoes = () => montar([
  { id: 'n1', tipo: 'inicio' },
  { id: 'n2', tipo: 'condicao', campo: 'valor', valor: '50' },
  { id: 'n3', tipo: 'aprovacao', funcao: 'superior', prazo: 3, substituto: 'financeira' },
  { id: 'n4', tipo: 'condicao', campo: 'valor', valor: '500' },
  { id: 'n5', tipo: 'paralelo', funcoes: ['controlo', 'financeira'], regra: 'qualquer', prazo: 2, substituto: 'administracao' },
  { id: 'n6', tipo: 'notificacao', para: 'controlo' },
  { id: 'n7', tipo: 'fim' },
], 'n1>n2 n2+n3 n2-n6 n3>n4 n4+n5 n4-n6 n5>n6 n6>n7')
const contratos = () => montar([
  { id: 'n1', tipo: 'inicio' },
  { id: 'n2', tipo: 'aprovacao', funcao: 'superior', prazo: 2, substituto: 'financeira' },
  { id: 'n3', tipo: 'condicao', campo: 'categoria', valor: 'Software' },
  { id: 'n4', tipo: 'aprovacao', funcao: 'ti', prazo: 2, substituto: 'controlo' },
  { id: 'n5', tipo: 'aprovacao', funcao: 'compras', prazo: 3, substituto: 'financeira' },
  { id: 'n6', tipo: 'aprovacao', funcao: 'financeira', prazo: 2, substituto: 'administracao' },
  { id: 'n7', tipo: 'notificacao', para: 'compras' },
  { id: 'n8', tipo: 'fim' },
], 'n1>n2 n2>n3 n3+n4 n3-n5 n4>n6 n5>n6 n6>n7 n7>n8')

/** Dados de exemplo produzidos pelo próprio motor, com o relógio a andar desde há dez dias úteis. */
export function criarExemplo(agora: Date): Arquivo {
  let hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 10)
  while (!diaUtil(hoje)) hoje = maisDias(hoje, -1)
  const ha = (n: number, hora: number, minutos = 0) => { const d = n ? maisDiasUteis(hoje, -n) : new Date(hoje); d.setHours(hora, minutos); return d }
  const org: Organizacao = { pessoas: PESSOAS, ausencias: [{ pessoa: 'marta', de: diaISO(ha(2, 0)), ate: diaISO(maisDiasUteis(hoje, 3)), delegado: 'rui' }] }
  const versao = (d: Desenho, numero: number, dias: number) => ({ ...d, numero, publicadaEm: ha(dias, 9).toISOString() })
  const c1 = compras('2000'), c2 = compras('1000'), v = deslocacoes(), k = contratos()
  let a: Arquivo = {
    formato: 1, relogio: ha(11, 9).toISOString(), org, pedidos: [],
    fluxos: [
      { id: 'compras', nome: 'Compra de material e equipamento', versoes: [versao(c1, 1, 60)], rascunho: c2 },
      { id: 'deslocacoes', nome: 'Despesa de deslocação', versoes: [versao(v, 1, 60)], rascunho: v },
      { id: 'contratos', nome: 'Contrato de serviços ou software', versoes: [versao(k, 1, 60)], rascunho: k },
    ],
  }
  const em = (n: number, hora: number, minutos = 0) => { a = avancar(a, ha(n, hora, minutos)) }
  const pedir = (fluxo: string, por: string, titulo: string, valor: number, categoria: string, justificacao: string) => {
    const dados: Dados = { titulo, valor, categoria, justificacao, departamento: PESSOAS.find((p) => p.id === por)!.departamento }
    const r = submeter(a, fluxo, por, dados)
    a = r.arquivo
    return r.pedido
  }
  const responder = (pedido: string, por: string, decisao: Decisao = 'aprovar', comentario = '') => {
    const t = pendentes(reconstruir(a.pedidos.find((e) => reconstruir(e).id === pedido)!)).find((x) => x.pessoa === por)!
    a = agir(a, pedido, { tipo: 'decidir', tarefa: t.id, por, decisao, comentario })
  }
  em(10, 9, 20); const cadeiras = pedir('compras', 'lara', 'Cadeiras para a sala de formação', 1680, 'Material de escritório', 'Substituem seis cadeiras partidas.')
  em(10, 15, 5); responder(cadeiras, 'ines')
  em(9, 10); const feira = pedir('contratos', 'vasco', 'Montagem do espaço na feira do setor', 6400, 'Serviços', 'Três dias, com montagem e desmontagem.')
  em(8, 11, 30); responder(feira, 'helena')
  em(8, 16); const viagem = pedir('deslocacoes', 'pedro', 'Visita a clientes no Algarve', 412, 'Deslocações', 'Duas noites e portagens.')
  em(7, 9, 45); responder(viagem, 'vasco', 'aprovar', 'Juntar os recibos ao relatório.')
  em(7, 14); responder(feira, 'tiago', 'aprovar', 'Pedidas três propostas. Esta é a mais baixa.')
  em(6, 10, 10); const prateleiras = pedir('compras', 'lara', 'Estantes para o armazém', 1850, 'Equipamento', 'Aumentar a capacidade da zona de receção.')
  em(6, 11); a = { ...a, fluxos: a.fluxos.map((f) => (f.id === 'compras' ? { ...f, versoes: [...f.versoes, versao(c2, 2, 6)] } : f)) }
  em(6, 12); responder(feira, 'rui', 'recusar', 'Fora do orçamento deste trimestre. Voltar a pedir em janeiro.')
  em(5, 9, 15); const empilhador = pedir('compras', 'lara', 'Empilhador elétrico usado', 12800, 'Equipamento', 'O atual está parado duas vezes por mês para reparação.')
  em(5, 16, 40); responder(empilhador, 'ines', 'aprovar', 'Confirmo a necessidade. Ver garantia de um ano.')
  em(4, 10); const licencas = pedir('contratos', 'pedro', 'Licenças do programa de propostas', 1450, 'Software', 'Cinco utilizadores, renovação anual.')
  em(4, 11, 20); responder(empilhador, 'tiago', 'aprovar', 'Preço validado com dois fornecedores.')
  em(3, 9, 30); responder(licencas, 'vasco')
  em(3, 15); const formacao = pedir('contratos', 'ines', 'Formação em segurança no trabalho', 2300, 'Serviços', 'Obrigatória para doze pessoas.')
  em(2, 10, 30); responder(formacao, 'helena')
  em(2, 11); const monitores = pedir('compras', 'sofia', 'Monitores para o atendimento', 2150, 'Equipamento', 'Oito postos de trabalho.')
  em(2, 17); responder(monitores, 'rui', 'devolver', 'Falta a proposta do segundo fornecedor.')
  em(1, 9, 40); const hotel = pedir('deslocacoes', 'vasco', 'Reunião com fornecedor em Madrid', 780, 'Deslocações', 'Voo e uma noite.')
  em(1, 15); responder(hotel, 'helena')
  em(0, 9, 10); pedir('compras', 'pedro', 'Tablets para visitas comerciais', 3200, 'Equipamento', 'Mostrar propostas no local.')
  em(0, 10)
  void prateleiras
  return a
}
