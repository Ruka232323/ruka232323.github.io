import { useMemo, useState } from 'react'
import { useConsulta, useVendas } from './contexto'
import { comSinal, eur0, pct, tom, variacaoTexto } from './formato'
import { Cascata, NOMES_EFEITO, Quadro } from './graficos'
import { paraDecompor } from './nucleo/consultas'
import { decompor, EFEITOS, type Celula, type Efeito } from './nucleo/decomposicao'
import { nomeDe, temHomologo } from './nucleo/estado'
import { variacao } from './nucleo/sinais'

export function Variacao() {
  const { estado, alternar } = useVendas()
  const [por, setPor] = useState<'loja' | 'produto'>('loja')
  const [todos, setTodos] = useState(false)
  const margem = estado.medida === 'margem'
  const sql = paraDecompor(estado)
  const r = useConsulta<Celula>(sql)
  const d = useMemo(() => decompor(r.linhas, margem), [r.linhas, margem])
  if (!temHomologo(estado)) return <p className="nota">Não há dados do ano anterior para este período. Escolha um período a partir de janeiro de 2025.</p>
  if (!r.erro && !r.linhas.length) return <p className="vazio">{r.aCarregar ? 'A calcular.' : 'Sem vendas com estes filtros, nem no homólogo.'}</p>

  const chaves: Efeito[] = margem ? EFEITOS : EFEITOS.slice(0, 4)
  const ordenados = [...chaves].sort((a, b) => Math.abs(d.efeitos[b]) - Math.abs(d.efeitos[a]))
  const nome = margem ? 'A margem' : 'As vendas'
  const principal = ordenados[0]!, segundo = ordenados[1]!
  const v = variacao(d.depois, d.antes)
  const lista = por === 'loja' ? d.lojas : d.produtos
  const vistos = todos ? lista : lista.slice(0, 10)
  return (
    <div className={r.aCarregar ? 'vendas-espera' : undefined}>
      <p className="nota vendas-resumo">
        {nome} {d.total === 0 ? (margem ? 'ficou igual ao homólogo' : 'ficaram iguais ao homólogo') : `${d.total > 0 ? (margem ? 'subiu' : 'subiram') : margem ? 'desceu' : 'desceram'} ${eur0(Math.abs(d.total) / 100)}`}{v !== null && d.total !== 0 && ` (${variacaoTexto(v)})`}, de {eur0(d.antes / 100)} para {eur0(d.depois / 100)}.{' '}
        O que mais pesou foi o {NOMES_EFEITO[principal].nome.toLowerCase()} ({comSinal(d.efeitos[principal] / 100)}), seguido do {NOMES_EFEITO[segundo].nome.toLowerCase()} ({comSinal(d.efeitos[segundo] / 100)}).
      </p>
      <div className="vendas-explica">
        <Quadro titulo="Efeitos na diferença" sub="Cada efeito começa onde o anterior acaba" sql={sql} r={r}><Cascata efeitos={d.efeitos} total={d.total} chaves={chaves} /></Quadro>
        <Quadro titulo="Como ler">
          <dl className="vendas-efeitos">
            {chaves.map((k) => <div key={k}><dt>{NOMES_EFEITO[k].nome}</dt><dd className={tom(d.efeitos[k])}>{comSinal(d.efeitos[k] / 100)}</dd><dd>{NOMES_EFEITO[k].texto}</dd></div>)}
            <div><dt>Diferença</dt><dd>{comSinal(d.total / 100)}</dd><dd>Soma exata dos efeitos, ao cêntimo.</dd></div>
          </dl>
        </Quadro>
      </div>
      <Quadro titulo="Maiores contributos" sub="Quantidade junta volume e mix. Clique num nome para filtrar."
        extra={<div className="vendas-alterna" role="group" aria-label="Agrupar por">{(['loja', 'produto'] as const).map((x) => <button key={x} type="button" aria-pressed={por === x} onClick={() => { setPor(x); setTodos(false) }}>{x === 'loja' ? 'Por loja' : 'Por produto'}</button>)}</div>}>
        <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Maiores contributos para a diferença">
          <table className="tabela">
            <thead><tr><th scope="col">{por === 'loja' ? 'Loja' : 'Produto'}</th><th scope="col" className="num">Homólogo</th><th scope="col" className="num">Período</th><th scope="col" className="num">Diferença</th><th scope="col" className="num">Variação</th><th scope="col" className="num">Quantidade</th><th scope="col" className="num">Preço</th><th scope="col" className="num">Desconto</th>{margem && <th scope="col" className="num">Custo</th>}</tr></thead>
            <tbody>
              {vistos.map((c) => {
                const vc = variacao(c.depois, c.antes)
                return (
                  <tr key={c.id}>
                    <th scope="row"><button type="button" className="vendas-ligacao" aria-pressed={estado.filtros[por].includes(c.id)} onClick={() => alternar(por, c.id)}>{nomeDe(por, c.id)}</button></th>
                    <td className="num">{eur0(c.antes / 100)}</td><td className="num">{eur0(c.depois / 100)}</td>
                    <td className={`num ${tom(c.total)}`}><strong>{comSinal(c.total / 100)}</strong></td><td className="num">{vc === null ? 'novo' : comSinal(vc, pct)}</td>
                    <td className="num">{comSinal(c.quantidade / 100)}</td><td className="num">{comSinal(c.preco / 100)}</td><td className="num">{comSinal(c.desconto / 100)}</td>{margem && <td className="num">{comSinal(c.custo / 100)}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {lista.length > 10 && <button type="button" className="bt simples" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Mostrar todos (${lista.length})`}</button>}
      </Quadro>
    </div>
  )
}
