import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { descarregar, euros, Janela } from '../../comum/ui'
import type { Acoes } from './Aprovacoes'
import * as arq from './arquivo'
import type { Marca } from './Diagrama'
import { avaliar, pendentes, reconstruir, simular } from './motor'
import { CATEGORIAS, DEPARTAMENTOS, FUNCOES, SITUACOES, tituloNo, type Dados, type Decisao, type Desenho, type Evento, type Organizacao, type Pedido } from './modelo'
import { linhas, nomeDe, porque, prazo, quando, registoCSV } from './texto'

const Diagrama = lazy(() => import('./Diagrama'))
type Filtro = 'todos' | 'espera' | 'meus'
const VIVO = ['em_curso', 'devolvido', 'bloqueado']

export function Pedidos(props: Acoes) {
  const { arquivo, quem } = props
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [aberto, setAberto] = useState<string | null>(null)
  const [novo, setNovo] = useState(false)
  const detalhe = useRef<HTMLDivElement>(null)
  const pedidos = useMemo(() => arquivo.pedidos.map(reconstruir), [arquivo.pedidos])
  const meu = (p: Pedido) => pendentes(p).some((t) => t.pessoa === quem) || (p.situacao === 'devolvido' && p.requerente === quem)
  const peso = (p: Pedido) => (meu(p) ? 0 : VIVO.includes(p.situacao) ? 1 : 2)
  // O mais urgente primeiro: o que está nas mãos desta pessoa, por ordem de prazo.
  const limite = (p: Pedido) => pendentes(p).reduce((m, t) => (t.limite < m ? t.limite : m), '9')
  const ordenados = [...pedidos].sort((a, b) => peso(a) - peso(b) || limite(a).localeCompare(limite(b)) || b.id.localeCompare(a.id))
  const lista = ordenados.filter((p) => filtro === 'todos' || (filtro === 'espera' ? meu(p) : p.requerente === quem))
  const atual = pedidos.find((p) => p.id === aberto) ?? lista[0]
  const escolher = (id: string) => {
    setAberto(id)
    if (matchMedia('(max-width: 60rem)').matches) requestAnimationFrame(() => { detalhe.current?.scrollIntoView({ block: 'start' }); detalhe.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true }) })
  }
  return (
    <div className="apr-pedidos">
      <section aria-label="Lista de pedidos" className="apr-lista">
        <button type="button" className="bt principal" onClick={() => setNovo(true)}>Novo pedido</button>
        <div className="apr-filtros" role="group" aria-label="Mostrar">
          {([['todos', 'Todos'], ['espera', `À minha espera (${pedidos.filter(meu).length})`], ['meus', 'Os meus']] as [Filtro, string][]).map(([id, nome]) => <button key={id} type="button" aria-pressed={filtro === id} onClick={() => { setFiltro(id); setAberto(null) }}>{nome}</button>)}
        </div>
        {lista.length ? <ul>{lista.map((p) => (
          <li key={p.id}><button type="button" aria-current={p.id === atual?.id || undefined} onClick={() => escolher(p.id)}>
            <strong>{p.dados.titulo}</strong>
            <span className="apr-linha"><span>{nomeDe(arquivo.org, p.requerente)}</span><span>{euros(p.dados.valor, p.dados.valor % 1 ? 2 : 0)}</span></span>
            <span className="apr-linha"><Situacao p={p} />{meu(p) ? <span className="etiqueta atencao">À sua espera</span> : pendentes(p).some((t) => t.vencida) ? <span className="etiqueta mau">Atrasado</span> : null}</span>
          </button></li>
        ))}</ul> : <p className="vazio">{filtro === 'espera' ? 'Não há nada à espera desta pessoa.' : 'Esta pessoa ainda não fez pedidos.'}</p>}
      </section>
      <div ref={detalhe} className="apr-detalhe">{atual ? <Detalhe key={`${atual.id} ${quem}`} p={atual} {...props} /> : <p className="vazio">Escolha um pedido para ver onde está.</p>}</div>
      <Janela titulo="Novo pedido" aberta={novo} fechar={() => setNovo(false)}>
        <FormPedido {...props} fechar={() => setNovo(false)} enviar={(dados, fluxo) => {
          let id = ''
          const erro = props.fazer((a) => { const r = arq.submeter(a, fluxo, quem, dados); id = r.pedido; return r.arquivo }, 'Pedido submetido.')
          if (!erro) { setNovo(false); setFiltro('todos'); setAberto(id) }
          return erro
        }} />
      </Janela>
    </div>
  )
}
const Situacao = ({ p }: { p: Pedido }) => <span className={`etiqueta ${SITUACOES[p.situacao].cor}`}>{SITUACOES[p.situacao].nome}</span>

/** O que mostrar em cada passo do desenho para este pedido. */
function posicao(p: Pedido, d: Desenho, org: Organizacao): { marcas: Map<string, Marca>; percorridas: Set<string> } {
  const marcas = new Map<string, Marca>(), percorridas = new Set<string>()
  const acabou = !VIVO.includes(p.situacao)
  for (const n of d.nos) {
    const passou = p.percurso.includes(n.id)
    if (!passou) { if (acabou) marcas.set(n.id, { cor: 'fora', texto: 'Não foi preciso' }); continue }
    const deste = p.tarefas.filter((t) => t.no === n.id), espera = deste.filter((t) => t.situacao === 'pendente')
    const nomes = (v: typeof deste) => v.map((t) => (v.length > 1 ? nomeDe(org, t.pessoa).split(' ')[0] : nomeDe(org, t.pessoa))).join(' e ')
    if (n.id === p.no && p.situacao === 'recusado') marcas.set(n.id, { cor: 'erro', texto: 'Recusado aqui' })
    else if (n.id === p.no && p.situacao === 'cancelado') marcas.set(n.id, { cor: 'fora', texto: 'Cancelado aqui' })
    else if (n.id === p.no && p.situacao === 'devolvido') marcas.set(n.id, { cor: 'aviso', texto: 'Devolvido para correção' })
    else if (n.id === p.no && p.situacao === 'bloqueado') marcas.set(n.id, { cor: 'erro', texto: 'Sem quem decida' })
    else if (espera.length) marcas.set(n.id, { cor: espera.some((t) => t.vencida) ? 'atrasado' : 'agora', texto: `À espera de ${nomes(espera)}` })
    else marcas.set(n.id, { cor: 'feito', texto: n.tipo === 'condicao' ? (avaliar(n, p.dados) ? 'Sim' : 'Não') : deste.length ? `${nomes(deste.filter((t) => t.situacao === 'aprovada'))} ${deste.filter((t) => t.situacao === 'aprovada').length > 1 ? 'aprovaram' : 'aprovou'}` : 'Feito' })
    const saida = n.tipo === 'condicao' ? (avaliar(n, p.dados) ? 'sim' : 'nao') : 'seguinte'
    if (n.id !== p.no) percorridas.add(`${n.id} ${saida}`)
  }
  return { marcas, percorridas }
}

function Detalhe({ p, arquivo, quem, mudarQuem, fazer }: Acoes & { p: Pedido }) {
  const { org, relogio } = arquivo
  const fluxo = arquivo.fluxos.find((f) => f.id === p.fluxo)!
  const desenho = arq.desenhoDe(arquivo, p.fluxo, p.versao)
  const eventos = arquivo.pedidos.find((e) => (e[0] as Extract<Evento, { tipo: 'submetido' }>).pedido === p.id)!
  const { marcas, percorridas } = useMemo(() => posicao(p, desenho, org), [p, desenho, org])
  const registo = useMemo(() => linhas(eventos, org, desenho), [eventos, org, desenho])
  const [comentario, setComentario] = useState('')
  const [falta, setFalta] = useState(false)
  const [corrigir, setCorrigir] = useState(false)
  const caixa = useRef<HTMLTextAreaElement>(null)
  const espera = pendentes(p), minha = espera.find((t) => t.pessoa === quem)
  const decidir = (decisao: Decisao) => {
    if (decisao !== 'aprovar' && comentario.trim().length < 3) { setFalta(true); caixa.current?.focus(); return }
    if (!fazer((a) => arq.agir(a, p.id, { tipo: 'decidir', tarefa: minha!.id, por: quem, decisao, comentario }), decisao === 'aprovar' ? 'Aprovação registada.' : decisao === 'recusar' ? 'Recusa registada.' : 'Pedido devolvido para correção.')) setComentario('')
  }
  return (
    <>
      <div className="apr-ficha">
        <header>
          <h2 tabIndex={-1}>{p.dados.titulo}</h2>
          <p className="apr-valor"><strong>{euros(p.dados.valor)}</strong> <Situacao p={p} /></p>
          <p className="apr-meta">{p.id}, pedido por {nomeDe(org, p.requerente)} em {quando(p.submetidoEm)}. {p.dados.departamento}, {p.dados.categoria}.</p>
          <p className="apr-meta">{fluxo.nome}, versão {p.versao}{p.versao < fluxo.versoes.length && `. A versão atual é a ${fluxo.versoes.length}, mas este pedido segue até ao fim na versão em que começou`}.</p>
          {p.dados.justificacao && <p className="apr-justificacao">{p.dados.justificacao}</p>}
        </header>
        {minha && (
          <form className="apr-decisao" onSubmit={(e) => { e.preventDefault(); decidir('aprovar') }}>
            <h3>A sua decisão</h3>
            <p className="apr-meta">Decide por {FUNCOES[minha.funcao]}{porque(minha.motivo, minha.titular, org) && `, ${porque(minha.motivo, minha.titular, org)}`}. <Prazo t={minha} relogio={relogio} /></p>
            <label className="campo">Comentário<textarea ref={caixa} rows={2} maxLength={500} value={comentario} aria-invalid={falta || undefined} aria-describedby="apr-ajuda" onChange={(e) => { setComentario(e.target.value); setFalta(false) }} /><small id="apr-ajuda" className={falta ? 'apr-falta' : ''}>{falta ? 'Explique o motivo: quem pediu vai precisar dele.' : 'Obrigatório para recusar ou devolver.'}</small></label>
            <div className="apr-botoes"><button type="submit" className="bt principal">Aprovar</button><button type="button" className="bt" onClick={() => decidir('devolver')}>Devolver</button><button type="button" className="bt perigo" onClick={() => decidir('recusar')}>Recusar</button></div>
          </form>
        )}
        {espera.filter((t) => t !== minha).length > 0 && (
          <section>
            <h3>{minha ? 'Também à espera de' : 'À espera de'}</h3>
            <ul className="apr-espera">{espera.filter((t) => t !== minha).map((t) => { const m = porque(t.motivo, t.titular, org); return <li key={t.id}><div><strong>{nomeDe(org, t.pessoa)}</strong><p className="apr-meta">{FUNCOES[t.funcao]}{m && `, ${m}`}</p><Prazo t={t} relogio={relogio} /></div><button type="button" className="bt" aria-label={`Decidir como ${nomeDe(org, t.pessoa)}`} onClick={() => mudarQuem(t.pessoa)}>Usar como</button></li> })}</ul>
          </section>
        )}
        {p.situacao === 'bloqueado' && <p className="nota mau">Ninguém pode decidir "{tituloNo(desenho.nos.find((n) => n.id === p.no)!)}" neste momento. O pedido continua sozinho quando alguém voltar de ausência.</p>}
        {p.requerente === quem && VIVO.includes(p.situacao) && <div className="apr-botoes">{p.situacao === 'devolvido' && <button type="button" className="bt principal" onClick={() => setCorrigir(true)}>Corrigir e reenviar</button>}<button type="button" className="bt" onClick={() => fazer((a) => arq.agir(a, p.id, { tipo: 'cancelar', por: quem }), 'Pedido cancelado.')}>Cancelar pedido</button></div>}
        {p.situacao === 'devolvido' && p.requerente !== quem && <p className="nota atencao">À espera da correção de {nomeDe(org, p.requerente)}. <button type="button" className="bt simples" onClick={() => mudarQuem(p.requerente)}>Usar como {nomeDe(org, p.requerente)}</button></p>}
        <section className="apr-historico">
          <div className="apr-cab"><h3>Registo</h3><button type="button" className="bt simples" onClick={() => descarregar(`registo-${p.id}.csv`, registoCSV(registo), 'text/csv;charset=utf-8')}>Descarregar CSV</button></div>
          <ol className="apr-tempo">{[...registo].reverse().map((l, i) => <li key={registo.length - i} data-cor={l.cor}><p>{l.texto}</p>{l.comentario && <blockquote>{l.comentario}</blockquote>}<p className="apr-meta">{quando(l.em)}</p></li>)}</ol>
        </section>
      </div>
      <section className="apr-mapa" aria-label="Onde está o pedido">
        <Suspense fallback={<p className="vazio" role="status">A carregar o desenho</p>}><Diagrama desenho={desenho} marcas={marcas} percorridas={percorridas} rotulo={`Percurso do pedido ${p.dados.titulo}`} /></Suspense>
      </section>
      <Janela titulo="Corrigir pedido" aberta={corrigir} fechar={() => setCorrigir(false)}>
        <FormPedido arquivo={arquivo} quem={quem} mudarQuem={mudarQuem} fazer={fazer} inicial={p} fechar={() => setCorrigir(false)} enviar={(dados) => { const erro = fazer((a) => arq.agir(a, p.id, { tipo: 'reenviar', por: quem, dados }), 'Pedido corrigido e submetido de novo.'); if (!erro) setCorrigir(false); return erro }} />
      </Janela>
    </>
  )
}
function Prazo({ t, relogio }: { t: Parameters<typeof prazo>[0]; relogio: string }) {
  const { texto, cor } = prazo(t, relogio)
  return <span className={`etiqueta ${cor}`}>{texto}</span>
}

function FormPedido({ arquivo, quem, inicial, enviar, fechar }: Acoes & { inicial?: Pedido; enviar: (d: Dados, fluxo: string) => string | null; fechar: () => void }) {
  const publicados = arquivo.fluxos.filter((f) => f.versoes.length)
  const eu = arquivo.org.pessoas.find((p) => p.id === quem)!
  const [fluxo, setFluxo] = useState(inicial?.fluxo ?? publicados[0]!.id)
  const [d, setD] = useState({ titulo: '', justificacao: '', departamento: eu.departamento, categoria: 'Equipamento', ...inicial?.dados, valor: inicial ? String(inicial.dados.valor) : '' })
  const [erro, setErro] = useState('')
  const mudar = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  const valor = Number(d.valor)
  const previsto = useMemo(() => {
    if (!(valor > 0)) return null
    const f = arquivo.fluxos.find((x) => x.id === fluxo)!
    try { return simular(arq.desenhoDe(arquivo, fluxo, inicial?.versao ?? f.versoes.length), arquivo.org, quem, { ...d, valor }, new Date(arquivo.relogio)) } catch { return null }
  }, [arquivo, fluxo, d, valor, quem, inicial])
  useEffect(() => setErro(''), [d, fluxo])
  return (
    <form className="apr-form" onSubmit={(e) => { e.preventDefault(); setErro(enviar({ ...d, valor }, fluxo) ?? '') }}>
      {!inicial && <label className="campo">Tipo de pedido<select value={fluxo} onChange={(e) => setFluxo(e.target.value)}>{publicados.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>}
      <label className="campo">O que precisa<input required minLength={3} maxLength={120} value={d.titulo} onChange={(e) => mudar({ titulo: e.target.value })} /></label>
      <div className="apr-duas">
        <label className="campo">Valor em euros<input type="number" inputMode="decimal" required min="0.01" max="9999999" step="0.01" value={d.valor} onChange={(e) => mudar({ valor: e.target.value })} /></label>
        <label className="campo">Categoria<select value={d.categoria} onChange={(e) => mudar({ categoria: e.target.value })}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="campo">Departamento<select value={d.departamento} onChange={(e) => mudar({ departamento: e.target.value })}>{DEPARTAMENTOS.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      <label className="campo">Justificação<textarea rows={2} maxLength={500} value={d.justificacao} onChange={(e) => mudar({ justificacao: e.target.value })} /></label>
      <section className="apr-previsto" aria-live="polite">
        <h3>Quem vai decidir</h3>
        {!previsto ? <p className="apr-meta">Indique o valor para ver o percurso.</p> : previsto.passos.length ? <ol>{previsto.passos.map((x) => <li key={x.no}>{x.decisores.map((y) => `${nomeDe(arquivo.org, y.pessoa)} (${FUNCOES[y.funcao]})`).join(' e ')}<span className="apr-meta">, {x.prazo} {x.prazo === 1 ? 'dia útil' : 'dias úteis'}</span></li>)}</ol> : <p>Este pedido é aprovado sem passar por ninguém.</p>}
      </section>
      {erro && <p className="nota mau" role="alert">{erro}</p>}
      <div className="apr-botoes"><button type="button" className="bt" onClick={fechar}>Cancelar</button><button type="submit" className="bt principal">{inicial ? 'Reenviar' : 'Submeter'}</button></div>
    </form>
  )
}
