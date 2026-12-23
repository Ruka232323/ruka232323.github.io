import type { MudancaTarefa, NovaTarefa, Tarefa } from '../../../server/esquemas'
import { comparar, fimDaColuna } from '../../../server/tarefas'
import { ErroApi, type api } from '../../lib/api'
import { planejar, type Posicao } from './movimento'

type Api = ReturnType<typeof api>
type Op = { chave: number } & (
  | { tipo: 'criar'; tarefa: Tarefa }
  | { tipo: 'alterar'; id: string; versao: number; mudanca: MudancaTarefa }
  | { tipo: 'excluir'; id: string; versao: number }
)
export interface Rascunho { id: string; mudanca: MudancaTarefa }
export interface Aviso {
  chave: number
  tipo: 'excluida' | 'falhou' | 'conflito' | 'sumiu' | 'reposto'
  titulo?: string
  detalhe?: string
  repetir?: () => void
  desfazer?: () => Promise<void>
  rascunho?: Rascunho
}
export interface Visao { fase: 'carregando' | 'pronto' | 'erro'; erro: ErroApi | null; tarefas: readonly Tarefa[]; gravando: boolean; aviso: Aviso | null }

/** Aplica o que ainda não foi confirmado sobre o que o servidor confirmou. */
function projetar(base: readonly Tarefa[], ops: readonly Op[]): Tarefa[] {
  const mapa = new Map(base.map((t) => [t.id, t]))
  for (const op of ops) {
    if (op.tipo === 'criar') mapa.set(op.tarefa.id, op.tarefa)
    else if (op.tipo === 'excluir') mapa.delete(op.id)
    else {
      const t = mapa.get(op.id)
      if (t) mapa.set(op.id, { ...t, ...op.mudanca })
    }
  }
  return [...mapa.values()].sort(comparar)
}

/**
 * Estado do quadro: `base` é o que a API confirmou e `ops` é a fila do que falta gravar.
 * A tela mostra a soma dos dois; por isso desfazer uma falha é só tirar a operação da fila.
 */
export function criarLoja(obterApi: () => Api, preparar: () => Promise<unknown>) {
  let base: Tarefa[] = []
  let ops: Op[] = []
  let visao: Visao = { fase: 'carregando', erro: null, tarefas: [], gravando: false, aviso: null }
  let fila: Promise<void> = Promise.resolve()
  let recarga: Promise<void> | null = null
  let contador = 0
  const ouvintes = new Set<() => void>()

  const publicar = (parte: Partial<Visao> = {}) => {
    visao = { ...visao, ...parte, tarefas: projetar(base, ops), gravando: ops.length > 0 }
    for (const f of ouvintes) f()
  }
  const avisar = (aviso: Omit<Aviso, 'chave'> | null) => publicar({ aviso: aviso && { ...aviso, chave: ++contador } })
  const trocarNaBase = (id: string, t: Tarefa | null) => { base = [...base.filter((x) => x.id !== id), ...(t ? [t] : [])] }
  /** Uma gravação por vez, na ordem em que foram pedidas. */
  const emFila = (fn: () => Promise<void>) => (fila = fila.then(fn))

  const enviar = (op: Op) => {
    const cliente = obterApi()
    if (op.tipo === 'criar') {
      const { id, titulo, descricao, coluna, ordem, prioridade } = op.tarefa
      return cliente.criar({ id, titulo, descricao, coluna, ordem, prioridade })
    }
    return op.tipo === 'alterar' ? cliente.alterar(op.id, op.versao, op.mudanca) : cliente.excluir(op.id, op.versao)
  }

  function enfileirar(op: Op, aoFalhar: (e: ErroApi) => void) {
    ops = [...ops, op]
    publicar()
    void emFila(async () => {
      // Relê da fila: uma gravação anterior pode ter subido a versão.
      const vez = ops.find((o) => o.chave === op.chave)!
      const id = vez.tipo === 'criar' ? vez.tarefa.id : vez.id
      try {
        const salva = (await enviar(vez)) ?? null
        trocarNaBase(id, salva)
        const vista = vez.tipo === 'criar' ? 1 : vez.versao
        ops = ops.filter((o) => o !== vez).map((o) => (salva && o.tipo !== 'criar' && o.id === id && o.versao === vista ? { ...o, versao: salva.versao } : o))
        publicar()
      } catch (e) {
        ops = ops.filter((o) => o !== vez)
        const erro = e instanceof ErroApi ? e : new ErroApi('rede', '', String(e))
        if (erro.codigo === 'conflito' && erro.problema?.atual) trocarNaBase(id, erro.problema.atual)
        if (erro.codigo === 'nao-encontrada') trocarNaBase(id, null)
        publicar()
        aoFalhar(erro)
      }
    })
  }

  const avisoDeFalha = (e: ErroApi, titulo: string, repetir: () => void, rascunho?: Rascunho): Omit<Aviso, 'chave'> => {
    if (e.codigo === 'conflito') return { tipo: 'conflito', titulo, ...(rascunho && { rascunho }) }
    if (e.codigo === 'nao-encontrada') return { tipo: 'sumiu', titulo }
    return { tipo: 'falhou', titulo, detalhe: e.message, repetir: () => { avisar(null); repetir() } }
  }

  const achar = (id: string) => visao.tarefas.find((t) => t.id === id)

  function gravarMudanca(id: string, mudanca: MudancaTarefa, versao: number, repetir: () => void, comRascunho: boolean) {
    const titulo = achar(id)?.titulo ?? mudanca.titulo ?? ''
    enfileirar({ chave: ++contador, tipo: 'alterar', id, versao, mudanca }, (e) => avisar(avisoDeFalha(e, titulo, repetir, comRascunho ? { id, mudanca } : undefined)))
  }

  const loja = {
    ver: () => visao,
    ouvir(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f) } },
    /** Resolve quando não há nada na fila. */
    async quieta() {
      let atual
      do { atual = fila; await atual } while (atual !== fila)
    },
    fecharAviso: () => avisar(null),

    async carregar() {
      publicar({ fase: 'carregando', erro: null })
      try {
        await preparar()
        base = await obterApi().listarTudo()
        publicar({ fase: 'pronto' })
      } catch (e) {
        publicar({ fase: 'erro', erro: e instanceof ErroApi ? e : new ErroApi('rede', '', String(e)) })
      }
    },
    /** Busca de novo sem mexer no que está na fila. Se falhar, a tela segue com o que tem. */
    recarregar() {
      if (visao.fase !== 'pronto') return Promise.resolve()
      return (recarga ??= emFila(async () => {
        recarga = null
        try { base = await obterApi().listarTudo(); publicar() } catch { /* a próxima gravação avisa se houver problema */ }
      }))
    },

    criar(nova: NovaTarefa): string {
      const agora = new Date().toISOString()
      const coluna = nova.coluna ?? 'afazer'
      const tarefa: Tarefa = {
        id: nova.id ?? crypto.randomUUID(), titulo: nova.titulo.trim(), descricao: nova.descricao?.trim() ?? '', coluna, prioridade: nova.prioridade ?? 'media',
        ordem: nova.ordem ?? fimDaColuna(visao.tarefas, coluna), criadaEm: agora, atualizadaEm: agora, versao: 1,
      }
      enfileirar({ chave: ++contador, tipo: 'criar', tarefa }, (e) => avisar(avisoDeFalha(e, tarefa.titulo, () => loja.criar(tarefa))))
      return tarefa.id
    },
    /** `versaoVista` é a que estava na tela quando a edição começou. */
    alterar(id: string, mudanca: MudancaTarefa, versaoVista?: number) {
      const t = achar(id)
      const trocou = mudanca.coluna !== undefined && mudanca.coluna !== t?.coluna
      if (trocou && mudanca.ordem === undefined) mudanca = { ...mudanca, ordem: fimDaColuna(visao.tarefas, mudanca.coluna!) }
      gravarMudanca(id, mudanca, versaoVista ?? t?.versao ?? 1, () => loja.alterar(id, mudanca), true)
    },
    mover(id: string, destino: Posicao) {
      for (const p of planejar(visao.tarefas, id, destino)) gravarMudanca(p.id, p.mudanca, achar(p.id)!.versao, () => loja.mover(id, destino), false)
    },
    excluir(id: string) {
      const t = achar(id)
      if (!t) return
      enfileirar({ chave: ++contador, tipo: 'excluir', id, versao: t.versao }, (e) => avisar(avisoDeFalha(e, t.titulo, () => loja.excluir(id))))
      avisar({
        tipo: 'excluida', titulo: t.titulo,
        desfazer: async () => {
          avisar(null)
          await loja.quieta()
          // Se a exclusão falhou, a tarefa nunca saiu. Id novo: a versão recomeça em 1.
          if (!achar(id)) loja.criar({ ...t, id: crypto.randomUUID() })
        },
      })
    },
    repor() {
      return emFila(async () => {
        try {
          base = (await obterApi().repor()).itens
          avisar({ tipo: 'reposto' })
        } catch (e) { avisar(avisoDeFalha(e as ErroApi, '', () => void loja.repor())) }
      })
    },
  }
  return loja
}
export type Loja = ReturnType<typeof criarLoja>
