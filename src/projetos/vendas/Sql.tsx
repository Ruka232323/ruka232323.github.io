import { useEffect, useMemo, useRef, useState } from 'react'
import { numero } from '../../comum/ui'
import { useVendas } from './contexto'
import type { RespostaLivre } from './motor'
import * as q from './nucleo/consultas'
import { MAXIMO, validarLeitura } from './nucleo/leitura'
import { TABELAS } from './nucleo/modelo'
import type { Valor } from './nucleo/resultado'

const mostrar = (v: Valor, casas: number) => (v === null ? '' : typeof v === 'number' ? numero(v, casas) : String(v))
/** Identificadores e anos não levam separador de milhares. */
const semMilhares = (c: string) => /_id$|^(id|ano|mes|trimestre)$/.test(c)

export function Sql({ texto, setTexto }: { texto: string; setTexto: (s: string) => void }) {
  const { motor, estado } = useVendas()
  const [r, setR] = useState<RespostaLivre | null>(null)
  const [erro, setErro] = useState('')
  const [corre, setCorre] = useState(false)
  const doPainel = [['Indicadores', q.indicadores(estado)], ['Evolução mensal', q.evolucao(estado)], ['Por loja', q.porLoja(estado)], ['Por categoria', q.porCategoria(estado)], ['Por produto', q.porProduto(estado)], ['Por vendedor', q.porVendedor(estado)], ['Decomposição da variação', q.paraDecompor(estado)], ['Vendedores sem vendas', q.vendedoresParados(estado)], ['Artigos quase sem vendas', q.falhasDeProduto(estado)]] as const
  const correr = async (pedido = texto) => {
    if (corre) return
    const v = validarLeitura(pedido)
    if (!v.ok) { setErro(v.erro); setR(null); return }
    setErro(''); setCorre(true)
    try { setR(await motor.livre(v.sql)) } catch (e) { setR(null); setErro((e as Error).message) } finally { setCorre(false) }
  }
  const comCasas = useMemo(() => new Set(r?.colunas.filter((c) => r.linhas.some((l) => typeof l[c] === 'number' && !Number.isInteger(l[c])))), [r])
  const escolher = (v: string) => {
    const [grupo, i] = [v[0], Number(v.slice(1))]
    const sql = grupo === 'p' ? q.prontas[i]!.sql : doPainel[i]![1]
    setTexto(sql)
    void correr(sql)
  }
  // Quem chega de um gráfico vê logo o resultado da consulta.
  const primeira = useRef(true)
  useEffect(() => { if (primeira.current) { primeira.current = false; void correr() } })
  return (
    <div className="vendas-sql">
      <div>
        <label className="campo">Consultas prontas
          <select value="" onChange={(e) => escolher(e.target.value)}>
            <option value="" disabled>Escolher uma consulta</option>
            <optgroup label="Análises">{q.prontas.map((p, i) => <option key={p.nome} value={`p${i}`}>{p.nome}</option>)}</optgroup>
            <optgroup label="Por trás do painel, com os filtros atuais">{doPainel.map(([n], i) => <option key={n} value={`d${i}`}>{n}</option>)}</optgroup>
          </select>
        </label>
        <label className="campo">Consulta SQL
          <textarea className="vendas-editor" rows={13} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void correr() } }} />
        </label>
        <div className="vendas-correr">
          {corre ? <button type="button" className="bt" onClick={() => void motor.parar()}>Parar</button> : <button type="button" className="bt principal" onClick={() => void correr()}>Correr consulta</button>}
          <span>Ctrl e Enter também corre. Só leitura, até {numero(MAXIMO)} linhas e 20 segundos.</span>
        </div>
      </div>
      <details className="vendas-esquema" open>
        <summary>Tabelas</summary>
        <dl>{TABELAS.map((t) => <div key={t.nome}><dt>{t.nome}</dt><dd>{t.descricao}</dd><dd><code>{t.colunas.join(', ')}</code></dd></div>)}</dl>
      </details>
      <div className="vendas-resultado" aria-live="polite">
        {erro && <p className="nota mau" role="alert">{erro}</p>}
        {corre && !r && <p className="nota">A correr a consulta.</p>}
        {r && (
          <div className={corre ? 'vendas-espera' : undefined}>
            <p><strong>{numero(r.linhas.length)} {r.linhas.length === 1 ? 'linha' : 'linhas'}</strong> em {numero(r.ms, r.ms < 10 ? 1 : 0)} ms{r.cortado && `. Mostram-se as primeiras ${numero(MAXIMO)}.`}</p>
            {r.linhas.length === 0 ? <p className="vazio">A consulta não devolveu linhas.</p> : (
              <div className="tabela-caixa vendas-dinamica" tabIndex={0} role="region" aria-label="Resultado da consulta">
                <table className="tabela"><thead><tr>{r.colunas.map((c) => <th key={c} scope="col" className={typeof r.linhas[0]![c] === 'number' ? 'num' : undefined}>{c}</th>)}</tr></thead>
                  <tbody>{r.linhas.map((l, i) => <tr key={i}>{r.colunas.map((c) => <td key={c} className={typeof l[c] === 'number' ? 'num' : undefined}>{semMilhares(c) ? String(l[c] ?? '') : mostrar(l[c] ?? null, comCasas.has(c) ? 2 : 0)}</td>)}</tr>)}</tbody></table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
