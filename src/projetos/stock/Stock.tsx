import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { descarregar, euros, Janela, numero, Separadores } from '../../comum/ui'
import { exportarVendas, importar, MAX_BYTES } from './csv'
import { Detalhe } from './Detalhe'
import { Proposta } from './Proposta'
import { criarExemplo } from './exemplo'
import { nomeSituacao, tomSituacao } from './explicar'
import { classificar, planear, type Simulacao, type Situacao } from './politica'
import type { Pedido, Resposta } from './trabalhador'
import { hojeLocal, type Dados, type Evento } from './tipos'
import type { Analise } from './validacao'

const ORDEM: Record<Situacao, number> = { encomendar: 0, breve: 1, ok: 2, excesso: 3 }
const semAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Stock() {
  const [hoje] = useState(hojeLocal)
  const [exemplo] = useState(() => criarExemplo(hoje))
  const [dados, setDados] = useState<Dados>(exemplo.dados)
  const [eventos, setEventos] = useState<Evento[]>(exemplo.eventos)
  const [proprio, setProprio] = useState(false)
  const [analises, setAnalises] = useState<Map<string, Analise>>(new Map())
  const [progresso, setProgresso] = useState(0)
  const [pronto, setPronto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [vista, setVista] = useState<'artigos' | 'proposta' | 'classes'>('artigos')
  const [nivel, setNivel] = useState(0.95)
  const [prazos, setPrazos] = useState<Record<string, number>>({})
  const [ajustes, setAjustes] = useState<Record<string, number>>({})
  const [f, setF] = useState({ texto: '', situacao: '' as Situacao | '', fornecedor: '', classe: '' })
  const [sel, setSel] = useState<string | null>(null)
  const [noDetalhe, setNoDetalhe] = useState(false)
  const [simulacao, setSimulacao] = useState<Simulacao | null>(null)
  const [janela, setJanela] = useState(false)
  const [importacao, setImportacao] = useState<{ erro?: string; avisos: string[]; ok?: string }>({ avisos: [] })
  const trabalhador = useRef<Worker | null>(null), ronda = useRef(0), rondaSim = useRef(0), recebidas = useRef(new Map<string, Analise>())
  const eventosRef = useRef(eventos), detalhe = useRef<HTMLDivElement>(null)
  eventosRef.current = eventos

  const enviar = (p: Pedido) => trabalhador.current?.postMessage(p)
  useEffect(() => {
    const w = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' })
    trabalhador.current = w
    w.onerror = () => setErro('O cálculo parou. Recarregue a página para tentar de novo.')
    w.onmessage = ({ data: r }: MessageEvent<Resposta>) => {
      if (r.tipo === 'simulacao') { if (r.ronda === rondaSim.current) setSimulacao(r.resultado); return }
      if (r.ronda !== ronda.current) return
      if (r.tipo === 'erro') { setErro(`Não foi possível calcular: ${r.texto}`); setOcupado(false) }
      if (r.tipo === 'analise') { recebidas.current.set(r.analise.id, r.analise); setProgresso(recebidas.current.size) }
      if (r.tipo === 'fim') { setAnalises(new Map(recebidas.current)); setPronto(true); setOcupado(false) }
    }
    return () => { w.terminate(); trabalhador.current = null }
  }, [])
  useEffect(() => {
    recebidas.current = new Map(); setPronto(false); setProgresso(0); setErro('')
    enviar({ tipo: 'analisar', ronda: ++ronda.current, inicio: dados.inicio, artigos: dados.artigos, eventos: eventosRef.current })
  }, [dados])

  const planos = useMemo(() => new Map(dados.artigos.filter((a) => analises.has(a.id)).map((a) => [a.id, planear(a, analises.get(a.id)!, nivel, prazos[a.id])])), [dados, analises, nivel, prazos])
  const classes = useMemo(() => classificar(dados.artigos, analises), [dados, analises])
  const lista = useMemo(() => dados.artigos.filter((a) => {
    const p = planos.get(a.id), c = classes.get(a.id)
    return p && c && (!f.situacao || p.situacao === f.situacao) && (!f.fornecedor || a.fornecedor === f.fornecedor) && (!f.classe || c.abc + c.xyz === f.classe) && semAcentos(`${a.id} ${a.nome}`).includes(semAcentos(f.texto.trim()))
  }).toSorted((a, b) => { const x = planos.get(a.id)!, y = planos.get(b.id)!; return ORDEM[x.situacao] - ORDEM[y.situacao] || (x.situacao === 'encomendar' ? y.encomendar * b.custo - x.encomendar * a.custo : x.situacao === 'excesso' ? y.excesso * b.custo - x.excesso * a.custo : x.dias - y.dias) }), [dados, planos, classes, f])
  const atual = dados.artigos.find((a) => a.id === sel) ?? lista[0], plano = atual && planos.get(atual.id), analise = atual && analises.get(atual.id)

  useEffect(() => {
    if (!atual || !plano || !analise) return
    const id = ++rondaSim.current
    const t = setTimeout(() => enviar({ tipo: 'simular', ronda: id, artigo: atual, analise, plano }), 60)
    return () => clearTimeout(t)
  }, [atual, plano, analise])

  const mudarEventos = useCallback((novos: Evento[]) => {
    if (!atual) return
    setEventos(novos); setOcupado(true)
    enviar({ tipo: 'analisar', ronda: ronda.current, inicio: dados.inicio, artigos: [atual], eventos: novos })
  }, [atual, dados])
  const abrir = (id: string) => {
    setVista('artigos'); setSel(id); setNoDetalhe(true)
    if (matchMedia('(max-width: 62rem)').matches) requestAnimationFrame(() => { detalhe.current?.focus(); detalhe.current?.scrollIntoView({ block: 'start' }) })
  }
  const trocar = (d: Dados, e: Evento[], meu: boolean) => { eventosRef.current = e; setEventos(e); setDados(d); setProprio(meu); setPrazos({}); setAjustes({}); setSel(null); setNoDetalhe(false); setF({ texto: '', situacao: '', fornecedor: '', classe: '' }); setVista('artigos') }
  const ler = async (ficheiro: File | undefined) => {
    if (!ficheiro) return
    if (ficheiro.size > MAX_BYTES) return setImportacao({ avisos: [], erro: 'O ficheiro tem mais de 8 MB.' })
    const r = importar(await ficheiro.text())
    if (!r.dados) return setImportacao({ avisos: r.avisos, erro: r.erro ?? 'Não foi possível ler o ficheiro.' })
    trocar(r.dados, [], true)
    setImportacao({ avisos: r.avisos, ok: `${r.dados.artigos.length} artigos e ${r.dados.artigos[0]!.vendas.length} semanas carregados.` })
  }

  const soma = (s: Situacao, v: (id: string, custo: number) => number) => dados.artigos.reduce((t, a) => t + (planos.get(a.id)?.situacao === s ? v(a.id, a.custo) : 0), 0)
  const conta = (s: Situacao) => soma(s, () => 1)
  const ganham = [...analises.values()].filter((a) => a.ganhou).length
  const mudaFiltro = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setSel(null); setNoDetalhe(false) }

  return (
    <div className="app">
      <div className="app-barra">
        <h2>Encomendas de stock</h2>
        <label className="stk-deslize stk-nivel">Nível de serviço <b>{numero(nivel * 100)}%</b><input type="range" min={80} max={99} value={Math.round(nivel * 100)} aria-describedby="stk-nivel" onChange={(e) => setNivel(Number(e.target.value) / 100)} /></label>
        <span id="stk-nivel" className="so-leitor">Percentagem de reposições que devem chegar sem faltar stock.</span>
        <div className="fim stk-acoes">{proprio && <button type="button" className="bt simples" onClick={() => trocar(exemplo.dados, exemplo.eventos, false)}>Voltar ao exemplo</button>}<button type="button" className="bt" onClick={() => { setImportacao({ avisos: [] }); setJanela(true) }}>Usar as minhas vendas</button></div>
      </div>
      <div className="app-corpo stk-corpo">
        {erro && <p className="nota mau" role="alert">{erro}</p>}
        {!pronto ? !erro && <div className="stk-espera" role="status"><p>A testar os modelos em cada artigo: {progresso} de {dados.artigos.length}</p><div className="progresso"><i style={{ width: `${(100 * progresso) / dados.artigos.length}%` }} /></div></div> : (
          <Separadores rotulo="Vistas" atual={vista} mudar={setVista} itens={[{ id: 'artigos', nome: 'Artigos' }, { id: 'proposta', nome: 'Proposta de encomenda' }, { id: 'classes', nome: 'Classes ABC e XYZ' }]}>
            <div className="stk-vista">
              {vista === 'artigos' && <>
                <dl className="indicadores">
                  <div><dt>Encomendar hoje</dt><dd>{conta('encomendar')} <small>{euros(soma('encomendar', (id, c) => planos.get(id)!.encomendar * c), 0)}</small></dd></div>
                  <div><dt>Nos próximos 14 dias</dt><dd>{conta('breve')} <small>artigos</small></dd></div>
                  <div><dt>Em excesso</dt><dd>{conta('excesso')} <small>{euros(soma('excesso', (id, c) => planos.get(id)!.excesso * c), 0)} parados</small></dd></div>
                  <div><dt>Valor em stock</dt><dd>{euros(dados.artigos.reduce((s, a) => s + a.stock * a.custo, 0), 0)}</dd></div>
                  <div><dt>Melhor que o método simples</dt><dd>{ganham} <small>de {dados.artigos.length} artigos</small></dd></div>
                </dl>
                <div className="stk-dividido" data-detalhe={noDetalhe}>
                  <div className="stk-lista">
                    <div className="stk-filtros" role="search" aria-label="Filtrar artigos">
                      <input className="entrada" type="search" aria-label="Pesquisar artigo" placeholder="Pesquisar artigo" value={f.texto} onChange={(e) => mudaFiltro({ texto: e.target.value })} />
                      <select className="entrada" aria-label="Situação" value={f.situacao} onChange={(e) => mudaFiltro({ situacao: e.target.value as Situacao | '' })}><option value="">Situação</option><option value="encomendar">Encomendar hoje</option><option value="breve">Próximos 14 dias</option><option value="ok">Mais tarde</option><option value="excesso">Excesso</option></select>
                      <select className="entrada" aria-label="Fornecedor" value={f.fornecedor} onChange={(e) => mudaFiltro({ fornecedor: e.target.value })}><option value="">Fornecedor</option>{dados.fornecedores.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>
                    </div>
                    {f.classe && <p>Só a classe {f.classe}. <button type="button" className="bt simples" onClick={() => mudaFiltro({ classe: '' })}>Ver todas</button></p>}
                    <div className="tabela-caixa stk-tabela" tabIndex={0} role="region" aria-label="Lista de artigos">
                      <table className="tabela"><caption className="so-leitor">Artigos por urgência</caption><thead><tr><th scope="col">Artigo</th><th scope="col">Situação</th><th scope="col" className="num">Stock</th><th scope="col" className="num">Encomendar</th></tr></thead>
                        <tbody>{lista.map((a) => { const p = planos.get(a.id)!, c = classes.get(a.id)!; return (
                          <tr key={a.id} aria-selected={a.id === atual?.id} onClick={() => abrir(a.id)}>
                            <th scope="row"><button type="button" className="stk-abrir" onClick={(e) => { e.stopPropagation(); abrir(a.id) }}>{a.nome}</button><small>{a.id}, {c.abc}{c.xyz}</small></th>
                            <td><span className={`etiqueta ${tomSituacao[p.situacao]}`}>{nomeSituacao(p)}</span></td>
                            <td className="num">{numero(a.stock)}<small>{p.coberturaSemanas >= 77 ? 'mais de 77 sem.' : `${numero(p.coberturaSemanas)} sem.`}</small></td>
                            <td className="num">{p.encomendar ? <>{numero(p.encomendar)}<small>{euros(p.encomendar * a.custo, 0)}</small></> : <span className="stk-suave">0</span>}</td>
                          </tr>) })}</tbody></table>
                      {!lista.length && <div className="vazio"><p>Nenhum artigo com estes filtros.</p><button type="button" className="bt" onClick={() => mudaFiltro({ texto: '', situacao: '', fornecedor: '', classe: '' })}>Limpar filtros</button></div>}
                    </div>
                    <p className="stk-suave" aria-live="polite">{lista.length} de {dados.artigos.length} artigos, por urgência e valor. As semanas contam o que está a caminho.</p>
                  </div>
                  <div className="stk-detalhe" ref={detalhe} tabIndex={-1}>
                    <button type="button" className="bt stk-voltar" onClick={() => setNoDetalhe(false)}>Voltar à lista</button>
                    {atual && plano && analise && lista.length ? <Detalhe key={atual.id} artigo={atual} analise={analise} plano={plano} classe={classes.get(atual.id)!} dados={dados} eventos={eventos} nivel={nivel} prazoDias={prazos[atual.id] ?? atual.prazoDias} mudarPrazo={(d) => setPrazos((x) => { const { [atual.id]: _, ...resto } = x; return d === null ? resto : { ...resto, [atual.id]: d } })} simulacao={simulacao} mudarEventos={mudarEventos} ocupado={ocupado} /> : <p className="vazio">Escolha um artigo.</p>}
                  </div>
                </div>
              </>}
              {vista === 'proposta' && <Proposta dados={dados} planos={planos} ajustes={ajustes} mudar={setAjustes} hoje={hoje} abrir={abrir} />}
              {vista === 'classes' && <div className="stk-classes">
                <p>As letras A, B e C ordenam os artigos pelo valor vendido num ano: A junta os primeiros 80%, B vai até 95%, C é o resto. X, Y e Z dizem se a previsão costuma acertar: X erra até 35% da venda média, Y até 80%, Z mais do que isso.</p>
                <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Artigos por classe"><table className="tabela"><thead><tr><th scope="col">Valor anual</th><th scope="col">X, fácil de prever</th><th scope="col">Y, intermédio</th><th scope="col">Z, difícil de prever</th></tr></thead>
                  <tbody>{(['A', 'B', 'C'] as const).map((abc) => <tr key={abc}><th scope="row">{abc}</th>{(['X', 'Y', 'Z'] as const).map((xyz) => { const l = [...classes.values()].filter((c) => c.abc === abc && c.xyz === xyz); return <td key={xyz}>{l.length ? <button type="button" className="stk-abrir" onClick={() => { setVista('artigos'); mudaFiltro({ texto: '', situacao: '', fornecedor: '', classe: abc + xyz }) }}>{l.length} {l.length === 1 ? 'artigo' : 'artigos'}</button> : 'Nenhum'}{l.length > 0 && <small>{euros(l.reduce((s, c) => s + c.valorAno, 0), 0)} por ano</small>}</td> })}</tr>)}</tbody></table></div>
                <p className="stk-suave">Os artigos AX justificam encomendas pequenas e frequentes. Nos CZ costuma compensar ter mais reserva, porque custa pouco, ou vender só por encomenda.</p>
              </div>}
            </div>
          </Separadores>)}
      </div>
      <Janela titulo="Usar as minhas vendas" aberta={janela} fechar={() => setJanela(false)}>
        <div className="stk-importar">
          <p>Um CSV com uma linha por artigo e por data. São obrigatórias as colunas <strong>artigo</strong>, <strong>semana</strong> (ou data) e <strong>quantidade</strong>. As colunas de custo, stock, prazo, mínimo, múltiplo e fornecedor são opcionais.</p>
          <p>O ficheiro é lido neste computador e não é enviado. São precisas pelo menos 60 semanas; com três anos, a época do ano também conta.</p>
          <button type="button" className="bt" onClick={() => descarregar('vendas-exemplo.csv', exportarVendas(exemplo.dados), 'text/csv;charset=utf-8')}>Descarregar o ficheiro de exemplo</button>
          <label className="campo">Ficheiro CSV<input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = '' }} /></label>
          {importacao.erro && <p className="nota mau" role="alert">{importacao.erro}</p>}
          {importacao.ok && <p className="nota bom" role="status">{importacao.ok}</p>}
          {importacao.avisos.length > 0 && <div className="nota atencao">{importacao.avisos.map((a) => <p key={a}>{a}</p>)}</div>}
          {importacao.ok && <button type="button" className="bt principal" onClick={() => setJanela(false)}>Ver os artigos</button>}
        </div>
      </Janela>
    </div>
  )
}
