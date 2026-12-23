import { useState } from 'react'
import { data, euros, numero, Separadores } from '../../comum/ui'
import { lerSimulacao, sugestao, veredicto } from './explicar'
import { Grafico } from './Grafico'
import { modelos } from './modelos'
import type { Classe, Plano, Simulacao } from './politica'
import { segunda, semanasEntre, somarSemanas, type Artigo, type Dados, type Evento } from './tipos'
import { H, type Analise } from './validacao'

interface Props { artigo: Artigo; analise: Analise; plano: Plano; classe: Classe; dados: Dados; eventos: Evento[]; nivel: number; prazoDias: number; mudarPrazo: (d: number | null) => void; simulacao: Simulacao | null; mudarEventos: (e: Evento[]) => void; ocupado: boolean }
export function Detalhe({ artigo: a, analise: an, plano: p, classe, dados, eventos, nivel, prazoDias, mudarPrazo, simulacao, mudarEventos, ocupado }: Props) {
  const [sep, setSep] = useState<'encomenda' | 'previsao' | 'eventos'>('encomenda')
  const [anos, setAnos] = useState<1 | 3>(1)
  const s = sugestao(a, p, nivel, prazoDias), v = veredicto(an), sim = simulacao && lerSimulacao(simulacao, nivel)
  const base = an.ensaios.find((e) => e.modelo === 'ingenuo')!
  const n = a.vendas.length, meus = eventos.filter((e) => e.artigo === a.id).toSorted((x, y) => y.semana.localeCompare(x.semana))
  const proxima = somarSemanas(dados.inicio, n)
  const [novo, setNovo] = useState({ tipo: 'promocao' as Evento['tipo'], semana: somarSemanas(proxima, 2), efeito: '50' })
  const [erro, setErro] = useState('')
  const juntar = () => {
    const semana = /^\d{4}-\d{2}-\d{2}$/.test(novo.semana) ? segunda(novo.semana) : '', i = semana ? semanasEntre(dados.inicio, semana) : -1, ef = Number(novo.efeito)
    if (i < 0 || i >= n + H) return setErro(`Escolha uma semana entre ${data(dados.inicio)} e ${data(somarSemanas(proxima, H - 1))}.`)
    if (novo.tipo === 'rutura' && i >= n) return setErro('Uma rutura só pode ser marcada em semanas passadas.')
    if (!(ef >= 0 && ef <= 500)) return setErro('O aumento tem de estar entre 0 e 500%.')
    setErro('')
    mudarEventos([...eventos.filter((e) => e.artigo !== a.id || e.semana !== semana), { artigo: a.id, semana, tipo: novo.tipo, efeito: 1 + ef / 100 }])
  }
  return (
    <article className="stk-ficha" aria-label={a.nome}>
      <header>
        <h3>{a.nome}</h3>
        <span className="stk-suave">{a.id}, classe {classe.abc}{classe.xyz}, {dados.fornecedores.find((f) => f.id === a.fornecedor)?.nome}</span>
        <p><strong>{s.titulo}.</strong> {s.texto}</p>
      </header>
      <div className="stk-zona" aria-busy={ocupado}>
        <Grafico artigo={a} analise={an} inicio={dados.inicio} eventos={eventos} anos={anos} />
        <div className="stk-controlos">
          <label className="stk-deslize">Prazo do fornecedor <b>{prazoDias} dias</b><input type="range" min={3} max={84} value={prazoDias} onChange={(e) => mudarPrazo(Number(e.target.value))} /></label>
          {prazoDias !== a.prazoDias && <button type="button" className="bt simples" onClick={() => mudarPrazo(null)}>Voltar a {a.prazoDias} dias</button>}
          {n > 60 && <label className="stk-periodo">Mostrar <select className="entrada" value={anos} onChange={(e) => setAnos(Number(e.target.value) as 1 | 3)}><option value={1}>último ano</option><option value={3}>três anos</option></select></label>}
        </div>
      </div>
      <Separadores rotulo="Pormenores do artigo" atual={sep} mudar={setSep} itens={[{ id: 'encomenda', nome: 'Encomenda' }, { id: 'previsao', nome: 'Qualidade da previsão' }, { id: 'eventos', nome: `Promoções e ruturas (${meus.length})` }]}>
        <div className="stk-conteudo">
          {sep === 'encomenda' && <>
            <dl className="stk-contas">
              <div><dt>Stock e a caminho</dt><dd>{numero(p.posicao)}</dd></div><div><dt>Ponto de encomenda</dt><dd>{numero(p.ponto)}</dd></div>
              <div><dt>Venda até chegar</dt><dd>{numero(p.procura)}</dd></div><div><dt>Reserva</dt><dd>{numero(p.seguranca)}</dd></div>
              <div><dt>Cada encomenda cobre</dt><dd>{numero(p.semanasLote)} semanas</dd></div><div><dt>Risco de faltar antes de chegar</dt><dd>{numero(p.risco * 100)}%</dd></div>
            </dl>
            <p className="stk-suave">Mínimo de {numero(a.minimo)}, em múltiplos de {numero(a.multiplo)}. Custo unitário de {euros(a.custo)}.</p>
            <div className="stk-sim" aria-live="polite">{sim && simulacao ? <><p className={`nota ${sim.tom}`}>{sim.texto}</p><p>Satisfeitas {numero(simulacao.satisfeita * 100, 1)}% das unidades procuradas. Stock médio de {numero(simulacao.stockMedio)} unidades: {euros(simulacao.capital, 0)} parados, que custam cerca de {euros(simulacao.custoAno, 0)} por ano.</p></> : <p className="stk-suave">A simular um ano de vendas.</p>}</div>
          </>}
          {sep === 'previsao' && <>
            <p className={`nota ${v.tom}`}>{v.texto}</p>
            <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Erro de cada modelo"><table className="tabela"><thead><tr><th scope="col">Modelo</th><th scope="col" className="num">Erro na escolha</th><th scope="col" className="num">Erro na prova</th></tr></thead>
              <tbody>{an.ensaios.map((e) => <tr key={e.modelo}><th scope="row">{modelos[e.modelo].nome} {e.modelo === an.escolhido && <span className="etiqueta info">Em uso</span>}<small>{modelos[e.modelo].explica}</small></th><td className="num">{numero(an.intermitente ? e.rmsseEscolha : e.maseEscolha, 2)}</td><td className="num">{numero(an.intermitente ? e.rmsse : e.mase, 2)}</td></tr>)}</tbody></table></div>
            <p className="stk-suave">{an.intermitente ? 'Erro RMSSE, próprio para vendas ocasionais.' : 'Erro MASE.'} Menor é melhor; o valor a bater é o do ingénuo ({numero(an.intermitente ? base.rmsse : base.mase, 2)} na prova). Foram {an.ensaiosFeitos} ensaios de {H} semanas, cada um só com as vendas anteriores.</p>
            <details><summary>Previsão em tabela</summary><div className="tabela-caixa stk-valores" tabIndex={0} role="region" aria-label="Previsão por semana"><table className="tabela"><thead><tr><th scope="col">Semana de</th><th scope="col" className="num">Previsto</th><th scope="col" className="num">Intervalo de 80%</th><th scope="col" className="num">Há um ano</th></tr></thead><tbody>{an.baixo.map((b, h) => <tr key={h}><th scope="row">{data(somarSemanas(dados.inicio, n + h))}</th><td className="num">{numero(an.futuro[h]!)}</td><td className="num">{numero(b)} a {numero(Math.max(an.alto[h]!, an.futuro[h]!))}</td><td className="num">{n >= 52 ? numero(a.vendas[n - 52 + h]!) : ''}</td></tr>)}</tbody></table></div></details>
          </>}
          {sep === 'eventos' && <>
            <p>Uma promoção marcada deixa de contar como procura normal. {an.efeito ? `Neste artigo, as passadas multiplicaram as vendas por ${numero(an.efeito, 1)}, e as futuras usam esse valor.` : 'Sem promoções passadas, as futuras usam o aumento que indicar.'} Uma rutura marca semanas em que não havia o que vender.</p>
            <div className="stk-evento">
              <label className="campo">Tipo<select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as Evento['tipo'] })}><option value="promocao">Promoção</option><option value="rutura">Rutura de stock</option></select></label>
              <label className="campo">Semana<input type="date" value={novo.semana} onChange={(e) => setNovo({ ...novo, semana: e.target.value })} /></label>
              {novo.tipo === 'promocao' && <label className="campo">Aumento (%)<input inputMode="numeric" value={novo.efeito} disabled={!!an.efeito} onChange={(e) => setNovo({ ...novo, efeito: e.target.value })} /></label>}
              <button type="button" className="bt" onClick={juntar} disabled={ocupado}>{ocupado ? 'A calcular' : 'Marcar'}</button>
            </div>
            {erro && <p className="nota mau" role="alert">{erro}</p>}
            {meus.length > 0 && <ul className="stk-eventos">{meus.map((e) => <li key={e.semana}><span>{e.tipo === 'promocao' ? 'Promoção' : 'Rutura'}, semana de {data(e.semana)}{e.semana >= proxima ? ' (futura)' : ''}</span><button type="button" className="bt simples" aria-label={`Remover evento da semana de ${data(e.semana)}`} disabled={ocupado} onClick={() => mudarEventos(eventos.filter((x) => x !== e))}>Remover</button></li>)}</ul>}
          </>}
        </div>
      </Separadores>
    </article>
  )
}
