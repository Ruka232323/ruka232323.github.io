import { useMemo, useState } from 'react'
import { descarregar, euros, numero } from '../../comum/ui'
import { useConsulta, useVendas } from './contexto'
import { eur0, pct } from './formato'
import { Quadro } from './graficos'
import { CAMPOS, MEDIDAS, tabelaDinamica, type Campo, type MedidaTabela } from './nucleo/consultas'
import { paraCsv } from './nucleo/csv'
import { montarDinamica } from './nucleo/dinamica'
import { mesCurto } from './nucleo/estado'

const campos = Object.keys(CAMPOS) as Campo[], medidas = Object.keys(MEDIDAS) as MedidaTabela[]
export function Dinamica() {
  const { estado } = useVendas()
  const [linha, setLinha] = useState<Campo>('categoria')
  const [coluna, setColuna] = useState<Campo | ''>('loja')
  const [medida, setMedida] = useState<MedidaTabela>('margem_pct')
  const [historico, setHistorico] = useState(false)
  const [ordem, setOrdem] = useState<{ c: number; desce: boolean } | null>(null)
  const sql = tabelaDinamica(estado, linha, coluna, medida, historico)
  const r = useConsulta(sql)
  const t = useMemo(() => montarDinamica(r.linhas), [r.linhas])
  const tipo = MEDIDAS[medida].tipo
  const f = (v: number | null) => (v === null ? '' : tipo === 'pct' ? pct(v) : tipo === 'numero' ? numero(v) : medida === 'preco_medio' ? euros(v) : eur0(v))
  const nome = (c: Campo | '', v: string) => (c === 'mes' ? `${mesCurto(v)} ${v.slice(0, 4)}` : c === 'dia_semana' ? v.slice(2) : v)
  // Coluna -1 é o nome; a última é o total.
  const linhas = useMemo(() => {
    if (!ordem) return t.linhas
    const v = (l: (typeof t.linhas)[number]) => (ordem.c >= t.colunas.length ? l.total : l.valores[ordem.c]) ?? -Infinity
    return [...t.linhas].sort((a, b) => (ordem.c < 0 ? a.nome.localeCompare(b.nome, 'pt') : v(a) - v(b)) * (ordem.desce ? -1 : 1))
  }, [t, ordem])
  const cor = (v: number | null) => (v === null || t.maximo === t.minimo ? undefined : { background: `color-mix(in srgb, var(--s1) ${Math.round((26 * (v - t.minimo)) / (t.maximo - t.minimo))}%, transparent)` })
  const cabeca = (texto: string, c: number) => (
    <th key={c} scope="col" className={c < 0 ? undefined : 'num'} aria-sort={ordem?.c === c ? (ordem.desce ? 'descending' : 'ascending') : undefined}>
      <button type="button" className="vendas-ligacao" onClick={() => setOrdem(ordem?.c === c ? { c, desce: !ordem.desce } : { c, desce: c >= 0 })}>{texto}</button>
    </th>
  )
  const exportar = () => {
    const casas = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100)
    descarregar(`vendas-${linha}${coluna ? `-${coluna}` : ''}.csv`, paraCsv(
      [CAMPOS[linha].nome, ...t.colunas.map((c) => nome(coluna, c)), 'Total'],
      [...linhas.map((l) => [nome(linha, l.nome), ...l.valores.map(casas), casas(l.total)]), ['Total', ...t.totais.map(casas), casas(t.geral)]]), 'text/csv;charset=utf-8')
  }
  return (
    <>
      <div className="vendas-opcoes">
        <label className="campo">Linhas<select value={linha} onChange={(e) => { setLinha(e.target.value as Campo); setOrdem(null) }}>{campos.map((c) => <option key={c} value={c}>{CAMPOS[c].nome}</option>)}</select></label>
        <label className="campo">Colunas<select value={coluna} onChange={(e) => { setColuna(e.target.value as Campo | ''); setOrdem(null) }}><option value="">Nenhuma</option>{campos.map((c) => <option key={c} value={c} disabled={c === linha}>{CAMPOS[c].nome}</option>)}</select></label>
        <label className="campo">Valores<select value={medida} onChange={(e) => setMedida(e.target.value as MedidaTabela)}>{medidas.map((m) => <option key={m} value={m}>{MEDIDAS[m].nome}</option>)}</select></label>
        <label className="campo">Período<select value={historico ? 'tudo' : 'painel'} onChange={(e) => setHistorico(e.target.value === 'tudo')}><option value="painel">O do painel</option><option value="tudo">Todo o histórico</option></select></label>
        <button type="button" className="bt principal" onClick={exportar} disabled={!t.linhas.length}>Exportar CSV</button>
      </div>
      <Quadro titulo={`${MEDIDAS[medida].nome} por ${CAMPOS[linha].nome.toLowerCase()}${coluna && coluna !== linha ? ` e ${CAMPOS[coluna].nome.toLowerCase()}` : ''}`} sub="Os tons mais fortes são os valores mais altos. Clique num cabeçalho para ordenar." sql={sql} r={r}>
        {!t.linhas.length ? <p className="vazio">{r.aCarregar ? 'A calcular.' : 'Sem vendas com estes filtros.'}</p> : (
          <div className="tabela-caixa vendas-dinamica" tabIndex={0} role="region" aria-label="Tabela dinâmica">
            <table className="tabela">
              <thead><tr>{cabeca(CAMPOS[linha].nome, -1)}{t.colunas.map((c, i) => cabeca(nome(coluna, c), i))}{cabeca('Total', t.colunas.length)}</tr></thead>
              <tbody>{linhas.map((l) => <tr key={l.nome}><th scope="row">{nome(linha, l.nome)}</th>{l.valores.map((v, i) => <td key={t.colunas[i]} className="num" style={cor(v)}>{f(v)}</td>)}<td className="num" style={t.colunas.length ? undefined : cor(l.total)}><strong>{f(l.total)}</strong></td></tr>)}</tbody>
              <tfoot><tr><th scope="row">Total</th>{t.totais.map((v, i) => <td key={t.colunas[i]} className="num">{f(v)}</td>)}<td className="num">{f(t.geral)}</td></tr></tfoot>
            </table>
          </div>
        )}
      </Quadro>
    </>
  )
}
