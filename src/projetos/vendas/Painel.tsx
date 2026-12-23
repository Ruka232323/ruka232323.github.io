import { useMemo, useState } from 'react'
import { numero } from '../../comum/ui'
import { useConsulta, useVendas } from './contexto'
import { eur0, pct, pontos, tom, variacaoTexto } from './formato'
import { Barras, Evolucao, Quadro, type PontoMes } from './graficos'
import * as q from './nucleo/consultas'
import { semFiltros, temHomologo } from './nucleo/estado'
import { detetarSinais, variacao, type Falha, type Parado, type PorNome } from './nucleo/sinais'

interface Totais { vendas: number | null; margem: number | null; unidades: number | null; bruto: number | null; desconto: number | null; linhas: number; vendas_homologo: number | null; margem_homologo: number | null; unidades_homologo: number | null; bruto_homologo: number | null; desconto_homologo: number | null }

function Indicadores() {
  const { estado } = useVendas()
  const r = useConsulta<Totais>(q.indicadores(estado))
  const t = r.linhas[0]
  const h = temHomologo(estado)
  if (r.erro) return <p className="nota mau" role="alert">Não foi possível calcular os indicadores. {r.erro}</p>
  const razao = (a: number | null | undefined, b: number | null | undefined) => (b ? (100 * (a ?? 0)) / b : null)
  const dif = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b)
  const margem = razao(t?.margem, t?.vendas), margemH = razao(t?.margem_homologo, t?.vendas_homologo)
  const desc = razao(t?.desconto, t?.bruto), descH = razao(t?.desconto_homologo, t?.bruto_homologo)
  const preco = t?.unidades ? (t.vendas ?? 0) / t.unidades : null, precoH = t?.unidades_homologo ? (t.vendas_homologo ?? 0) / t.unidades_homologo : null
  const v = (a?: number | null, b?: number | null) => variacao(a ?? null, b ?? null)
  const itens = [
    { nome: 'Vendas líquidas', valor: eur0(t?.vendas ?? 0), d: v(t?.vendas, t?.vendas_homologo), f: variacaoTexto, bom: true },
    { nome: 'Margem', valor: eur0(t?.margem ?? 0), d: v(t?.margem, t?.margem_homologo), f: variacaoTexto, bom: true },
    { nome: 'Margem em percentagem', valor: margem === null ? 'n/d' : pct(margem), d: dif(margem, margemH), f: pontos, bom: true },
    { nome: 'Unidades', valor: numero(t?.unidades ?? 0), d: v(t?.unidades, t?.unidades_homologo), f: variacaoTexto, bom: true },
    { nome: 'Preço médio', valor: preco === null ? 'n/d' : `${numero(preco, 2)} €`, d: v(preco, precoH), f: variacaoTexto, bom: true },
    { nome: 'Desconto médio', valor: desc === null ? 'n/d' : pct(desc), d: dif(desc, descH), f: pontos, bom: false },
  ]
  return (
    <dl className={`indicadores vendas-indicadores ${r.aCarregar ? 'vendas-espera' : ''}`}>
      {itens.map((i) => (
        <div key={i.nome}><dt>{i.nome}</dt><dd>{t ? i.valor : '...'}<small>{!h ? 'sem homólogo' : i.d === null ? 'sem homólogo' : <><span className={tom(i.d, i.bom)}>{i.f(i.d)}</span> face ao homólogo</>}</small></dd></div>
      ))}
    </dl>
  )
}

function Investigar() {
  const { estado, mudar, verSql } = useVendas()
  // Calculado sobre a rede inteira, para a lista não mudar enquanto se filtra.
  const rede = useMemo(() => ({ ...estado, medida: 'vendas' as const, filtros: semFiltros() }), [estado])
  const lojas = useConsulta<PorNome>(q.porLoja(rede)), cats = useConsulta<PorNome>(q.porCategoria(rede))
  const parados = useConsulta<Parado>(q.vendedoresParados(rede)), falhas = useConsulta<Falha>(q.falhasDeProduto(rede))
  const aCarregar = lojas.aCarregar || cats.aCarregar || parados.aCarregar || falhas.aCarregar
  const sinais = useMemo(() => (aCarregar ? [] : detetarSinais(lojas.linhas, cats.linhas, parados.linhas, falhas.linhas)), [aCarregar, lojas.linhas, cats.linhas, parados.linhas, falhas.linhas])
  return (
    <Quadro titulo="A investigar" sub="Desvios encontrados na rede inteira, neste período" r={{ aCarregar, erro: '' }}
      extra={<button type="button" className="bt simples" aria-label="Ver a consulta SQL de A investigar" onClick={() => verSql(q.falhasDeProduto(rede))}>SQL</button>}>
      {!temHomologo(estado) ? <p className="vazio">Sem o ano anterior não há com que comparar.</p> : sinais.length === 0 && !aCarregar ? <p className="vazio">Nada fora do normal neste período.</p> : (
        <ul className="vendas-sinais">
          {sinais.map((s) => {
            const ativo = estado.filtros[s.dimensao].length === 1 && estado.filtros[s.dimensao][0] === s.id
            return (
              <li key={s.dimensao + s.id}>
                <div><span className="etiqueta atencao">{s.tipo}</span><strong>{s.titulo}</strong><p>{s.texto}</p></div>
                <button type="button" className="bt" aria-pressed={ativo} aria-label={ativo ? `Retirar filtro ${s.titulo}` : `Filtrar por ${s.titulo}`}
                  onClick={() => mudar({ ...estado, filtros: { ...semFiltros(), ...(ativo ? {} : { [s.dimensao]: [s.id] }) } })}>{ativo ? 'Retirar' : 'Filtrar'}</button>
              </li>
            )
          })}
        </ul>
      )}
    </Quadro>
  )
}

export function Painel() {
  const { estado } = useVendas()
  const [tabela, setTabela] = useState(false)
  const h = temHomologo(estado)
  const nome = estado.medida === 'vendas' ? 'Vendas' : 'Margem'
  const sql = { mes: q.evolucao(estado), loja: q.porLoja(estado), categoria: q.porCategoria(estado), produto: q.porProduto(estado), vendedor: q.porVendedor(estado) }
  const mes = useConsulta<PontoMes>(sql.mes), loja = useConsulta<PorNome>(sql.loja), categoria = useConsulta<PorNome>(sql.categoria)
  const produto = useConsulta<PorNome>(sql.produto), vendedor = useConsulta<PorNome>(sql.vendedor)
  const nota = h ? 'O traço marca o homólogo' : undefined
  return (
    <>
      <Indicadores />
      <div className="vendas-grelha">
        <Quadro titulo={`${nome} por mês`} sub="Clique num mês para filtrar" sql={sql.mes} r={mes} extra={<button type="button" className="bt simples" onClick={() => setTabela(!tabela)}>{tabela ? 'Gráfico' : 'Tabela'}</button>}>
          <Evolucao estado={estado} linhas={mes.linhas} homologo={h} tabela={tabela} />
        </Quadro>
        <Quadro titulo={`${nome} por loja`} sub={nota} sql={sql.loja} r={loja}><Barras dimensao="loja" linhas={loja.linhas} homologo={h} /></Quadro>
        <Quadro titulo={`${nome} por categoria`} sub={nota} sql={sql.categoria} r={categoria}><Barras dimensao="categoria" linhas={categoria.linhas} homologo={h} /></Quadro>
        <Investigar />
        <Quadro titulo={`${nome} por produto`} sub={nota} sql={sql.produto} r={produto}><Barras dimensao="produto" linhas={produto.linhas} homologo={h} /></Quadro>
        <Quadro titulo={`${nome} por vendedor`} sub={nota} sql={sql.vendedor} r={vendedor}><Barras dimensao="vendedor" linhas={vendedor.linhas} homologo={h} /></Quadro>
      </div>
    </>
  )
}
