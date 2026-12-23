import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { aoMudarEmOutraAba, api, prontaApi, type Coluna, type MudancaTarefa, type Tarefa } from '../../lib/api'
import { useIdioma, type Idioma } from '../../lib/i18n'
import { combina } from '../../../server/tarefas'
import { DialogoRepor, DialogoTarefa, type Campos } from './Dialogo'
import { criarLoja, type Aviso } from './loja'
import { COLUNAS, passo, planejar, posicaoAtual, type Direcao, type Posicao } from './movimento'
import { Alca, Conteudo, Tira } from './Tira'
import { nomeColuna } from './textos'
import { usarArrasto } from './usarArrasto'
import './quadro.css'

let idiomaDaApi: Idioma = 'pt'
const loja = criarLoja(() => api(idiomaDaApi), () => prontaApi(idiomaDaApi))

type Janela = { tipo: 'tarefa'; tarefa: Tarefa | null; coluna: Coluna; rascunho?: MudancaTarefa } | { tipo: 'repor' } | null

const comMudancas = (tarefas: readonly Tarefa[], id: string, pos: Posicao): Tarefa[] => {
  const plano = new Map(planejar(tarefas, id, pos).map((p) => [p.id, p.mudanca]))
  return tarefas.map((t) => ({ ...t, ...plano.get(t.id) })).sort((a, b) => a.ordem - b.ordem || (a.id < b.id ? -1 : 1))
}

export function Quadro() {
  const { t, idioma } = useIdioma()
  idiomaDaApi = idioma
  const v = useSyncExternalStore(loja.ouvir, loja.ver)
  const [busca, setBusca] = useState('')
  const [janela, setJanela] = useState<Janela>(null)
  const [teclado, setTeclado] = useState<{ id: string; pos: Posicao } | null>(null)
  const [fala, setFala] = useState('')
  const raiz = useRef<HTMLDivElement>(null)
  const focar = useRef<string | null>(null)

  useEffect(() => {
    void loja.carregar()
    const voltou = () => { if (!document.hidden) void loja.recarregar() }
    const sair = aoMudarEmOutraAba(() => void loja.recarregar())
    document.addEventListener('visibilitychange', voltou)
    return () => { sair(); document.removeEventListener('visibilitychange', voltou) }
  }, [])

  // Trocar de coluna recria o elemento da tira; devolve o foco ao mesmo controle.
  useLayoutEffect(() => {
    if (!focar.current) return
    raiz.current?.querySelector<HTMLElement>(`[data-foco="${focar.current}"]`)?.focus()
    focar.current = null
  })

  const { arrasto, fantasma, aoApertar } = usarArrasto(raiz, () => setTeclado(null), (id, pos) => {
    if (!planejar(loja.ver().tarefas, id, pos).length) return
    loja.mover(id, pos)
    anunciarLugar(id, t({ pt: 'Solta em', en: 'Dropped in' }), loja.ver().tarefas)
  })

  const movendo = teclado && v.tarefas.some((x) => x.id === teclado.id) ? teclado : null
  const dispostas = movendo ? comMudancas(v.tarefas, movendo.id, movendo.pos) : v.tarefas
  const vistas = dispostas.filter((x) => combina(x, busca) || x.id === movendo?.id)

  function anunciarLugar(id: string, verbo: string, tarefas: readonly Tarefa[]) {
    const x = tarefas.find((k) => k.id === id)
    if (!x) return
    const irmas = tarefas.filter((k) => k.coluna === x.coluna && (combina(k, busca) || k.id === id))
    setFala(`${verbo} ${t(nomeColuna[x.coluna])}, ${t({ pt: 'posição', en: 'position' })} ${irmas.indexOf(x) + 1} ${t({ pt: 'de', en: 'of' })} ${irmas.length}.`)
  }

  const alternar = (id: string) => {
    focar.current = `${id}:alca`
    if (movendo?.id === id) {
      loja.mover(id, movendo.pos)
      setTeclado(null)
      anunciarLugar(id, t({ pt: 'Solta em', en: 'Dropped in' }), dispostas)
    } else {
      setTeclado({ id, pos: posicaoAtual(vistas, id)! })
      setFala(t({ pt: 'Tarefa na mão. Setas movem, Enter solta, Esc cancela.', en: 'Task picked up. Arrow keys move, Enter drops, Esc cancels.' }))
    }
  }
  const cancelar = () => {
    if (!movendo) return
    focar.current = `${movendo.id}:alca`
    setTeclado(null)
    setFala(t({ pt: 'Movimento cancelado. A tarefa voltou ao lugar.', en: 'Move cancelled. The task is back in place.' }))
  }
  const proxima = (d: Direcao) => movendo && passo(vistas, movendo.id, movendo.pos, d)
  const mover = (d: Direcao) => {
    const pos = proxima(d)
    if (!movendo || !pos) return
    const ativo = (document.activeElement as HTMLElement | null)?.dataset.foco
    focar.current = ativo ?? `${movendo.id}:alca`
    setTeclado({ id: movendo.id, pos })
    anunciarLugar(movendo.id, t({ pt: 'Em', en: 'In' }), comMudancas(v.tarefas, movendo.id, pos))
  }

  const salvar = (c: Campos) => {
    if (janela?.tipo !== 'tarefa') return
    const { tarefa } = janela
    if (!tarefa) {
      loja.criar(c)
      if (!combina(c, busca)) setBusca('') // senão a tarefa nova nasceria escondida
    } else {
      const mudanca = Object.fromEntries(Object.entries(c).filter(([k, x]) => tarefa[k as keyof Campos] !== x))
      if (Object.keys(mudanca).length) loja.alterar(tarefa.id, mudanca, tarefa.versao)
    }
    setJanela(null)
  }
  const excluir = () => {
    if (janela?.tipo !== 'tarefa' || !janela.tarefa) return
    const { id, coluna } = janela.tarefa
    setJanela(null)
    loja.excluir(id)
    // O diálogo devolveria o foco à tira, que não existe mais.
    requestAnimationFrame(() => document.getElementById(`qd-${coluna}`)?.focus())
  }
  const abrirNova = (coluna: Coluna) => setJanela({ tipo: 'tarefa', tarefa: null, coluna })

  if (v.fase === 'erro') {
    return (
      <div className="qd-estado" role="alert">
        <h2>{v.erro?.titulo || t({ pt: 'O quadro não abriu', en: 'The board did not open' })}</h2>
        <p>{v.erro?.message}</p>
        <button type="button" className="botao principal" onClick={() => void loja.carregar()}>{t({ pt: 'Tentar de novo', en: 'Try again' })}</button>
      </div>
    )
  }
  if (v.fase === 'carregando') return <div className="qd-estado" role="status"><p>{t({ pt: 'Abrindo o quadro', en: 'Opening the board' })}</p></div>

  const tiraArrastada = arrasto && v.tarefas.find((x) => x.id === arrasto.id)
  return (
    <div ref={raiz} className={`qd${arrasto ? ' qd-em-arrasto' : ''}`} onPointerDown={aoApertar}>
      <div className="qd-barra">
        <button type="button" className="botao principal" onClick={() => abrirNova('afazer')}>{t({ pt: 'Nova tarefa', en: 'New task' })}</button>
        <div className="qd-busca">
          <label htmlFor="qd-q">{t({ pt: 'Buscar', en: 'Search' })}</label>
          <input id="qd-q" type="search" className="campo" value={busca} maxLength={100} autoComplete="off" onChange={(e) => { setBusca(e.target.value); setTeclado(null) }} />
        </div>
        <p className="qd-situacao" role="status">
          {busca.trim() ? `${vistas.length} ${t({ pt: 'de', en: 'of' })} ${v.tarefas.length}` : v.gravando ? t({ pt: 'Salvando', en: 'Saving' }) : ''}
        </p>
        <button type="button" className="qd-texto" onClick={() => setJanela({ tipo: 'repor' })}>{t({ pt: 'Repor exemplos', en: 'Restore samples' })}</button>
      </div>
      <p id="qd-ajuda" className="so-leitor">{t({ pt: 'Enter pega a tarefa para mover com as setas.', en: 'Enter picks up the task to move with the arrow keys.' })}</p>
      <p className="so-leitor" aria-live="assertive">{fala}</p>

      <div className="qd-baias">
        {COLUNAS.map((coluna) => {
          const itens = vistas.filter((x) => x.coluna === coluna)
          const fenda = arrasto?.pos.coluna === coluna ? <li className="qd-fenda" aria-hidden="true" /> : null
          return (
            <section key={coluna} className={`qd-baia qd-${coluna}`} data-coluna={coluna} aria-labelledby={`qd-${coluna}`}>
              <div className="qd-cab">
                <h2 id={`qd-${coluna}`} tabIndex={-1}>{t(nomeColuna[coluna])}</h2>
                <span aria-label={`${itens.length} ${t({ pt: itens.length === 1 ? 'tarefa' : 'tarefas', en: itens.length === 1 ? 'task' : 'tasks' })}`} role="img">{itens.length}</span>
              </div>
              <ul>
                {itens.map((x) => (
                  <Fragment key={x.id}>
                    {fenda && arrasto?.pos.antesDe === x.id && fenda}
                    <Tira tarefa={x} movendo={movendo?.id === x.id} arrastada={arrasto?.id === x.id} podeIr={(d) => proxima(d) !== null}
                      aoAbrir={() => { setTeclado(null); setJanela({ tipo: 'tarefa', tarefa: v.tarefas.find((k) => k.id === x.id)!, coluna }) }}
                      aoAlternar={() => alternar(x.id)} aoMover={mover} aoCancelar={cancelar} />
                  </Fragment>
                ))}
                {fenda && !itens.some((x) => x.id === arrasto?.pos.antesDe) && fenda}
              </ul>
              {itens.length === 0 && <p className="qd-vazia">{busca.trim() ? t({ pt: 'Nenhuma tarefa com esse texto.', en: 'No task matches that text.' }) : t({ pt: 'Nada aqui. Adicione uma tarefa ou arraste uma para cá.', en: 'Nothing here. Add a task or drag one over.' })}</p>}
              <button type="button" className="qd-texto qd-adicionar" onClick={() => abrirNova(coluna)}>
                {t({ pt: 'Adicionar', en: 'Add' })}<span className="so-leitor"> {t({ pt: 'em', en: 'to' })} {t(nomeColuna[coluna])}</span>
              </button>
            </section>
          )
        })}
      </div>

      {arrasto && tiraArrastada && (
        <div ref={fantasma} className="qd-tira qd-fantasma" style={{ width: arrasto.largura }} aria-hidden="true">
          <span className="qd-alca"><Alca /></span>
          <div className="qd-corpo"><h3>{tiraArrastada.titulo}</h3></div>
          <Conteudo tarefa={tiraArrastada} />
        </div>
      )}

      <Avisos aviso={v.aviso} aoRever={(r) => {
        const tarefa = v.tarefas.find((x) => x.id === r.id)
        loja.fecharAviso()
        if (tarefa) setJanela({ tipo: 'tarefa', tarefa, coluna: tarefa.coluna, rascunho: r.mudanca })
      }} />

      {janela?.tipo === 'tarefa' && (
        <DialogoTarefa tarefa={janela.tarefa} coluna={janela.coluna} rascunho={janela.rascunho} aoFechar={() => setJanela(null)} aoSalvar={salvar} aoExcluir={excluir} />
      )}
      {janela?.tipo === 'repor' && <DialogoRepor aoFechar={() => setJanela(null)} aoConfirmar={() => { setJanela(null); setBusca(''); void loja.repor() }} />}
    </div>
  )
}

const TEMPO: Partial<Record<Aviso['tipo'], number>> = { excluida: 12_000, reposto: 5000 }

function Avisos({ aviso, aoRever }: { aviso: Aviso | null; aoRever: (r: NonNullable<Aviso['rascunho']>) => void }) {
  const { t } = useIdioma()
  const [pausado, setPausado] = useState(false)
  useEffect(() => {
    const tempo = aviso && TEMPO[aviso.tipo]
    if (!tempo || pausado) return
    const relogio = setTimeout(loja.fecharAviso, tempo)
    return () => clearTimeout(relogio)
  }, [aviso, pausado])

  const nome = aviso?.titulo ? `"${aviso.titulo}"` : ''
  const texto = !aviso ? '' : {
    excluida: `${nome} ${t({ pt: 'foi excluída.', en: 'was deleted.' })}`,
    reposto: t({ pt: 'Os exemplos estão de volta.', en: 'The samples are back.' }),
    conflito: `${nome} ${t({ pt: 'mudou em outra aba. A versão de lá foi mantida e a sua mudança não foi gravada.', en: 'changed in another tab. That version was kept and your change was not saved.' })}`,
    sumiu: `${nome} ${t({ pt: 'foi excluída em outra aba. A sua mudança não foi gravada.', en: 'was deleted in another tab. Your change was not saved.' })}`,
    falhou: `${nome} ${t({ pt: 'voltou a como estava. A mudança não foi gravada.', en: 'is back to how it was. The change was not saved.' })} ${aviso.detalhe ?? ''}`,
  }[aviso.tipo]
  return (
    <div className="qd-avisos" role="status" onPointerEnter={() => setPausado(true)} onPointerLeave={() => setPausado(false)} onFocus={() => setPausado(true)} onBlur={() => setPausado(false)}>
      {aviso && (
        <div key={aviso.chave} className="qd-aviso">
          <p>{texto}</p>
          <div>
            {aviso.desfazer && <button type="button" onClick={() => { setPausado(false); void aviso.desfazer!() }}>{t({ pt: 'Desfazer', en: 'Undo' })}</button>}
            {aviso.repetir && <button type="button" onClick={() => { setPausado(false); aviso.repetir!() }}>{t({ pt: 'Tentar de novo', en: 'Try again' })}</button>}
            {aviso.rascunho && <button type="button" onClick={() => { setPausado(false); aoRever(aviso.rascunho!) }}>{t({ pt: 'Rever minha edição', en: 'Review my edit' })}</button>}
            <button type="button" onClick={() => { setPausado(false); loja.fecharAviso() }}>{t({ pt: 'Fechar', en: 'Close' })}</button>
          </div>
        </div>
      )}
    </div>
  )
}
