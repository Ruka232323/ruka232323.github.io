import { useRef, type KeyboardEvent } from 'react'
import type { Avaliacao, Cobertura } from './avaliacao'
import { dataCurta } from './csv'
import { DIAS, DIAS_CURTOS, FUNCOES, HORARIOS, NOME_FUNCAO, NOME_TURNO, SEMANA, TURNOS, chave, diasContrato, horasDia, type Escala, type Fixos, type Problema } from './tipos'
import type { Violacao } from './verificador'

export interface Celula { id: string; dia: number }

/** "falta 1 responsável", para o texto de cada célula de cobertura. */
const oQueFalta = (c: Cobertura) => FUNCOES.filter((f) => c.falta[f]).map((f) => `${c.falta[f]} ${NOME_FUNCAO[f][c.falta[f] === 1 ? 0 : 1]}`).join(', ')
const CURTO = { responsavel: 'resp.', caixa: 'caixa', atendimento: 'atend.' }

export function Grelha({ pr, escala, fixos, av, violacoes, sel, escolher }: { pr: Problema; escala: Escala; fixos: Fixos; av: Avaliacao; violacoes: Violacao[]; sel: Celula | null; escolher: (c: Celula, abrir: boolean) => void }) {
  const tabela = useRef<HTMLTableElement>(null)
  const ativa = sel ?? { id: pr.equipa[0]?.id ?? '', dia: 0 }
  const teclas = (e: KeyboardEvent, id: string, dia: number) => {
    const i = pr.equipa.findIndex((p) => p.id === id)
    const alvo: [number, number] | undefined = { ArrowRight: [i, dia + 1], ArrowLeft: [i, dia - 1], ArrowDown: [i + 1, dia], ArrowUp: [i - 1, dia], Home: [i, 0], End: [i, 6] }[e.key] as [number, number] | undefined
    if (!alvo) return
    e.preventDefault()
    const p = pr.equipa[alvo[0]]
    if (!p || alvo[1] < 0 || alvo[1] > 6) return
    escolher({ id: p.id, dia: alvo[1] }, false)
    tabela.current?.querySelector<HTMLElement>(`[data-celula="${chave(p.id, alvo[1])}"]`)?.focus()
  }
  return (
    <div className="tabela-caixa" role="region" aria-label="Escala da semana" tabIndex={0}>
      <table className="tabela escalas-grelha" ref={tabela}>
        <thead>
          <tr>
            <th scope="col">Pessoa</th>
            {SEMANA.map((d) => <th scope="col" key={d}><span aria-hidden="true">{DIAS_CURTOS[d]}</span><span className="so-leitor">{DIAS[d]}</span> <small>{dataCurta(pr.inicio, d)}</small></th>)}
            <th scope="col" className="num">Horas</th>
          </tr>
        </thead>
        <tbody className="escalas-cobertura">
          {TURNOS.map((t) => (
            <tr key={t}>
              <th scope="row"><i className={`escalas-cor ${t}`} aria-hidden="true" />{NOME_TURNO[t]} <small>cobertura</small></th>
              {SEMANA.map((d) => {
                const c = av.cobertura.find((x) => x.dia === d && x.turno === t)!
                return <td key={d} className={c.totalFalta ? 'falta' : ''}>{c.totalFalta ? <><b>{c.pessoas.length}/{c.precisas}</b> <small aria-hidden="true" title={`Falta ${oQueFalta(c)}`}>falta {FUNCOES.filter((f) => c.falta[f]).map((f) => `${c.falta[f]} ${CURTO[f]}`).join(', ')}</small><span className="so-leitor"> falta {oQueFalta(c)}</span></> : <>{c.pessoas.length}/{c.precisas}<span className="so-leitor"> completo</span></>}</td>
              })}
              <td />
            </tr>
          ))}
        </tbody>
        <tbody>
          {pr.equipa.map((p) => {
            const r = av.pessoas.find((x) => x.id === p.id)!
            const previstas = diasContrato(p) * horasDia(p.contrato)
            return (
              <tr key={p.id}>
                <th scope="row">{p.nome} <small>{p.competencias.includes('responsavel') ? 'resp.' : p.competencias.includes('caixa') ? 'caixa' : ''}</small></th>
                {SEMANA.map((d) => {
                  const t = escala[p.id]![d]!
                  const erros = violacoes.filter((v) => v.pessoa === p.id && v.dia === d)
                  const fixo = fixos.has(chave(p.id, d)), ausente = p.ausente.includes(d)
                  const escolhida = sel?.id === p.id && sel.dia === d
                  const [a, b] = t ? HORARIOS[t][horasDia(p.contrato)] : [0, 0]
                  const resto = [t && NOME_TURNO[t], fixo && 'Fixado', ...erros.map((v) => v.texto)].filter(Boolean).join('. ')
                  return (
                    <td key={d}>
                      <button type="button" data-celula={chave(p.id, d)} className={`escalas-turno ${t ?? (ausente ? 'ausente' : 'folga')}${fixo ? ' fixo' : ''}${erros.length ? ' erro' : ''}`} title={erros.length ? erros.map((v) => v.texto).join('\n') : undefined} aria-pressed={escolhida} tabIndex={ativa.id === p.id && ativa.dia === d ? 0 : -1} onKeyDown={(e) => teclas(e, p.id, d)} onClick={() => escolher({ id: p.id, dia: d }, true)}>
                        <span className="so-leitor">{p.nome}, {DIAS[d]}: </span>{erros.length > 0 && <b aria-hidden="true">!</b>}{t ? <><b>{NOME_TURNO[t][0]}</b> {a} às {b}</> : ausente ? 'Ausente' : 'Folga'}<span className="so-leitor">. {resto}</span>
                      </button>
                    </td>
                  )
                })}
                <td className="num">{previstas ? `${r.horas}/${previstas}` : 'Ausente'}{r.extra > 0 && <small className="escalas-extra"> +{r.extra}</small>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
