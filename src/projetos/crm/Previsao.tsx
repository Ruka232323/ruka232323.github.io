import { euros, numero } from '../../comum/ui'
import * as c from './consultas'
import { useConsulta, useCrm } from './contexto'

const mesPorExtenso = (m: string) => { const s = new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' }); return s[0]!.toUpperCase() + s.slice(1) }

export function Previsao() {
  const { hoje } = useCrm()
  const { dados, erro } = useConsulta(async (tx) => ({ ...(await c.previsao(tx, hoje)), objetivo: await c.objetivoDoMes(tx) }), [hoje])
  if (erro) return <p className="nota mau" role="alert">{erro}</p>
  if (!dados) return <p className="vazio" role="status">A calcular a previsão</p>
  const { meses, pessoas, perdas, objetivo } = dados
  const topo = Math.max(objetivo, ...meses.map((m) => m.ganho + m.ponderado), 1) * 1.05
  const pct = (v: number) => `${(v / topo) * 100}%`
  const totais = pessoas.reduce((t, p) => ({ ganho: t.ganho + p.ganho, aberto: t.aberto + p.aberto, ponderado: t.ponderado + p.ponderado, objetivo: t.objetivo + p.objetivo }), { ganho: 0, aberto: 0, ponderado: 0, objetivo: 0 })
  const linha = (nome: string, p: typeof totais) => {
    const previsto = p.ganho + p.ponderado
    return <><th scope="row">{nome}</th><td className="num">{euros(p.ganho, 0)}</td><td className="num">{euros(p.aberto, 0)}</td><td className="num">{euros(p.ponderado, 0)}</td><td className="num"><strong>{euros(previsto, 0)}</strong></td><td className="num">{euros(p.objetivo, 0)}</td><td className="num"><span className={`etiqueta ${previsto >= p.objetivo ? 'bom' : previsto >= p.objetivo * 0.7 ? 'atencao' : 'mau'}`}>{p.objetivo ? numero((previsto / p.objetivo) * 100) : 0}%</span></td></>
  }
  return (
    <div className="crm-previsao">
      <section>
        <h2>Próximos quatro meses</h2>
        <p className="crm-meta">Valor de cada negócio multiplicado pela probabilidade de fechar. Uma data de fecho já passada conta para este mês.</p>
        <p className="crm-legenda"><span><i className="ganho" />Ganho</span><span><i className="ponderado" />Previsão ponderada</span><span><i className="objetivo" />Objetivo mensal, {euros(objetivo, 0)}</span></p>
        <ul className="crm-barras">
          {meses.map((m) => (
            <li key={m.mes}><span>{mesPorExtenso(m.mes)}</span>
              <div className="crm-barra" aria-hidden="true"><i className="ganho" style={{ width: pct(m.ganho) }} /><i className="ponderado" style={{ width: pct(m.ponderado) }} /><b style={{ left: pct(objetivo) }} /></div>
              <span className="crm-valores"><strong>{euros(m.ganho + m.ponderado, 0)}</strong> <small>{m.ganho > 0 ? `${euros(m.ganho, 0)} ganhos, ` : ''}{euros(m.aberto, 0)} em aberto</small></span></li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Este mês, por pessoa</h2>
        <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Previsão do mês por pessoa">
          <table className="tabela">
            <thead><tr><th>Responsável</th><th className="num">Ganho</th><th className="num">Em aberto</th><th className="num">Ponderado</th><th className="num">Previsto</th><th className="num">Objetivo</th><th className="num">Atingido</th></tr></thead>
            <tbody>{pessoas.map((p) => <tr key={p.id}>{linha(p.nome, p)}</tr>)}</tbody>
            {pessoas.length > 1 && <tfoot><tr>{linha('Total', totais)}</tr></tfoot>}
          </table>
        </div>
      </section>
      <section>
        <h2>Porque se perderam negócios</h2>
        <p className="crm-meta">Últimos seis meses.</p>
        {perdas.length ? <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Motivos de perda"><table className="tabela"><thead><tr><th>Motivo</th><th className="num">Negócios</th><th className="num">Valor</th></tr></thead><tbody>{perdas.map((p) => <tr key={p.motivo}><th scope="row">{p.motivo}</th><td className="num">{p.negocios}</td><td className="num">{euros(p.valor, 0)}</td></tr>)}</tbody></table></div> : <p className="vazio">Nenhum negócio perdido neste período.</p>}
      </section>
    </div>
  )
}
