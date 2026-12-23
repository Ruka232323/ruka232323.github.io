import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent } from 'react'
import { Janela, Separadores, data as dataPt, descarregar, numero } from '../../comum/ui'
import type { Pedido, Resposta } from './conciliacao.worker'
import { gerarExemplo } from './exemplo'
import { centimos } from './leitura'
import { CATEGORIAS, TRATAMENTOS, corresponder, semFatura, tratamentos, type Tratamento } from './manual'
import { euros } from './motor'
import { calcularSaldos, mapaCsv, restos, type EmTransito, type Saldos } from './saldos'
import { DEFINICOES, DESTINOS, ETAPAS, nivel, type Correspondencia, type Definicoes, type Fatura, type Movimento, type Nivel } from './tipos'
import { reduzir, type Acao, type Trabalho } from './trabalho'
import './conciliacao.css'

type Aba = 'confirmar' | 'resolver' | 'conciliados' | 'saldos'
const NIVEIS: Record<Nivel, { nome: string; classe: string }> = { alta: { nome: 'Alta', classe: 'bom' }, media: { nome: 'Média', classe: 'atencao' }, baixa: { nome: 'Baixa', classe: 'mau' } }
const PASSO = 60
const minusculas = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function Conciliacao() {
  const [t, agir] = useReducer(reduzir, null)
  const [aba, setAba] = useState<Aba>('confirmar')
  const [ocupado, setOcupado] = useState(true)
  const [erro, setErro] = useState('')
  const [janela, setJanela] = useState<'importar' | 'definicoes' | null>(null)
  const worker = useRef<Worker | null>(null)
  const definicoesPedidas = useRef<Definicoes>(DEFINICOES)

  const pedir = useCallback((p: Pedido) => {
    worker.current?.terminate()
    const w = (worker.current = new Worker(new URL('./conciliacao.worker.ts', import.meta.url), { type: 'module' }))
    setOcupado(true); setErro('')
    w.onmessage = ({ data: r }: MessageEvent<Resposta>) => {
      setOcupado(false)
      w.terminate()
      if (r.tipo === 'erro') { setErro(r.mensagem); return }
      if (r.tipo === 'recalculado') { agir({ tipo: 'sugestoes', ...r.saida, definicoes: definicoesPedidas.current }); setAba('confirmar'); return }
      agir({ tipo: 'abrir', trabalho: { ...r.dados, confirmadas: [], recusadas: [], definicoes: DEFINICOES, historico: [], mensagem: `${r.dados.extrato.movimentos.length} movimentos lidos` } })
      setAba('confirmar'); setJanela(null)
    }
    w.onerror = () => { setOcupado(false); setErro('O cálculo parou de forma inesperada. Tente de novo.'); w.terminate() }
    w.postMessage(p)
  }, [])
  useEffect(() => { pedir({ tipo: 'exemplo' }); return () => worker.current?.terminate() }, [pedir])

  const recalcular = (definicoes: Definicoes) => {
    if (!t) return
    definicoesPedidas.current = definicoes
    pedir({ tipo: 'recalcular', entrada: { movimentos: t.extrato.movimentos, faturas: t.faturas, definicoes, fixas: t.confirmadas, recusadas: t.recusadas } })
  }
  const saldos = useMemo(() => t && calcularSaldos(t.extrato, t.partida, t.transito, t.confirmadas, t.sugestoes), [t])
  const movimentos = useMemo(() => new Map(t?.extrato.movimentos.map((m) => [m.id, m])), [t?.extrato])
  const faturas = useMemo(() => new Map(t?.faturas.map((f) => [f.id, f])), [t?.faturas])
  const porResolver = useMemo(() => { if (!t) return []; const u = new Set([...t.sugestoes, ...t.confirmadas].flatMap((c) => c.movimentos)); return t.extrato.movimentos.filter((m) => !u.has(m.id)) }, [t])

  const conciliados = t ? t.confirmadas.reduce((s, c) => s + c.movimentos.length, 0) : 0
  return (
    <div className="app conc">
      <div className="app-barra">
        <div className="conc-conta">
          <h2>{t ? t.extrato.banco || 'Extrato importado' : 'A preparar o exemplo'}{t?.extrato.conta && `, conta ${t.extrato.conta.slice(-4).padStart(8, '*')}`}</h2>
          <p>{t ? `De ${dataPt(t.extrato.inicio)} a ${dataPt(t.extrato.fim)}. ${numero(t.extrato.movimentos.length)} movimentos, ${numero(t.faturas.length)} documentos em aberto.` : 'A ler o extrato e as faturas'}</p>
          {t && t.avisosLeitura.length > 0 && <p>{t.avisosLeitura[0]}{t.avisosLeitura.length > 1 && ` Há mais ${numero(t.avisosLeitura.length - 1)} avisos de leitura em Saldos.`}</p>}
        </div>
        <div className="conc-acoes fim">
          <button type="button" className="bt" onClick={() => { setErro(''); setJanela('importar') }}>Importar ficheiros</button>
          <button type="button" className="bt" disabled={!t} onClick={() => setJanela('definicoes')}>Definições</button>
          <button type="button" className="bt" disabled={!t?.historico.length || ocupado} onClick={() => agir({ tipo: 'desfazer' })}>Desfazer</button>
          <button type="button" className="bt" disabled={!t} onClick={() => t && saldos && descarregar('mapa-de-conciliacao.csv', mapaCsv(t.extrato, t.faturas, saldos, t.transito, t.confirmadas, t.sugestoes, t.avisos), 'text/csv;charset=utf-8')}>Exportar mapa</button>
        </div>
      </div>
      <p className="so-leitor" role="status">{ocupado ? 'A calcular' : t?.mensagem}</p>
      <div className="app-corpo conc-corpo">
        {erro && !janela && <p className="nota mau" role="alert">{erro}</p>}
        {!t && !erro && <p className="vazio">A procurar correspondências.</p>}
        {t && saldos && (
          <>
            <dl className="indicadores">
              <div><dt>Saldo do extrato</dt><dd>{euros(saldos.extrato)}</dd></div>
              <div><dt>Saldo contabilístico</dt><dd>{euros(saldos.contabilistico)}</dd></div>
              <div><dt>Diferença</dt><dd>{euros(saldos.diferenca)}</dd></div>
              <div><dt>Diferença sem explicação</dt><dd className={saldos.inexplicada ? 'conc-mau' : 'conc-bom'}>{euros(saldos.inexplicada)}</dd></div>
              <div><dt>Movimentos conciliados</dt><dd>{numero(conciliados)} <small>de {numero(t.extrato.movimentos.length)}</small></dd></div>
            </dl>
            <Separadores<Aba> rotulo="Filas de trabalho" atual={aba} mudar={setAba} itens={[
              { id: 'confirmar', nome: `A confirmar (${numero(t.sugestoes.length)})` }, { id: 'resolver', nome: `Por resolver (${numero(porResolver.length)})` },
              { id: 'conciliados', nome: `Conciliados (${numero(t.confirmadas.length)})` }, { id: 'saldos', nome: 'Saldos' },
            ]}>
              <div className="conc-painel" aria-busy={ocupado}>
                {aba === 'confirmar' && <Lista key="c" lista={t.sugestoes} movimentos={movimentos} faturas={faturas} agir={agir} modo="confirmar" vazio={porResolver.length ? 'Não há sugestões por confirmar. Os movimentos que faltam estão em Por resolver.' : 'Está tudo conciliado. Veja o resultado em Saldos e exporte o mapa.'} />}
                {aba === 'conciliados' && <Lista key="f" lista={t.confirmadas} movimentos={movimentos} faturas={faturas} agir={agir} modo="reabrir" vazio="Ainda não confirmou nenhuma correspondência." />}
                {aba === 'resolver' && <Resolver t={t} movimentos={porResolver} agir={agir} recalcular={() => recalcular(t.definicoes)} ocupado={ocupado} />}
                {aba === 'saldos' && <MapaSaldos t={t} s={saldos} porResolver={porResolver.length} agir={agir} />}
              </div>
            </Separadores>
          </>
        )}
      </div>
      <p className="conc-rodape">Os ficheiros são lidos neste navegador e não são enviados para lado nenhum. Ao fechar a página, o trabalho perde-se: exporte o mapa antes de sair.</p>
      <Janela titulo="Importar extrato e faturas" aberta={janela === 'importar'} fechar={() => setJanela(null)}><Importar pedir={pedir} erro={erro} ocupado={ocupado} /></Janela>
      <Janela titulo="Definições da correspondência" aberta={janela === 'definicoes'} fechar={() => setJanela(null)}>{t && <Ajustes d={t.definicoes} aplicar={(d) => { setJanela(null); recalcular(d) }} />}</Janela>
    </div>
  )
}

function Lista({ lista, movimentos, faturas, agir, modo, vazio }: { lista: Correspondencia[]; movimentos: Map<string, Movimento>; faturas: Map<string, Fatura>; agir: (a: Acao) => void; modo: 'confirmar' | 'reabrir'; vazio: string }) {
  const [filtro, setFiltro] = useState<Nivel | ''>('')
  const [procura, setProcura] = useState('')
  const [ordem, setOrdem] = useState<'data' | 'certeza' | 'valor'>('data')
  const [mostrar, setMostrar] = useState(PASSO)
  const altas = lista.filter((c) => nivel(c.confianca) === 'alta')
  const visiveis = useMemo(() => {
    const p = minusculas(procura.trim())
    const valor = (c: Correspondencia) => Math.max(...c.movimentos.map((m) => Math.abs(movimentos.get(m)!.valor)))
    // A ordem do extrato já é cronológica e desempata as outras.
    const lugar = new Map([...movimentos.keys()].map((id, i) => [id, i]))
    const cronologica = (a: Correspondencia, b: Correspondencia) => lugar.get(a.movimentos[0]!)! - lugar.get(b.movimentos[0]!)!
    return lista.filter((c) => (!filtro || nivel(c.confianca) === filtro) && (!p || minusculas([...c.movimentos.map((m) => { const x = movimentos.get(m)!; return `${x.descricao} ${euros(x.valor)}` }), ...c.faturas.map((f) => `${f.fatura} ${faturas.get(f.fatura)?.entidade}`), c.categoria ?? ''].join(' ')).replaceAll('\u00a0', ' ').includes(p)))
      .sort((a, b) => (ordem === 'certeza' ? a.confianca - b.confianca : ordem === 'valor' ? valor(b) - valor(a) : 0) || cronologica(a, b))
  }, [lista, filtro, procura, ordem, movimentos, faturas])
  if (!lista.length) return <p className="vazio">{vazio}</p>
  return (
    <>
      <div className="conc-filtros">
        <div className="conc-campo"><select className="entrada" aria-label="Confiança" value={filtro} onChange={(e) => { setFiltro(e.target.value as Nivel | ''); setMostrar(PASSO) }}><option value="">Qualquer confiança</option><option value="alta">Confiança alta</option><option value="media">Confiança média</option><option value="baixa">Confiança baixa</option></select></div>
        <div className="conc-campo"><select className="entrada" aria-label="Ordenar" value={ordem} onChange={(e) => setOrdem(e.target.value as 'data')}><option value="data">Por data</option><option value="certeza">Menos certas primeiro</option><option value="valor">Maior valor primeiro</option></select></div>
        <div className="conc-campo conc-largo"><input className="entrada" type="search" aria-label="Procurar" placeholder="Procurar descrição, documento ou valor" value={procura} onChange={(e) => { setProcura(e.target.value); setMostrar(PASSO) }} /></div>
        {modo === 'confirmar' && <button type="button" className="bt principal" disabled={!altas.length} onClick={() => agir({ tipo: 'confirmar', ids: altas.map((c) => c.id) })}>Confirmar {numero(altas.length)} de confiança alta</button>}
      </div>
      <div className="conc-lista">
        <div className="conc-cab" aria-hidden="true"><span>Extrato do banco</span><span>Documentos em aberto</span><span>Porquê</span><span /></div>
        <ul>
          {visiveis.slice(0, mostrar).map((c) => <Par key={c.id} c={c} movimentos={movimentos} faturas={faturas} agir={agir} modo={modo} />)}
        </ul>
        {!visiveis.length && <p className="vazio">Nada corresponde a estes filtros.</p>}
      </div>
      {visiveis.length > mostrar && <p className="conc-mais"><button type="button" className="bt" onClick={() => setMostrar(mostrar + PASSO)}>Mostrar mais {numero(Math.min(PASSO, visiveis.length - mostrar))} de {numero(visiveis.length - mostrar)}</button></p>}
    </>
  )
}

function Par({ c, movimentos, faturas, agir, modo }: { c: Correspondencia; movimentos: Map<string, Movimento>; faturas: Map<string, Fatura>; agir: (a: Acao) => void; modo: 'confirmar' | 'reabrir' }) {
  const n = NIVEIS[nivel(c.confianca)]
  const alvo = movimentos.get(c.movimentos[0]!)!.descricao
  // Num pagamento de várias faturas o nome é sempre o mesmo: escreve-se só na última.
  const nome = (i: number) => { const e = faturas.get(c.faturas[i]!.fatura)?.entidade; return i + 1 < c.faturas.length && faturas.get(c.faturas[i + 1]!.fatura)?.entidade === e ? null : <small>{e}</small> }
  return (
    <li className="conc-par">
      <div className="conc-lado">
        {c.movimentos.map((id) => { const m = movimentos.get(id)!; return <p key={id} className="conc-item"><span>{m.descricao || 'Sem descrição'}<small>{dataPt(m.data)}</small></span><b>{euros(m.valor)}</b></p> })}
      </div>
      <div className="conc-lado">
        {c.faturas.map((f, i) => <p key={f.fatura} className="conc-item"><span>{f.fatura}{nome(i)}</span><b>{euros(f.valor)}</b></p>)}
        {c.etapa === 'estorno' && <p className="conc-item"><span>Anulam-se<small>Sem efeito nas faturas</small></span><b>{euros(0)}</b></p>}
        {c.diferenca !== 0 && <p className={`conc-item ${c.faturas.length ? 'conc-dif' : ''}`}><span>{c.categoria ?? DESTINOS[c.destino]}<small>{c.faturas.length ? 'Diferença' : 'Lançamento sem fatura'}</small></span><b>{euros(c.diferenca)}</b></p>}
      </div>
      <div className="conc-porque">
        <p>{c.etapa !== 'manual' && <span className={`etiqueta ${n.classe}`}>{n.nome}, {c.confianca}%</span>} <strong>{ETAPAS[c.etapa]}</strong></p>
        <p>{c.motivos.join(' ')}</p>
        {c.avisos.map((a) => <p key={a} className="conc-aviso">{a}</p>)}
      </div>
      <div className="conc-botoes">
        {modo === 'confirmar' ? (
          <>
            <button type="button" className="bt" aria-label={`Confirmar: ${alvo}`} onClick={() => agir({ tipo: 'confirmar', ids: [c.id] })}>Confirmar</button>
            <button type="button" className="bt simples" aria-label={`Recusar: ${alvo}`} onClick={() => agir({ tipo: 'recusar', id: c.id })}>Recusar</button>
          </>
        ) : <button type="button" className="bt" aria-label={`Reabrir: ${alvo}`} onClick={() => agir({ tipo: 'reabrir', id: c.id })}>Reabrir</button>}
      </div>
    </li>
  )
}

function Resolver({ t, movimentos, agir, recalcular, ocupado }: { t: Trabalho; movimentos: Movimento[]; agir: (a: Acao) => void; recalcular: () => void; ocupado: boolean }) {
  const [ms, setMs] = useState<ReadonlySet<string>>(new Set())
  const [fs, setFs] = useState<ReadonlySet<string>>(new Set())
  const [procura, setProcura] = useState('')
  const [tratamento, setTratamento] = useState<Tratamento | ''>('')
  const [categoria, setCategoria] = useState('')
  const [mostrar, setMostrar] = useState(PASSO)
  // As faturas presas a sugestões por confirmar não aparecem: evita pagar a mesma duas vezes.
  const resto = useMemo(() => restos(t.faturas, [...t.confirmadas, ...t.sugestoes]), [t.faturas, t.confirmadas, t.sugestoes])
  const escolhidos = movimentos.filter((m) => ms.has(m.id))
  const valor = escolhidos.reduce((s, m) => s + m.valor, 0)
  const abertas = useMemo(() => {
    const p = minusculas(procura.trim())
    return t.faturas.filter((f) => resto.get(f.id) !== 0 && (!p || minusculas(`${f.id} ${f.entidade} ${f.nif} ${euros(resto.get(f.id)!)}`).replaceAll('\u00a0', ' ').includes(p)))
      // Com um movimento escolhido, as faturas de valor mais próximo vêm primeiro.
      .sort((a, b) => (valor ? Math.abs(resto.get(a.id)! - valor) - Math.abs(resto.get(b.id)! - valor) : 0) || a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id))
  }, [t.faturas, resto, procura, valor])
  const documentos = t.faturas.filter((f) => fs.has(f.id) && resto.get(f.id) !== 0)
  const soma = documentos.reduce((s, f) => s + resto.get(f.id)!, 0)
  const diferenca = valor - soma
  const opcoes = escolhidos.length && documentos.length ? tratamentos(valor, documentos.map((f) => resto.get(f.id)!)) : []
  const pode = escolhidos.length > 0 && documentos.length > 0 && (diferenca === 0 || (tratamento !== '' && opcoes.includes(tratamento)))
  const alternar = (s: ReadonlySet<string>, id: string) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n }
  const limpar = () => { setMs(new Set()); setFs(new Set()); setTratamento(''); setCategoria('') }
  if (!movimentos.length) return <p className="vazio">Não há movimentos por resolver.</p>
  return (
    <>
      <div className="conc-dois">
        <section>
          <div className="conc-titulo"><h3>Movimentos do extrato</h3><button type="button" className="bt simples" disabled={ocupado} onClick={recalcular}>Procurar novas sugestões</button></div>
          <div className="tabela-caixa conc-alta" tabIndex={0} role="region" aria-label="Movimentos do extrato">
            <table className="tabela">
              <thead><tr><th><span className="so-leitor">Escolher</span></th><th>Movimento</th><th className="num">Valor</th></tr></thead>
              <tbody>{movimentos.slice(0, 300).map((m) => (
                <tr key={m.id} aria-selected={ms.has(m.id)}>
                  <td className="conc-caixa"><label><input type="checkbox" checked={ms.has(m.id)} onChange={() => { setMs(alternar(ms, m.id)); setTratamento('') }} /><span className="so-leitor">{m.descricao}, {euros(m.valor)}</span></label></td>
                  <td>{m.descricao || 'Sem descrição'}<small>{dataPt(m.data)}</small>{t.avisos[m.id] && <small className="conc-aviso">{t.avisos[m.id]}</small>}</td>
                  <td className="num">{euros(m.valor)}</td>
                </tr>
              ))}</tbody>
            </table>
            {movimentos.length > 300 && <p className="vazio">Mostram-se os primeiros 300.</p>}
          </div>
        </section>
        <section>
          <div className="conc-titulo"><h3>Documentos em aberto ({numero(abertas.length)})</h3><input className="entrada" type="search" aria-label="Procurar documentos" placeholder="Documento, nome, NIF ou valor" value={procura} onChange={(e) => { setProcura(e.target.value); setMostrar(PASSO) }} /></div>
          <div className="tabela-caixa conc-alta" tabIndex={0} role="region" aria-label="Documentos em aberto">
            <table className="tabela">
              <thead><tr><th><span className="so-leitor">Escolher</span></th><th>Documento</th><th className="num">Em aberto</th></tr></thead>
              <tbody>{abertas.slice(0, mostrar).map((f) => (
                <tr key={f.id} aria-selected={fs.has(f.id)}>
                  <td className="conc-caixa"><label><input type="checkbox" checked={fs.has(f.id)} onChange={() => { setFs(alternar(fs, f.id)); setTratamento('') }} /><span className="so-leitor">{f.id}, {f.entidade}</span></label></td>
                  <td>{f.id}<small>{f.entidade}{f.lado === 'fornecedor' ? ', fornecedor' : ''}. Vence a {dataPt(f.vencimento)}</small></td><td className="num">{euros(resto.get(f.id)!)}</td>
                </tr>
              ))}</tbody>
            </table>
            {!abertas.length && <p className="vazio">Nenhum documento com esta procura.</p>}
            {abertas.length > mostrar && <p className="conc-mais"><button type="button" className="bt" onClick={() => setMostrar(mostrar + PASSO)}>Mostrar mais</button></p>}
          </div>
        </section>
      </div>
      <div className="conc-rodape-acao">
        <dl><div><dt>Movimentos ({escolhidos.length})</dt><dd>{euros(valor)}</dd></div><div><dt>Documentos ({documentos.length})</dt><dd>{euros(soma)}</dd></div><div><dt>Diferença</dt><dd>{euros(diferenca)}</dd></div></dl>
        {opcoes.length > 0 && <label className="campo"><span>O que fazer à diferença</span><select value={tratamento} onChange={(e) => setTratamento(e.target.value as Tratamento | '')}><option value="">Escolher</option>{opcoes.map((o) => <option key={o} value={o}>{TRATAMENTOS[o]}</option>)}</select></label>}
        {escolhidos.length > 0 && documentos.length > 0 && diferenca !== 0 && !opcoes.length && <p className="conc-aviso">Um lado entra na conta e o outro sai. Não se podem corresponder.</p>}
        {escolhidos.length > 0 && !documentos.length && <label className="campo"><span>Lançar sem fatura como</span><select value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Escolher</option>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></label>}
        {escolhidos.length > 0 && !documentos.length
          ? <button type="button" className="bt principal" disabled={!categoria} onClick={() => { agir({ tipo: 'manual', correspondencia: semFatura(escolhidos, categoria) }); limpar() }}>Lançar</button>
          : <button type="button" className="bt principal" disabled={!pode} onClick={() => { agir({ tipo: 'manual', correspondencia: corresponder(escolhidos, documentos, resto, tratamento || undefined) }); limpar() }}>Corresponder</button>}
      </div>
    </>
  )
}

function MapaSaldos({ t, s, porResolver, agir }: { t: Trabalho; s: Saldos; porResolver: number; agir: (a: Acao) => void }) {
  const [erro, setErro] = useState('')
  const juntar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget), v = centimos(String(f.get('valor'))), descricao = String(f.get('descricao')).trim()
    if (!v || !descricao) { setErro('Indique a descrição e um valor, por exemplo -480,00.'); return }
    setErro('')
    agir({ tipo: 'transito', itens: [...t.transito, { id: crypto.randomUUID(), descricao, valor: v }] })
    e.currentTarget.reset()
  }
  const linha = (nome: string, valor: number, nota?: string, forte = false) => <tr className={forte ? 'conc-forte' : ''}><th scope="row">{nome}{nota && <small>{nota}</small>}</th><td className="num">{euros(valor)}</td></tr>
  return (
    <div className="conc-dois">
      <section>
        {t.avisosLeitura.length > 1 && <ul className="conc-avisos">{t.avisosLeitura.slice(0, 20).map((a) => <li key={a}>{a}</li>)}</ul>}
        <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Do saldo contabilístico ao saldo do extrato">
          <table className="tabela">
            <tbody>
              {linha('Saldo contabilístico de partida', t.partida, 'Antes de lançar este extrato')}
              {linha('Movimentos já conciliados', s.contabilistico - t.partida, `${numero(t.confirmadas.length)} correspondências confirmadas`)}
              {linha('Saldo contabilístico atual', s.contabilistico, undefined, true)}
              {linha('Movimentos por confirmar', s.aConfirmar, `${numero(t.sugestoes.length)} sugestões`)}
              {linha('Movimentos por resolver', s.porResolver, `${numero(porResolver)} movimentos`)}
              {t.transito.map((x: EmTransito) => (
                <tr key={x.id}><th scope="row">{x.descricao}<small>Já lançado, ainda não passou no banco</small><button type="button" className="bt simples" aria-label={`Retirar: ${x.descricao}`} onClick={() => agir({ tipo: 'transito', itens: t.transito.filter((y) => y !== x) })}>Retirar</button></th><td className="num">{euros(-x.valor)}</td></tr>
              ))}
              {linha('Diferença sem explicação', s.inexplicada, s.inexplicada ? 'Falta um movimento ou o saldo de partida não está certo' : 'As contas fecham')}
              {linha('Saldo do extrato', s.extrato, undefined, true)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="conc-ajustes" aria-label="Ajustar os saldos">
        <form onSubmit={(e) => { e.preventDefault(); const v = centimos(String(new FormData(e.currentTarget).get('partida'))); if (v === null) setErro('O saldo de partida não é um valor.'); else { setErro(''); agir({ tipo: 'partida', valor: v }) } }}>
          <label className="campo"><span>Saldo contabilístico de partida</span><input name="partida" key={t.partida} defaultValue={(t.partida / 100).toFixed(2).replace('.', ',')} inputMode="decimal" /></label>
          <button className="bt">Atualizar</button>
        </form>
        <form onSubmit={juntar}>
          <h3>Registos ainda não passados no banco</h3>
          <p>Cheques entregues que ninguém depositou, ou depósitos por creditar. Use um valor negativo para o que vai sair da conta.</p>
          <label className="campo"><span>Descrição</span><input name="descricao" maxLength={80} /></label>
          <label className="campo"><span>Valor</span><input name="valor" inputMode="text" placeholder="-480,00" /></label>
          <button className="bt">Acrescentar</button>
        </form>
        {erro && <p className="nota mau" role="alert">{erro}</p>}
      </section>
    </div>
  )
}

function Importar({ pedir, erro, ocupado }: { pedir: (p: Pedido) => void; erro: string; ocupado: boolean }) {
  const [falta, setFalta] = useState('')
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget), extrato = f.get('extrato') as File, faturas = f.get('faturas') as File, texto = String(f.get('partida')).trim()
    const partida = texto ? centimos(texto) : null
    if (!extrato.size || !faturas.size) { setFalta('Escolha o extrato e o ficheiro das faturas.'); return }
    if (texto && partida === null) { setFalta('O saldo contabilístico não é um valor.'); return }
    setFalta('')
    pedir({ tipo: 'importar', extrato, faturas, partida })
  }
  const latin1 = (t: string) => Uint8Array.from(t, (c) => c.charCodeAt(0))
  return (
    <form className="conc-form" onSubmit={enviar}>
      <label className="campo"><span>Extrato do banco</span><input type="file" name="extrato" accept=".ofx,.qfx,.csv,.txt" /><small>OFX de qualquer versão, ou CSV com Data, Descrição e Valor (ou Débito e Crédito).</small></label>
      <label className="campo"><span>Faturas em aberto</span><input type="file" name="faturas" accept=".csv,.txt" /><small>CSV com Documento, Entidade, Data e Em aberto. Tipo, NIF, Vencimento e Total são opcionais.</small></label>
      <label className="campo"><span>Saldo contabilístico, se for diferente do saldo inicial do extrato</span><input name="partida" inputMode="decimal" /></label>
      {(falta || erro) && <p className="nota mau" role="alert">{falta || erro}</p>}
      <div className="conc-acoes"><button className="bt principal" disabled={ocupado}>{ocupado ? 'A ler' : 'Importar e conciliar'}</button><button type="button" className="bt" disabled={ocupado} onClick={() => pedir({ tipo: 'exemplo' })}>Repor o exemplo</button></div>
      <p>Para ver o formato, descarregue os ficheiros do exemplo:</p>
      <div className="conc-acoes"><button type="button" className="bt" onClick={() => descarregar('extrato-exemplo.ofx', latin1(gerarExemplo().ofx), 'application/x-ofx')}>Extrato OFX</button><button type="button" className="bt" onClick={() => descarregar('faturas-exemplo.csv', '\ufeff' + gerarExemplo().faturasCsv, 'text/csv;charset=utf-8')}>Faturas CSV</button></div>
    </form>
  )
}

function Ajustes({ d, aplicar }: { d: Definicoes; aplicar: (d: Definicoes) => void }) {
  const [erro, setErro] = useState('')
  const pt = (c: number) => (c / 100).toFixed(2).replace('.', ',')
  return (
    <form className="conc-form" onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget), tolerancia = centimos(String(f.get('tolerancia'))), comissaoMaxima = centimos(String(f.get('comissao')))
      if (tolerancia === null || comissaoMaxima === null || tolerancia < 0 || comissaoMaxima < 0 || tolerancia > 500 || comissaoMaxima > 10_000) { setErro('Use valores entre 0,00 e 5,00 para o arredondamento, e entre 0,00 e 100,00 para a comissão.'); return }
      aplicar({ tolerancia, comissaoMaxima })
    }}>
      <label className="campo"><span>Diferença aceite como arredondamento, em euros</span><input name="tolerancia" inputMode="decimal" defaultValue={pt(d.tolerancia)} /></label>
      <label className="campo"><span>Comissão máxima descontada num recebimento, em euros</span><input name="comissao" inputMode="decimal" defaultValue={pt(d.comissaoMaxima)} /><small>Quanto maior o valor, mais coincidências falsas podem aparecer.</small></label>
      {erro && <p className="nota mau" role="alert">{erro}</p>}
      <div><button className="bt principal">Aplicar e procurar de novo</button></div>
      <p>O que já confirmou não muda. Só se refazem as sugestões.</p>
    </form>
  )
}
