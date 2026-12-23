import { descarregar, euros, numero } from '../../comum/ui'
import { exportarEncomenda } from './csv'
import { completar, propor } from './encomendas'
import { nomeSituacao, tomSituacao } from './explicar'
import { arredondar, type Plano } from './politica'
import type { Dados } from './tipos'

export function Proposta({ dados, planos, ajustes, mudar, hoje, abrir }: { dados: Dados; planos: Map<string, Plano>; ajustes: Record<string, number>; mudar: (a: Record<string, number>) => void; hoje: string; abrir: (id: string) => void }) {
  const lista = propor(dados.artigos, planos, dados.fornecedores, ajustes), comValor = lista.filter((e) => e.total > 0)
  const guardar = (nome: string, e: typeof lista) => descarregar(`encomenda-${nome}-${hoje}.csv`, exportarEncomenda(e), 'text/csv;charset=utf-8')
  return (
    <div className="stk-propostas">
      <div className="stk-linha"><p>{comValor.length ? `${comValor.length} ${comValor.length === 1 ? 'fornecedor' : 'fornecedores'}, ${euros(comValor.reduce((s, e) => s + e.total, 0))} no total.` : 'Nada a encomendar com este nível de serviço.'}</p>
        <div>{Object.keys(ajustes).length > 0 && <button type="button" className="bt simples" onClick={() => mudar({})}>Voltar às sugestões</button>}<button type="button" className="bt principal" disabled={!comValor.length} onClick={() => guardar('todos', comValor)}>Exportar tudo em CSV</button></div></div>
      {lista.map((e) => (
        <section key={e.fornecedor.id} aria-label={e.fornecedor.nome}>
          <div className="stk-linha"><h3>{e.fornecedor.nome}</h3><div><strong>{euros(e.total)}</strong><button type="button" className="bt" disabled={!e.total} onClick={() => guardar(e.fornecedor.id, [e])}>Exportar CSV</button></div></div>
          {e.falta > 0 && <div className="nota atencao stk-linha"><p>Faltam {euros(e.falta)} para o mínimo de {euros(e.fornecedor.minimo, 0)} deste fornecedor.</p><button type="button" className="bt" onClick={() => mudar({ ...ajustes, ...completar(e, dados.artigos, planos) })}>Completar até ao mínimo</button></div>}
          <div className="tabela-caixa" tabIndex={0} role="region" aria-label={`Linhas de ${e.fornecedor.nome}`}><table className="tabela">
            <thead><tr><th scope="col">Artigo</th><th scope="col">Situação</th><th scope="col" className="num">Sugerido</th><th scope="col" className="num">Encomendar</th><th scope="col" className="num">Custo</th><th scope="col" className="num">Valor</th></tr></thead>
            <tbody>{e.linhas.map(({ artigo: a, plano, quantidade, valor }) => <tr key={a.id}>
              <th scope="row"><button type="button" className="stk-abrir" onClick={() => abrir(a.id)}>{a.nome}</button><small>{a.id}{a.multiplo > 1 ? `, múltiplos de ${numero(a.multiplo)}` : ''}</small></th>
              <td><span className={`etiqueta ${tomSituacao[plano.situacao]}`}>{nomeSituacao(plano)}</span></td>
              <td className="num">{numero(plano.encomendar)}</td>
              <td className="num"><input className="entrada stk-qtd" type="number" min={0} step={a.multiplo} aria-label={`Quantidade de ${a.nome}`} value={quantidade} onChange={(ev) => mudar({ ...ajustes, [a.id]: Math.max(0, Math.min(1e6, Math.round(Number(ev.target.value) || 0))) })} onBlur={() => { if (a.id in ajustes) mudar({ ...ajustes, [a.id]: arredondar(quantidade, a) }) }} /></td>
              <td className="num">{euros(a.custo)}</td><td className="num">{euros(valor)}</td></tr>)}</tbody></table></div>
        </section>))}
      <p className="stk-suave">As quantidades escritas são arredondadas ao mínimo e ao múltiplo do artigo. A proposta não é enviada a ninguém.</p>
    </div>
  )
}
