import { data, euros, numero } from '../../comum/ui'
import { modelos, nomeModelo } from './catalogo'
import type { Dia } from './datas'
import { EtiquetaPrazo } from './Garantias'
import { nomePeca } from './pedido'
import type { painel } from './resumo'

export function Painel({ r, abrir, hoje }: { r: ReturnType<typeof painel>; abrir: (n: string) => void; hoje: Dia }) {
  const maximo = Math.max(1, ...r.avarias.flatMap((a) => Object.values(a.porModelo)))
  const partes = [
    { nome: 'Pago', valor: r.recuperado, n: `${r.pagos} pedidos`, cor: 'var(--s1)' },
    { nome: 'Aprovado, por pagar', valor: r.aprovadoPorPagar, n: `${r.porPagar} pedidos`, cor: 'var(--s2)' },
    { nome: 'À espera de decisão', valor: r.estimado, n: `${r.semDecisao} pedidos, valor estimado pelas regras`, cor: 'var(--s3)' },
  ]
  const soma = partes.reduce((s, p) => s + p.valor, 0)
  return (
    <div className="gar-grelha">
      <section>
        <h3>Valor a recuperar da marca</h3>
        <div className="gar-barra" aria-hidden="true">{partes.map((p) => p.valor > 0 && <i key={p.nome} style={{ flexGrow: p.valor, background: p.cor }} />)}</div>
        <table className="tabela"><thead><tr><th scope="col">Situação</th><th scope="col" className="num">Valor</th><th scope="col" className="num">Parte</th></tr></thead>
          <tbody>{partes.map((p) => <tr key={p.nome}><th scope="row"><i className="gar-cor" style={{ background: p.cor }} aria-hidden="true" />{p.nome}<small>{p.n}</small></th><td className="num">{euros(p.valor)}</td><td className="num">{soma ? numero((100 * p.valor) / soma) : 0}%</td></tr>)}
            <tr><th scope="row">Não coberto nos pedidos decididos</th><td className="num">{euros(r.recusado)}</td><td /></tr></tbody></table>
      </section>
      <section>
        <h3>A vencer</h3>
        {r.alertas.length ? <ul className="gar-alertas">{r.alertas.slice(0, 7).map(({ p, prazo }) => <li key={p.numero}><EtiquetaPrazo p={prazo} /><span><button type="button" className="gar-abrir" onClick={() => abrir(p.numero)}>{p.numero}</button> {prazo.quem === 'oficina' ? 'Oficina' : 'Marca'}: {prazo.oQue} até {data(prazo.data)}</span></li>)}</ul> : <p className="vazio">Nada a vencer nos próximos dois dias úteis.</p>}
        <p className="gar-suave">Prazos em dias úteis, sem feriados nacionais. Hoje: {data(hoje)}.</p>
      </section>
      <section className="gar-largo">
        <h3>Peças que mais avariam, por modelo</h3>
        <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Avarias por peça e modelo"><table className="tabela gar-calor">
          <thead><tr><th scope="col">Peça</th>{modelos.map((m) => <th key={m.id} scope="col" className="num">{nomeModelo(m.id)}</th>)}<th scope="col" className="num">Total</th><th scope="col" className="num">Valor pedido</th></tr></thead>
          <tbody>{r.avarias.slice(0, 10).map((a) => <tr key={a.ref}><th scope="row">{nomePeca(a.ref)}</th>
            {modelos.map((m) => { const n = a.porModelo[m.id]; return <td key={m.id} className="num" style={n ? { background: `color-mix(in oklab, var(--s1) ${Math.round(4 + (n / maximo) * 48)}%, var(--fundo))` } : undefined}>{a.aplicavel.includes(m.id) ? n : <span className="gar-suave">n.a.</span>}</td> })}
            <td className="num"><strong>{a.total}</strong></td><td className="num">{euros(a.valor)}</td></tr>)}</tbody></table></div>
        <p className="gar-suave">Número de pedidos. Mais escuro quer dizer mais avarias; n.a.: peça que o modelo não usa.</p>
      </section>
      <section>
        <h3>Porque não foi pago</h3>
        {r.recusas.length ? <table className="tabela"><thead><tr><th scope="col">Regra não cumprida</th><th scope="col" className="num">Pedidos</th></tr></thead><tbody>{r.recusas.map(([t, n]) => <tr key={t}><th scope="row">{t}</th><td className="num">{n}</td></tr>)}</tbody></table> : <p className="vazio">Sem recusas.</p>}
      </section>
      <section>
        <h3>Por oficina</h3>
        <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Resumo por oficina"><table className="tabela"><thead><tr><th scope="col">Oficina</th><th scope="col" className="num">Abertos</th><th scope="col" className="num">Pago</th><th scope="col" className="num">Coberto</th></tr></thead>
          <tbody>{r.porOficina.map((o) => <tr key={o.id}><th scope="row">{o.nome}</th><td className="num">{o.abertos} de {o.pedidos}</td><td className="num">{euros(o.pago, 0)}</td><td className="num">{o.cobertura === null ? 'Sem dados' : `${numero(o.cobertura * 100)}%`}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  )
}
