import { useMemo } from 'react'
import { avaliar } from './avaliacao'
import type { Celula } from './Grelha'
import { dataCurta } from './csv'
import { NOME_TURNO, TURNOS, chave, comTurno, horario, type Escala, type Fixos, type Problema, type Turno } from './tipos'
import { noDia, verificar } from './verificador'

/** Mostra o efeito de cada turno possível antes de a pessoa escolher. */
export function PainelCelula({ pr, escala, fixos, sel, bloqueado, mudar, fixar }: { pr: Problema; escala: Escala; fixos: Fixos; sel: Celula; bloqueado: boolean; mudar: (t: Turno | null) => void; fixar: (sim: boolean) => void }) {
  const p = pr.equipa.find((x) => x.id === sel.id)!
  const atual = escala[p.id]![sel.dia]!
  const opcoes = useMemo(() => {
    const base = avaliar(pr, escala), antes = new Set(verificar(pr, escala).map((v) => v.texto))
    return [...TURNOS, null].map((t) => {
      const nova = comTurno(escala, p.id, sel.dia, t)
      const a = avaliar(pr, nova)
      return { t, violacoes: verificar(pr, nova).filter((v) => !antes.has(v.texto)), faltas: a.faltas - base.faltas, pontos: a.pontos - base.pontos }
    })
  }, [pr, escala, p, sel.dia])
  return (
    <div className="escalas-painel">
      <h2>{p.nome}</h2>
      <p>Turno {noDia(sel.dia)}, {dataCurta(pr.inicio, sel.dia)}</p>
      <div role="group" aria-label={`Turno de ${p.nome} ${noDia(sel.dia)}`} className="escalas-opcoes">
        {opcoes.map(({ t, violacoes, faltas, pontos }) => (
          <button key={t ?? 'folga'} type="button" aria-pressed={t === atual} disabled={bloqueado} onClick={() => mudar(t)}>
            <span><i className={`escalas-cor ${t ?? 'folga'}`} aria-hidden="true" /><b>{t ? NOME_TURNO[t] : 'Folga'}</b>{t && ` ${horario(t, p.contrato)}`}</span>
            {t === atual ? <small>Turno atual</small>
              : violacoes.length ? <small className="mau">Não cumpre: {violacoes[0]!.texto}</small>
              : <small>{faltas < 0 ? `Preenche ${-faltas} ${faltas === -1 ? 'lugar' : 'lugares'}. ` : faltas > 0 ? `Deixa mais ${faltas} ${faltas === 1 ? 'lugar vazio' : 'lugares vazios'}. ` : 'Cobertura igual. '}{pontos === 0 ? 'Mesmos pontos.' : pontos > 0 ? `Mais ${pontos} pontos.` : `Menos ${-pontos} pontos.`}</small>}
          </button>
        ))}
      </div>
      <label className="escalas-visto"><input type="checkbox" checked={fixos.has(chave(p.id, sel.dia))} disabled={bloqueado} onChange={(e) => fixar(e.target.checked)} /> Fixar: a otimização não mexe neste dia</label>
    </div>
  )
}
