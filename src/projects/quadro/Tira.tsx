import type { KeyboardEvent } from 'react'
import type { Tarefa } from '../../lib/api'
import { useIdioma } from '../../lib/i18n'
import { COLUNAS, type Direcao } from './movimento'
import { nomeColuna, nomePrioridade } from './textos'

const barras = { baixa: 1, media: 2, alta: 3 }

export function Conteudo({ tarefa }: { tarefa: Tarefa }) {
  const { t } = useIdioma()
  const n = barras[tarefa.prioridade]
  return (
    <span className={`qd-prioridade qd-${tarefa.prioridade}`}>
      <svg viewBox="0 0 14 12" width="14" height="12" aria-hidden="true">
        {[0, 1, 2].map((i) => <rect key={i} x={i * 5} y={8 - i * 4} width="3.5" height={4 + i * 4} opacity={i < n ? 1 : 0.22} />)}
      </svg>
      <span className="so-leitor">{t({ pt: 'Prioridade: ', en: 'Priority: ' })}</span>{t(nomePrioridade[tarefa.prioridade])}
    </span>
  )
}

export const Alca = () => (
  <svg viewBox="0 0 12 20" width="12" height="20" aria-hidden="true">
    {[3, 10, 17].map((y) => [3, 9].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
)

/** Uma tarefa, como a tira de papel que passa de baia em baia em uma torre de controle. */
export function Tira({ tarefa, movendo, arrastada, podeIr, aoAbrir, aoAlternar, aoMover, aoCancelar }: {
  tarefa: Tarefa
  movendo: boolean
  arrastada: boolean
  podeIr: (d: Direcao) => boolean
  aoAbrir: () => void
  aoAlternar: () => void
  aoMover: (d: Direcao) => void
  aoCancelar: () => void
}) {
  const { t } = useIdioma()
  const i = COLUNAS.indexOf(tarefa.coluna)
  const teclas = (e: KeyboardEvent) => {
    if (!movendo) return
    const direcao = ({ ArrowUp: 'cima', ArrowDown: 'baixo', ArrowLeft: 'esquerda', ArrowRight: 'direita' } as Record<string, Direcao>)[e.key]
    if (direcao) aoMover(direcao)
    else if (e.key === 'Escape') aoCancelar()
    else return
    e.preventDefault()
  }
  const passo = (d: Direcao, rotulo: string) => (
    <button type="button" className="qd-texto" data-foco={`${tarefa.id}:${d}`} aria-disabled={!podeIr(d)} onClick={() => { if (podeIr(d)) aoMover(d) }}>{rotulo}</button>
  )
  return (
    <li className={`qd-tira${movendo ? ' qd-movendo' : ''}${arrastada ? ' qd-arrastada' : ''}`} data-id={tarefa.id} onKeyDown={teclas}>
      <button type="button" className="qd-alca" data-foco={`${tarefa.id}:alca`} aria-pressed={movendo} aria-describedby="qd-ajuda"
        aria-label={`${t({ pt: 'Mover', en: 'Move' })}: ${tarefa.titulo}`} onClick={aoAlternar}><Alca /></button>
      <div className="qd-corpo">
        <h3><button type="button" className="qd-abrir" onClick={aoAbrir}>{tarefa.titulo}</button></h3>
        {tarefa.descricao && <p>{tarefa.descricao}</p>}
      </div>
      <Conteudo tarefa={tarefa} />
      {movendo && (
        <div className="qd-passos" role="group" aria-label={t({ pt: 'Mover tarefa', en: 'Move task' })}>
          {passo('cima', t({ pt: 'Subir', en: 'Up' }))}
          {passo('baixo', t({ pt: 'Descer', en: 'Down' }))}
          {i > 0 && passo('esquerda', `${t({ pt: 'Para', en: 'To' })} ${t(nomeColuna[COLUNAS[i - 1]!])}`)}
          {i < 2 && passo('direita', `${t({ pt: 'Para', en: 'To' })} ${t(nomeColuna[COLUNAS[i + 1]!])}`)}
          <button type="button" className="qd-texto qd-soltar" onClick={aoAlternar}>{t({ pt: 'Soltar aqui', en: 'Drop here' })}</button>
          <button type="button" className="qd-texto" onClick={aoCancelar}>{t({ pt: 'Cancelar', en: 'Cancel' })}</button>
        </div>
      )}
    </li>
  )
}
