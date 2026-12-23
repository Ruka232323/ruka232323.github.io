import { useRef, useState } from 'react'
import { numero } from '../../comum/ui'
import type { Escolha } from './nucleo/duplicados'
import type { Plano } from './nucleo/limpar'
import type { Decisao, Decisoes } from './nucleo/resultado'
import { mostrar, vazia, type Celula, type TipoColuna } from './nucleo/tipos'
import type { Aberto, Analise, GrupoVista } from './protocolo'

type Filtro = 'pordecidir' | 'juntar' | 'separar' | 'todos'
const inicial = (g: GrupoVista): Decisao => ({ acao: 'separar', fora: [], escolhas: g.sugestao })
const ver = (v: Celula, tipo: TipoColuna) => (tipo === 'valor' && typeof v === 'number' ? numero(v, 2) : mostrar(v))
const pct = (v: number) => `${Math.round(v * 100)}%`

function Detalhe({ g, aberto, plano, decisao, decidir }: { g: GrupoVista; aberto: Aberto; plano: Plano; decisao: Decisao | undefined; decidir: (d: Decisao | null, avancar: boolean) => void }) {
  const [rascunho, setRascunho] = useState<Decisao>(decisao ?? inicial(g))
  const mudar = (d: Decisao) => { setRascunho(d); if (decisao?.acao === 'juntar') decidir({ ...d, acao: 'juntar' }, false) }
  const dentro = g.linhas.filter((l) => !rascunho.fora.includes(l.indice))
  const escolhido = (c: number): Escolha => { const e = rascunho.escolhas[c]!; return e === 'soma' || dentro.some((l) => l.indice === e) ? e : (dentro[0]?.indice ?? 0) }
  const somaveis = (c: number) => plano.tipos[c] === 'valor' && dentro.filter((l) => typeof l.valores[c] === 'number').length > 1
  const soma = (c: number) => Math.round(dentro.reduce((s, l) => s + (typeof l.valores[c] === 'number' ? (l.valores[c] as number) : 0), 0) * 100) / 100
  const numeroDe = (i: number) => g.linhas.find((l) => l.indice === i)!.numero
  return (
    <section className="excel-detalhe" aria-label={`Grupo das linhas ${g.linhas.map((l) => l.numero).join(', ')}`}>
      <div className="excel-cab-regra">
        <div><h2>{mostrar(g.linhas[0]!.valores[plano.tipos.indexOf('nome')] ?? null) || `Linha ${g.linhas[0]!.numero}`}</h2>
          <p><span className={`etiqueta ${g.certeza === 'alta' ? 'bom' : 'atencao'}`}>{g.certeza === 'alta' ? 'Certeza alta' : 'A rever'}</span> Semelhança de {pct(g.pontos)}. {decisao && <strong>{decisao.acao === 'juntar' ? 'Vai ser junto.' : 'Marcado como pessoas diferentes.'}</strong>}</p></div>
        <div className="excel-decidir">
          <button type="button" className="bt principal" disabled={dentro.length < 2} onClick={() => decidir({ ...rascunho, acao: 'juntar' }, true)}>Juntar</button>
          <button type="button" className="bt" onClick={() => decidir({ ...rascunho, acao: 'separar' }, true)}>São diferentes</button>
          {decisao && <button type="button" className="bt simples" onClick={() => decidir(null, false)}>Desfazer</button>}
        </div>
      </div>
      <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Fichas lado a lado">
        <table className="tabela excel-fichas">
          <thead><tr><th scope="col">Valor que fica</th>{g.linhas.map((l) => <th key={l.indice} scope="col">Linha {l.numero}{g.linhas.length > 2 && <label className="excel-incluir"><input type="checkbox" checked={!rascunho.fora.includes(l.indice)} onChange={(e) => mudar({ ...rascunho, fora: e.target.checked ? rascunho.fora.filter((x) => x !== l.indice) : [...rascunho.fora, l.indice] })} />Incluir</label>}</th>)}{plano.tipos.includes('valor') && <th scope="col">Soma</th>}</tr></thead>
          <tbody>{aberto.cabecalhos.map((h, c) => {
            const e = escolhido(c)
            const iguais = new Set(dentro.map((l) => mostrar(l.valores[c]!))).size === 1
            return (
              <tr key={h}><th scope="row">{h}</th>
                {g.linhas.map((l) => {
                  const v = l.valores[c]!, fora = rascunho.fora.includes(l.indice)
                  return <td key={l.indice} className={fora ? 'excel-fora' : !iguais && e === l.indice ? 'excel-fica' : undefined}>{iguais || fora ? ver(v, plano.tipos[c]!) || <span className="excel-vazio">vazio</span> : <label><input type="radio" name={`${g.id}-${c}`} checked={e === l.indice} onChange={() => mudar({ ...rascunho, escolhas: { ...rascunho.escolhas, [c]: l.indice } })} /><span>{vazia(v) ? <span className="excel-vazio">vazio</span> : ver(v, plano.tipos[c]!)}</span></label>}</td>
                })}
                {plano.tipos.includes('valor') && <td className={e === 'soma' ? 'excel-fica' : undefined}>{somaveis(c) && <label><input type="radio" name={`${g.id}-${c}`} checked={e === 'soma'} onChange={() => mudar({ ...rascunho, escolhas: { ...rascunho.escolhas, [c]: 'soma' } })} /><span>{numero(soma(c), 2)}</span></label>}</td>}
              </tr>
            )
          })}</tbody>
        </table>
      </div>
      <h3>Porque aparecem juntas</h3>
      {g.pares.map((p) => (
        <div key={`${p.a}-${p.b}`} className="excel-porque">
          <p>Linhas {numeroDe(p.a)} e {numeroDe(p.b)}: <strong>{pct(p.pontos)}</strong></p>
          <ul>{p.campos.map((x) => <li key={x.campo} className={x.semelhanca >= 0.85 ? 'sim' : x.semelhanca >= 0.6 ? 'meio' : 'nao'}><span>{x.semelhanca >= 0.85 ? 'A favor' : x.semelhanca >= 0.6 ? 'Em parte' : 'Contra'}</span>{x.motivo}</li>)}</ul>
        </div>
      ))}
    </section>
  )
}

export function Duplicados({ aberto, plano, analise, decisoes, mudar, seguinte }: { aberto: Aberto; plano: Plano; analise: Analise; decisoes: Decisoes; mudar: (d: Decisoes) => void; seguinte: () => void }) {
  const [filtro, setFiltro] = useState<Filtro>('pordecidir')
  const [id, setId] = useState('')
  const lista = useRef<HTMLUListElement>(null)
  const estado = (g: GrupoVista): Filtro => decisoes[g.id]?.acao ?? 'pordecidir'
  const conta = (f: Filtro) => (f === 'todos' ? analise.grupos.length : analise.grupos.filter((g) => estado(g) === f).length)
  const vistos = analise.grupos.filter((g) => filtro === 'todos' || estado(g) === filtro)
  const atual = vistos.find((g) => g.id === id) ?? vistos[0]
  const altos = analise.grupos.filter((g) => g.certeza === 'alta' && !decisoes[g.id])
  const nome = plano.tipos.indexOf('nome')
  const decidir = (g: GrupoVista) => (d: Decisao | null, avancar: boolean) => {
    const { [g.id]: _, ...resto } = decisoes
    if (avancar) { const i = vistos.indexOf(g); setId((vistos[i + 1] ?? vistos[i - 1])?.id ?? '') }
    mudar(d ? { ...resto, [g.id]: d } : resto)
  }
  if (!analise.grupos.length) return <div className="excel-pilha"><p className="vazio">Não foram encontrados duplicados. Confirme no passo 2 se o nome, o NIF e os contactos têm o tipo certo.</p><div className="excel-fim"><button type="button" className="bt principal" onClick={seguinte}>Seguinte: descarregar</button></div></div>
  return (
    <div className="excel-pilha">
      <div className="excel-cab-regra">
        <p>Foram feitas {numero(analise.comparacoes)} comparações em vez de {numero(analise.possiveis)}, porque só se comparam fichas com algum dado em comum. Nenhuma ficha é junta sem a sua decisão.</p>
        {altos.length > 0 && <button type="button" className="bt" onClick={() => mudar({ ...decisoes, ...Object.fromEntries(altos.map((g) => [g.id, { ...inicial(g), acao: 'juntar' as const }])) })}>Juntar os {numero(altos.length)} de certeza alta</button>}
      </div>
      <div className="excel-dois">
        <div className="excel-lado">
          <label className="campo">Mostrar<select value={filtro} onChange={(e) => { setFiltro(e.target.value as Filtro); setId('') }}>{([['pordecidir', 'Por decidir'], ['juntar', 'A juntar'], ['separar', 'Diferentes'], ['todos', 'Todos']] as const).map(([v, n]) => <option key={v} value={v}>{n} ({conta(v)})</option>)}</select></label>
          <ul className="excel-grupos" ref={lista} aria-label="Grupos de possíveis duplicados">
            {vistos.map((g) => <li key={g.id}><button type="button" aria-current={g === atual || undefined} onClick={() => setId(g.id)}><strong>{mostrar(g.linhas[0]!.valores[nome] ?? null) || `Linha ${g.linhas[0]!.numero}`}</strong><span>{g.linhas.length} fichas, {pct(g.pontos)}</span><span className={`etiqueta ${estado(g) === 'juntar' ? 'info' : estado(g) === 'separar' ? '' : g.certeza === 'alta' ? 'bom' : 'atencao'}`}>{estado(g) === 'juntar' ? 'A juntar' : estado(g) === 'separar' ? 'Diferentes' : g.certeza === 'alta' ? 'Certeza alta' : 'A rever'}</span></button></li>)}
          </ul>
        </div>
        {atual ? <Detalhe key={atual.id + (decisoes[atual.id]?.acao ?? '')} g={atual} aberto={aberto} plano={plano} decisao={decisoes[atual.id]} decidir={decidir(atual)} /> : <p className="vazio">{filtro === 'pordecidir' ? 'Está tudo decidido.' : 'Não há grupos nesta lista.'}</p>}
      </div>
      <div className="excel-fim"><button type="button" className="bt principal" onClick={seguinte}>Seguinte: descarregar</button></div>
    </div>
  )
}
