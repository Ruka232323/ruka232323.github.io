import { useEffect, useState } from 'react'
import { numero } from '../../comum/ui'
import { pedir } from './cliente'
import { chaveExcecao, type Plano } from './nucleo/limpar'
import { REGRAS, serve, type IdRegra } from './nucleo/regras'
import { eData, mostrar, type Celula } from './nucleo/tipos'
import { POR_PAGINA, type Aberto, type Analise, type ItemAlteracao } from './protocolo'

type Vista = IdRegra | 'manual' | 'pendentes'

/** Mostra os espaços a mais, que de outra forma não se veem, e o tipo quando o texto é igual. */
function Valor({ v, espacos }: { v: Celula; espacos: boolean }) {
  if (v === null) return <span className="excel-vazio">vazio</span>
  const t = mostrar(v)
  if (!espacos) return <>{t}{typeof v === 'number' && <small className="excel-genero"> número</small>}{eData(v) && <small className="excel-genero"> data</small>}</>
  return <span className="excel-espacos">{t.split(/(^\s+|\s+$|\s{2,})/).map((p, i) => (/^\s+$/.test(p) && p.length > 0 && (p.length > 1 || i === 1 || i === t.length - 1 || !t.trim().includes(p)) ? <mark key={i} title="Espaços a mais">{'·'.repeat(p.length)}</mark> : p))}</span>
}

function Pendentes({ aberto, analise, plano, mudar }: { aberto: Aberto; analise: Analise; plano: Plano; mudar: (p: Plano) => void }) {
  const [filtro, setFiltro] = useState('')
  const tipos = [...new Set(analise.pendentes.map((p) => p.problema))]
  const vistos = analise.pendentes.filter((p) => !filtro || p.problema === filtro)
  const guardar = (linha: number, coluna: number, valor: string) => mudar({ ...plano, edicoes: { ...plano.edicoes, [`${linha}:${coluna}`]: valor } })
  if (!analise.totalPendentes) return <p className="vazio">Não há valores por confirmar.</p>
  return (
    <>
      <div className="excel-cab-regra">
        <div><h2>Por confirmar</h2><p>As regras não inventam dados. Escreva o valor certo, ou deixe ficar: o Excel final assinala estas células.</p></div>
        <label className="campo">Problema<select value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Todos</option>{tipos.map((t) => <option key={t}>{t}</option>)}</select></label>
      </div>
      <div className="tabela-caixa excel-lista" tabIndex={0} role="region" aria-label="Valores por confirmar">
        <table className="tabela"><thead><tr><th scope="col" className="num">Linha</th><th scope="col">Nome</th><th scope="col">Problema</th><th scope="col">Valor certo</th></tr></thead>
          <tbody>{vistos.map((p) => (
            <tr key={`${p.linha}:${p.coluna}`}><td className="num">{p.numero}</td><td>{p.nome}</td><td>{p.problema}</td>
              <td><form className="excel-editar" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('v') as string; if (v !== mostrar(p.valor)) guardar(p.linha, p.coluna, v) }}><input name="v" className="entrada" defaultValue={mostrar(p.valor)} aria-label={`${aberto.cabecalhos[p.coluna]} da linha ${p.numero}`} autoComplete="off" /><button className="bt">Guardar</button></form></td></tr>
          ))}</tbody></table>
      </div>
      {analise.totalPendentes > analise.pendentes.length && <p>Mostram-se os primeiros {numero(analise.pendentes.length)} de {numero(analise.totalPendentes)}.</p>}
    </>
  )
}

function Alteracoes({ aberto, analise, plano, mudar, regra }: { aberto: Aberto; analise: Analise; plano: Plano; mudar: (p: Plano) => void; regra: IdRegra | 'manual' }) {
  const [coluna, setColuna] = useState<number | null>(null)
  const [pagina, setPagina] = useState(0)
  const [r, setR] = useState<{ total: number; itens: ItemAlteracao[] } | null>(null)
  useEffect(() => {
    let vivo = true
    pedir({ tipo: 'alteracoes', regra, coluna, pagina }).then((x) => { if (vivo) setR(x) }, () => {})
    return () => { vivo = false }
  }, [regra, coluna, pagina, analise])
  const def = REGRAS.find((x) => x.id === regra)
  const desligada = regra !== 'manual' && plano.desligadas.includes(regra)
  const colunas = def ? plano.tipos.flatMap((t, c) => (serve(def, t) ? [c] : [])) : []
  const desfazer = (i: ItemAlteracao) => {
    if (regra === 'manual') { const { [`${i.linha}:${i.coluna}`]: _, ...resto } = plano.edicoes; mudar({ ...plano, edicoes: resto }); return }
    const k = chaveExcecao(regra, i.linha, i.coluna)
    mudar({ ...plano, excecoes: i.desfeita ? plano.excecoes.filter((x) => x !== k) : [...plano.excecoes, k] })
  }
  const paginas = Math.ceil((r?.total ?? 0) / POR_PAGINA)
  return (
    <>
      <div className="excel-cab-regra">
        <div><h2>{def?.nome ?? 'Correções manuais'}</h2><p>{def?.descricao ?? 'Valores escritos por si.'}</p></div>
        {colunas.length > 1 && <label className="campo">Coluna<select value={coluna ?? ''} onChange={(e) => { setColuna(e.target.value === '' ? null : Number(e.target.value)); setPagina(0) }}><option value="">Todas</option>{colunas.map((c) => <option key={c} value={c}>{aberto.cabecalhos[c]}</option>)}</select></label>}
      </div>
      {desligada ? <p className="vazio">Regra desligada. Os valores ficam como estavam no ficheiro.</p> : !r ? <p className="vazio">A carregar.</p> : r.total === 0 ? <p className="vazio">Esta regra não encontrou nada para corrigir.</p> : (
        <>
          <div className="tabela-caixa excel-lista" tabIndex={0} role="region" aria-label="Alterações, antes e depois">
            <table className="tabela"><thead><tr><th scope="col" className="num">Linha</th>{colunas.length !== 1 && <th scope="col">Coluna</th>}<th scope="col">Antes</th><th scope="col">Depois</th><th scope="col"><span className="so-leitor">Ação</span></th></tr></thead>
              <tbody>{r.itens.map((i) => (
                <tr key={`${i.linha}:${i.coluna}`} className={i.desfeita ? 'excel-desfeita' : undefined}>
                  <td className="num">{i.numero}</td>{colunas.length !== 1 && <td>{aberto.cabecalhos[i.coluna]}</td>}
                  <td className="excel-antes"><Valor v={i.antes} espacos={regra === 'espacos'} /></td><td className="excel-depois">{i.desfeita ? 'Não aplicada' : <Valor v={i.depois} espacos={false} />}</td>
                  <td><button type="button" className="bt simples" onClick={() => desfazer(i)} aria-label={`${i.desfeita ? 'Voltar a aplicar' : 'Desfazer'} na linha ${i.numero}`}>{i.desfeita ? 'Aplicar' : 'Desfazer'}</button></td>
                </tr>
              ))}</tbody></table>
          </div>
          {paginas > 1 && <div className="excel-paginas"><button type="button" className="bt" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Anterior</button><span>{numero(pagina * POR_PAGINA + 1)} a {numero(Math.min(r.total, (pagina + 1) * POR_PAGINA))} de {numero(r.total)}</span><button type="button" className="bt" disabled={pagina + 1 >= paginas} onClick={() => setPagina(pagina + 1)}>Seguinte</button></div>}
        </>
      )}
    </>
  )
}

export function Correcoes({ aberto, plano, analise, mudar, seguinte }: { aberto: Aberto; plano: Plano; analise: Analise; mudar: (p: Plano) => void; seguinte: () => void }) {
  const [vista, setVista] = useState<Vista>('data')
  const uteis = REGRAS.filter((r) => plano.tipos.some((t) => serve(r, t)))
  const atual: Vista = vista === 'pendentes' || vista === 'manual' || uteis.some((r) => r.id === vista) ? vista : 'espacos'
  const manuais = Object.keys(plano.edicoes).length
  const ligar = (id: IdRegra, sim: boolean) => mudar({ ...plano, desligadas: sim ? plano.desligadas.filter((x) => x !== id) : [...plano.desligadas, id] })
  const alta = analise.grupos.filter((g) => g.certeza === 'alta').length
  return (
    <div className="excel-pilha">
      <dl className="indicadores">
        <div><dt>Linhas</dt><dd>{numero(aberto.total)}<small>{aberto.cabecalhos.length} colunas reconhecidas</small></dd></div>
        <div><dt>Células corrigidas</dt><dd>{numero(analise.corrigidas)}<small>em {numero(aberto.total * aberto.cabecalhos.length)} células</small></dd></div>
        <div><dt>Por confirmar</dt><dd>{numero(analise.totalPendentes)}<small>valores que só uma pessoa resolve</small></dd></div>
        <div><dt>Possíveis duplicados</dt><dd>{numero(analise.grupos.length)}<small>grupos, {numero(alta)} com certeza alta</small></dd></div>
      </dl>
      <div className="excel-dois">
        <ul className="excel-regras" aria-label="Regras de correção">
          {uteis.map((r) => {
            const ligada = !plano.desligadas.includes(r.id)
            return (
              <li key={r.id} className={atual === r.id ? 'atual' : undefined}>
                <label className="excel-ligar"><input type="checkbox" checked={ligada} onChange={(e) => ligar(r.id, e.target.checked)} /><span className="so-leitor">Aplicar: {r.nome}</span></label>
                <button type="button" aria-current={atual === r.id || undefined} onClick={() => setVista(r.id)}><span>{r.nome}</span><span className="n">{ligada ? numero(analise.porRegra[r.id] ?? 0) : 'desligada'}</span></button>
              </li>
            )
          })}
          {manuais > 0 && <li className={`sem ${atual === 'manual' ? 'atual' : ''}`}><button type="button" aria-current={atual === 'manual' || undefined} onClick={() => setVista('manual')}><span>Correções manuais</span><span className="n">{manuais}</span></button></li>}
          <li className={`sem ${atual === 'pendentes' ? 'atual' : ''}`}><button type="button" aria-current={atual === 'pendentes' || undefined} onClick={() => setVista('pendentes')}><span>Por confirmar</span><span className="etiqueta atencao">{numero(analise.totalPendentes)}</span></button></li>
        </ul>
        <section className="excel-detalhe" aria-label="Detalhe da regra">
          {atual === 'pendentes' ? <Pendentes aberto={aberto} analise={analise} plano={plano} mudar={mudar} /> : <Alteracoes key={atual} aberto={aberto} analise={analise} plano={plano} mudar={mudar} regra={atual} />}
        </section>
      </div>
      <div className="excel-fim"><button type="button" className="bt principal" onClick={seguinte}>Seguinte: duplicados</button></div>
    </div>
  )
}
