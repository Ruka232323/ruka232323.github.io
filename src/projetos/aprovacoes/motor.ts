import { diaISO, maisDias, maisDiasUteis } from './calendario'
import { seguinte, type Dados, type Decisao, type Desenho, type Evento, type Funcao, type Motivo, type No, type Organizacao, type Pedido, type Tarefa } from './modelo'

/** Uma ação que as regras não permitem, com uma frase para mostrar a quem a tentou. */
export class Recusa extends Error {}

/** Aplica um acontecimento. Não decide nada: só conta o que já aconteceu. */
export function aplicar(p: Pedido | null, e: Evento): Pedido {
  if (e.tipo === 'submetido') return { id: e.pedido, fluxo: e.fluxo, versao: e.versao, requerente: e.por, dados: e.dados, submetidoEm: e.em, atualizadoEm: e.em, situacao: 'em_curso', no: null, percurso: [], tarefas: [], volta: 1, criadas: 0 }
  if (!p) throw new Error('O registo de um pedido começa sempre pela submissão.')
  const q = { ...p, atualizadoEm: e.em }
  const tarefa = (id: string, mudar: Partial<Tarefa>) => q.tarefas.map((t) => (t.id === id ? { ...t, ...mudar } : t))
  switch (e.tipo) {
    case 'reenviado': return { ...q, dados: e.dados, situacao: 'em_curso', no: null, percurso: [], tarefas: [], volta: q.volta + 1 }
    case 'entrou': return { ...q, situacao: 'em_curso', no: e.no, percurso: [...q.percurso, e.no] }
    case 'condicao': case 'notificado': return q
    case 'tarefa': return { ...q, situacao: 'em_curso', criadas: q.criadas + 1, tarefas: [...q.tarefas, { id: e.tarefa, no: e.no, funcao: e.funcao, pessoa: e.pessoa, titular: e.titular, motivo: e.motivo, limite: e.limite, vencida: false, situacao: 'pendente' }] }
    case 'venceu': return { ...q, tarefas: tarefa(e.tarefa, { vencida: true }) }
    case 'passou': return { ...q, tarefas: tarefa(e.tarefa, { pessoa: e.para, limite: e.limite, vencida: e.razao === 'prazo' ? false : q.tarefas.find((t) => t.id === e.tarefa)!.vencida, motivo: e.razao === 'prazo' ? 'escalada' : 'delegacao' }) }
    case 'decidiu': return { ...q, situacao: e.decisao === 'devolver' ? 'devolvido' : q.situacao, tarefas: tarefa(e.tarefa, { situacao: e.decisao === 'aprovar' ? 'aprovada' : e.decisao === 'recusar' ? 'recusada' : 'devolvida' }) }
    case 'dispensada': return { ...q, tarefas: tarefa(e.tarefa, { situacao: 'dispensada' }) }
    case 'bloqueado': return { ...q, situacao: 'bloqueado' }
    case 'concluido': return { ...q, situacao: e.resultado }
    case 'cancelado': return { ...q, situacao: 'cancelado' }
  }
}
export const reconstruir = (eventos: Evento[]): Pedido => eventos.reduce<Pedido | null>(aplicar, null)!
export const pendentes = (p: Pedido) => (p.situacao === 'em_curso' ? p.tarefas.filter((t) => t.situacao === 'pendente') : [])

export const ausenciaEm = (org: Organizacao, pessoa: string, quando: Date) => {
  const dia = diaISO(quando)
  return org.ausencias.find((a) => a.pessoa === pessoa && a.de <= dia && dia <= a.ate)
}
const pessoa = (org: Organizacao, id: string | null | undefined) => org.pessoas.find((p) => p.id === id)
const titularDe = (org: Organizacao, f: Funcao, requerente: string) => (f === 'superior' ? pessoa(org, pessoa(org, requerente)?.superior) : org.pessoas.find((p) => p.funcao === f))

/** Segue a delegação de quem está ausente, mesmo que o delegado também esteja, sem andar em círculos. */
function presente(org: Organizacao, id: string, quando: Date, serve: (id: string) => boolean): string | null {
  const vistos = new Set<string>()
  let atual: string | undefined = id
  while (atual && !vistos.has(atual)) {
    vistos.add(atual)
    const a = ausenciaEm(org, atual, quando)
    if (!a) return serve(atual) ? atual : null
    atual = a.delegado
  }
  return null
}
/** Sobe a hierarquia até encontrar alguém que possa decidir. */
function acima(org: Organizacao, id: string | undefined, quando: Date, serve: (id: string) => boolean): string | null {
  const vistos = new Set<string>()
  for (let s = pessoa(org, id)?.superior; s && !vistos.has(s); s = pessoa(org, s)?.superior) {
    vistos.add(s)
    const quem = presente(org, s, quando, serve)
    if (quem) return quem
  }
  return null
}

export interface Escolha { pessoa: string; titular: string | null; motivo: Motivo }
/**
 * Quem decide um passo. Por ordem: o titular da função, quem o substitui por delegação,
 * o substituto indicado no desenho e, por fim, a hierarquia. Quem fez o pedido nunca entra.
 */
export function escolher(org: Organizacao, funcao: Funcao, substituto: Funcao | '', requerente: string, quando: Date, excluir: string[] = []): Escolha | null {
  const serve = (id: string) => id !== requerente && !excluir.includes(id)
  const titular = titularDe(org, funcao, requerente)
  if (titular && titular.id !== requerente) {
    const quem = presente(org, titular.id, quando, serve)
    if (quem) return { pessoa: quem, titular: titular.id, motivo: quem === titular.id ? 'titular' : 'delegacao' }
  }
  const outro = substituto ? titularDe(org, substituto, requerente) : undefined
  const suplente = outro && presente(org, outro.id, quando, serve)
  if (suplente) return { pessoa: suplente, titular: titular?.id ?? null, motivo: 'substituto' }
  const superior = acima(org, titular?.id, quando, serve)
  return superior ? { pessoa: superior, titular: titular!.id, motivo: 'superior' } : null
}

export function avaliar(n: Extract<No, { tipo: 'condicao' }>, d: Dados): boolean {
  return n.campo === 'valor' ? d.valor > Number(n.valor) : d[n.campo] === n.valor
}

export type Comando =
  | { tipo: 'submeter'; pedido: string; fluxo: string; versao: number; por: string; dados: Dados }
  | { tipo: 'reenviar'; por: string; dados: Dados }
  | { tipo: 'decidir'; tarefa: string; por: string; decisao: Decisao; comentario: string }
  | { tipo: 'cancelar'; por: string }

export function conferirDados(d: Dados) {
  if (d.titulo.trim().length < 3) throw new Recusa('Escreva o que pretende comprar ou pagar.')
  if (!Number.isFinite(d.valor) || d.valor <= 0 || d.valor > 10_000_000) throw new Recusa('Indique um valor maior do que zero.')
}

/** Uma execução: recebe o pedido como está, acrescenta acontecimentos e nunca altera os anteriores. */
class Execucao {
  readonly novos: Evento[] = []
  constructor(public p: Pedido | null, readonly d: Desenho, readonly org: Organizacao, public agora: Date) {}

  emitir(e: { [K in Evento['tipo']]: Omit<Extract<Evento, { tipo: K }>, 'em'> }[Evento['tipo']]) {
    const evento = { ...e, em: this.agora.toISOString() } as Evento
    this.novos.push(evento)
    this.p = aplicar(this.p, evento)
  }
  no(id: string) {
    const n = this.d.nos.find((x) => x.id === id)
    if (!n) throw new Recusa('O desenho deste fluxo está incompleto.')
    return n
  }
  arrancar() { this.entrar(this.d.nos.find((n) => n.tipo === 'inicio')?.id) }
  /** Avança sozinho até um passo que precise de uma pessoa, ou até ao fim. */
  entrar(id: string | undefined) {
    for (let guarda = 0; id !== undefined; guarda++) {
      if (guarda > this.d.nos.length) throw new Recusa('O desenho deste fluxo volta ao mesmo passo.')
      const n = this.no(id)
      this.emitir({ tipo: 'entrou', no: n.id })
      if (n.tipo === 'fim') return this.emitir({ tipo: 'concluido', resultado: 'aprovado' })
      if (n.tipo === 'aprovacao' || n.tipo === 'paralelo') return this.pedirAprovacao(n)
      let saida: 'seguinte' | 'sim' | 'nao' = 'seguinte'
      if (n.tipo === 'condicao') {
        const resultado = avaliar(n, this.p!.dados)
        this.emitir({ tipo: 'condicao', no: n.id, resultado })
        saida = resultado ? 'sim' : 'nao'
      }
      if (n.tipo === 'notificacao') {
        const quem = n.para === 'requerente' ? this.p!.requerente : titularDe(this.org, n.para, this.p!.requerente)?.id
        if (quem) this.emitir({ tipo: 'notificado', no: n.id, para: quem })
      }
      id = seguinte(this.d, n.id, saida)
      if (id === undefined) throw new Recusa('O desenho deste fluxo está incompleto.')
    }
  }
  pedirAprovacao(n: Extract<No, { tipo: 'aprovacao' | 'paralelo' }>) {
    const escolhas: (Escolha & { funcao: Funcao })[] = []
    for (const funcao of n.tipo === 'paralelo' ? n.funcoes : [n.funcao]) {
      // Em paralelo, a mesma pessoa não pode contar por duas funções.
      const e = escolher(this.org, funcao, n.substituto, this.p!.requerente, this.agora, escolhas.map((x) => x.pessoa))
      if (!e) return this.emitir({ tipo: 'bloqueado', no: n.id })
      escolhas.push({ ...e, funcao })
    }
    const limite = maisDiasUteis(this.agora, n.prazo).toISOString()
    for (const e of escolhas) this.emitir({ tipo: 'tarefa', tarefa: `${this.p!.id}-${this.p!.criadas + 1}`, no: n.id, funcao: e.funcao, pessoa: e.pessoa, titular: e.titular, motivo: e.motivo, limite })
  }
  dispensar() { for (const t of this.p!.tarefas.filter((x) => x.situacao === 'pendente')) this.emitir({ tipo: 'dispensada', tarefa: t.id, pessoa: t.pessoa }) }

  decidir(c: Extract<Comando, { tipo: 'decidir' }>) {
    const p = this.p!
    if (p.situacao !== 'em_curso') throw new Recusa('Este pedido já não está à espera de decisões.')
    const t = p.tarefas.find((x) => x.id === c.tarefa)
    if (!t || t.situacao !== 'pendente') throw new Recusa('Esta decisão já foi tomada.')
    if (c.por === p.requerente) throw new Recusa('Ninguém pode decidir o seu próprio pedido.')
    if (t.pessoa !== c.por) throw new Recusa(`Esta decisão está com ${pessoa(this.org, t.pessoa)?.nome ?? 'outra pessoa'}.`)
    if (c.decisao !== 'aprovar' && c.comentario.trim().length < 3) throw new Recusa('Explique o motivo: quem pediu vai precisar dele.')
    this.emitir({ tipo: 'decidiu', tarefa: t.id, por: c.por, decisao: c.decisao, comentario: c.comentario.trim() })
    if (c.decisao === 'devolver') return this.dispensar()
    const n = this.no(t.no)
    const irmas = this.p!.tarefas.filter((x) => x.no === t.no)
    const falta = irmas.some((x) => x.situacao === 'pendente')
    const bastaUm = n.tipo === 'paralelo' && n.regra === 'qualquer'
    if (c.decisao === 'recusar') {
      if (bastaUm && falta) return
      this.dispensar()
      return this.emitir({ tipo: 'concluido', resultado: 'recusado' })
    }
    if (falta && !bastaUm) return
    this.dispensar()
    this.entrar(seguinte(this.d, n.id, 'seguinte'))
  }

  /** O que muda num dado instante sem ninguém carregar em nada: ausências e prazos. */
  rever() {
    if (this.p!.situacao === 'bloqueado') {
      const n = this.no(this.p!.no!)
      const antes = this.novos.length
      const p = this.p
      this.pedirAprovacao(n as Extract<No, { tipo: 'aprovacao' | 'paralelo' }>)
      if (this.p!.situacao === 'bloqueado') { this.novos.length = antes; this.p = p }
      return
    }
    for (const { id } of pendentes(this.p!)) {
      const outros = () => pendentes(this.p!).filter((x) => x.id !== id).map((x) => x.pessoa)
      const serve = (quem: string) => quem !== this.p!.requerente && !outros().includes(quem)
      const ler = () => this.p!.tarefas.find((x) => x.id === id)!
      let t = ler()
      if (ausenciaEm(this.org, t.pessoa, this.agora)) {
        const quem = presente(this.org, t.pessoa, this.agora, serve) ?? acima(this.org, t.pessoa, this.agora, serve)
        if (quem) { this.emitir({ tipo: 'passou', tarefa: id, de: t.pessoa, para: quem, razao: 'ausencia', limite: t.limite }); t = ler() }
      }
      if (!t.vencida && new Date(t.limite) <= this.agora) {
        this.emitir({ tipo: 'venceu', tarefa: id, pessoa: t.pessoa })
        const quem = acima(this.org, t.pessoa, this.agora, serve)
        const n = this.no(t.no) as Extract<No, { tipo: 'aprovacao' | 'paralelo' }>
        if (quem) this.emitir({ tipo: 'passou', tarefa: id, de: t.pessoa, para: quem, razao: 'prazo', limite: maisDiasUteis(this.agora, n.prazo).toISOString() })
      }
    }
  }
  /** Próximo instante, depois de agora, em que alguma coisa pode mudar sozinha. */
  proximo(): Date | null {
    const instantes: number[] = []
    for (const t of pendentes(this.p!)) {
      if (!t.vencida) instantes.push(new Date(t.limite).getTime())
      for (const a of this.org.ausencias) if (a.pessoa === t.pessoa) instantes.push(new Date(`${a.de}T00:00:00`).getTime())
    }
    if (this.p!.situacao === 'bloqueado') for (const a of this.org.ausencias) instantes.push(maisDias(new Date(`${a.ate}T00:00:00`), 1).getTime())
    const futuros = instantes.filter((i) => i > this.agora.getTime())
    return futuros.length ? new Date(Math.min(...futuros)) : null
  }
}

/** Valida um comando contra o estado reconstruído e devolve só os acontecimentos novos. */
export function executar(eventos: Evento[], c: Comando, desenho: Desenho, org: Organizacao, agora: Date): Evento[] {
  const x = new Execucao(eventos.length ? reconstruir(eventos) : null, desenho, org, agora)
  if (c.tipo === 'submeter') {
    conferirDados(c.dados)
    x.emitir({ ...c, tipo: 'submetido' })
    x.arrancar()
    return x.novos
  }
  if (c.tipo === 'decidir') { x.decidir(c); return x.novos }
  if (c.por !== x.p!.requerente) throw new Recusa('Só quem fez o pedido o pode corrigir ou cancelar.')
  if (c.tipo === 'reenviar') {
    if (x.p!.situacao !== 'devolvido') throw new Recusa('Só um pedido devolvido pode ser corrigido.')
    conferirDados(c.dados)
    x.emitir({ tipo: 'reenviado', por: c.por, dados: c.dados })
    x.arrancar()
  } else {
    if (!['em_curso', 'devolvido', 'bloqueado'].includes(x.p!.situacao)) throw new Recusa('Este pedido já terminou.')
    x.dispensar()
    x.emitir({ tipo: 'cancelado', por: c.por })
  }
  return x.novos
}

/** Passa o tempo de uma data a outra. Cada prazo é tratado na hora em que venceu, não na hora em que se olha. */
export function passarTempo(eventos: Evento[], desenho: Desenho, org: Organizacao, de: Date, ate: Date): Evento[] {
  const x = new Execucao(reconstruir(eventos), desenho, org, de)
  x.rever()
  for (let t = x.proximo(); t && t <= ate; t = x.proximo()) { x.agora = t; x.rever() }
  return x.novos
}
export function proximaMudanca(eventos: Evento[], desenho: Desenho, org: Organizacao, agora: Date): Date | null {
  return new Execucao(reconstruir(eventos), desenho, org, agora).proximo()
}

export interface Previsto { no: string; decisores: { funcao: Funcao; pessoa: string; motivo: Motivo; titular: string | null }[]; prazo: number }
/** Corre o motor verdadeiro com todas as respostas positivas, para mostrar o percurso antes de submeter. */
export function simular(desenho: Desenho, org: Organizacao, requerente: string, dados: Dados, agora: Date): { percurso: string[]; passos: Previsto[]; bloqueado: string | null } {
  let eventos = executar([], { tipo: 'submeter', pedido: 'SIM', fluxo: '', versao: 0, por: requerente, dados: { ...dados, titulo: 'Simulação' } }, desenho, org, agora)
  for (let guarda = 0; guarda < 200; guarda++) {
    const t = pendentes(reconstruir(eventos))[0]
    if (!t) break
    eventos = [...eventos, ...executar(eventos, { tipo: 'decidir', tarefa: t.id, por: t.pessoa, decisao: 'aprovar', comentario: '' }, desenho, org, agora)]
  }
  const p = reconstruir(eventos)
  const passos = new Map<string, Previsto>()
  for (const e of eventos) if (e.tipo === 'tarefa') {
    const n = desenho.nos.find((x) => x.id === e.no) as Extract<No, { tipo: 'aprovacao' | 'paralelo' }>
    const passo = passos.get(e.no) ?? { no: e.no, decisores: [], prazo: n.prazo }
    passo.decisores.push({ funcao: e.funcao, pessoa: e.pessoa, motivo: e.motivo, titular: e.titular })
    passos.set(e.no, passo)
  }
  return { percurso: p.percurso, passos: [...passos.values()], bloqueado: p.situacao === 'bloqueado' ? p.no : null }
}
