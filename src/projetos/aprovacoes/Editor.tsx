import { lazy, Suspense, useMemo, useState } from 'react'
import { Janela, numero } from '../../comum/ui'
import type { Acoes } from './Aprovacoes'
import * as arq from './arquivo'
import { alterar, arrumar, desligar, igual, inserir, ligar, ordem, retirar } from './desenho'
import type { Marca } from './Diagrama'
import { FormNo } from './FormNo'
import { avaliar, simular } from './motor'
import { CATEGORIAS, DEPARTAMENTOS, tituloNo, TIPOS, type Dados, type Desenho, type TipoNo } from './modelo'
import { nomeDe } from './texto'
import { validar, type Problema } from './validar'

const Diagrama = lazy(() => import('./Diagrama'))
const NOVOS: { tipo: TipoNo; nome: string }[] = [{ tipo: 'aprovacao', nome: 'Aprovação' }, { tipo: 'paralelo', nome: 'Em paralelo' }, { tipo: 'condicao', nome: 'Condição' }, { tipo: 'notificacao', nome: 'Notificação' }, { tipo: 'fim', nome: 'Fim' }]

export function Editor(props: Acoes) {
  const { arquivo, fazer } = props
  const [id, setId] = useState(arquivo.fluxos[0]!.id)
  const [criar, setCriar] = useState(false)
  const fluxo = arquivo.fluxos.find((f) => f.id === id) ?? arquivo.fluxos[0]!
  return (
    <>
      <EditorDeFluxo key={fluxo.id} {...props} fluxo={fluxo} escolha={<>
        <label className="campo apr-escolha"><span className="so-leitor">Fluxo</span><select value={fluxo.id} onChange={(e) => setId(e.target.value)}>{arquivo.fluxos.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
        <button type="button" className="bt" onClick={() => setCriar(true)}>Novo fluxo</button>
      </>} />
      <Janela titulo="Novo fluxo" aberta={criar} fechar={() => setCriar(false)}><FormFluxo arquivo={arquivo} criar={(nome, base) => { let novo = ''; const erro = fazer((a) => { const r = arq.criarFluxo(a, nome, base); novo = r.id; return r.arquivo }, 'Fluxo criado. Fica disponível para pedidos depois de publicado.'); if (!erro) { setId(novo); setCriar(false) } return erro }} /></Janela>
    </>
  )
}
function FormFluxo({ arquivo, criar }: { arquivo: arq.Arquivo; criar: (nome: string, base?: string) => string | null }) {
  const [nome, setNome] = useState(''), [base, setBase] = useState(''), [erro, setErro] = useState('')
  return (
    <form className="apr-form" onSubmit={(e) => { e.preventDefault(); setErro(criar(nome, base || undefined) ?? '') }}>
      <label className="campo">Nome<input required minLength={3} maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="campo">Começar a partir de<select value={base} onChange={(e) => setBase(e.target.value)}><option value="">Uma aprovação simples</option>{arquivo.fluxos.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
      {erro && <p className="nota mau" role="alert">{erro}</p>}
      <div className="apr-botoes"><button type="submit" className="bt principal">Criar fluxo</button></div>
    </form>
  )
}

function EditorDeFluxo({ arquivo, fazer, fluxo, escolha }: Acoes & { fluxo: arq.Arquivo['fluxos'][number]; escolha: React.ReactNode }) {
  const d = fluxo.rascunho
  const [historia, setHistoria] = useState<{ antes: Desenho[]; depois: Desenho[] }>({ antes: [], depois: [] })
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [vista, setVista] = useState<'desenho' | 'lista'>(() => (matchMedia('(max-width: 48rem)').matches ? 'lista' : 'desenho'))
  const [teste, setTeste] = useState<{ por: string; dados: Dados } | null>(null)
  const no = d.nos.find((n) => n.id === escolhido)
  const problemas = useMemo(() => validar(d, arquivo.org, new Date(arquivo.relogio)), [d, arquivo.org, arquivo.relogio])
  const erros = problemas.filter((p) => p.nivel === 'erro')
  const publicada = fluxo.versoes.at(-1)
  const alterado = !publicada || !igual(publicada, d)

  const gravar = (novo: Desenho) => {
    if (novo === d) return
    setHistoria((h) => ({ antes: [...h.antes.slice(-49), d], depois: [] }))
    fazer((a) => arq.guardarRascunho(a, fluxo.id, novo))
  }
  const andar = (para: 'antes' | 'depois') => {
    const alvo = historia[para].at(-1)
    if (!alvo) return
    const outro = para === 'antes' ? 'depois' : 'antes'
    setHistoria((h) => ({ ...h, [para]: h[para].slice(0, -1), [outro]: [...h[outro], d] }))
    fazer((a) => arq.guardarRascunho(a, fluxo.id, alvo))
  }
  const juntar = (tipo: TipoNo, depois?: string) => { const r = inserir(d, tipo, depois); gravar(r.desenho); setEscolhido(r.id) }
  const eliminar = (ids: string[]) => { gravar(ids.filter((x) => d.nos.find((n) => n.id === x)?.tipo !== 'inicio').reduce(retirar, d)); setEscolhido(null) }
  const mudarLigacao = (de: string) => (saida: 'seguinte' | 'sim' | 'nao', para: string) => gravar(para ? ligar(d, { de, saida, para }) : desligar(d, de, saida))
  const publicar = () => {
    const presos = arq.emCurso(arquivo, fluxo.id)
    fazer((a) => arq.publicar(a, fluxo.id), `Versão ${fluxo.versoes.length + 1} publicada. ${presos ? `${presos} ${presos === 1 ? 'pedido em curso continua' : 'pedidos em curso continuam'} na versão em que ${presos === 1 ? 'começou' : 'começaram'}.` : 'Os próximos pedidos já a usam.'}`)
  }

  const simulacao = useMemo(() => {
    if (!teste || erros.length) return null
    try { return simular(d, arquivo.org, teste.por, teste.dados, new Date(arquivo.relogio)) } catch { return null }
  }, [teste, erros.length, d, arquivo.org, arquivo.relogio])
  const { marcas, percorridas } = useMemo(() => {
    const marcas = new Map<string, Marca>()
    if (simulacao && teste) {
      const percorridas = new Set<string>()
      for (const n of d.nos) {
        if (!simulacao.percurso.includes(n.id)) { marcas.set(n.id, { cor: 'fora', texto: 'Não passa aqui' }); continue }
        const passo = simulacao.passos.find((p) => p.no === n.id)
        const sim = n.tipo === 'condicao' && avaliar(n, teste.dados)
        marcas.set(n.id, { cor: 'feito', texto: passo ? passo.decisores.map((x) => (passo.decisores.length > 1 ? nomeDe(arquivo.org, x.pessoa).split(' ')[0] : nomeDe(arquivo.org, x.pessoa))).join(' e ') : n.tipo === 'condicao' ? (sim ? 'Sim' : 'Não') : undefined })
        percorridas.add(`${n.id} ${n.tipo === 'condicao' ? (sim ? 'sim' : 'nao') : 'seguinte'}`)
      }
      return { marcas, percorridas }
    }
    for (const p of [...problemas].reverse()) if (p.no) marcas.set(p.no, { cor: p.nivel, texto: p.nivel === 'erro' ? 'Precisa de correção' : 'Ver aviso' })
    return { marcas, percorridas: undefined }
  }, [simulacao, teste, d, problemas, arquivo.org])

  return (
    <div className="apr-editor">
      <div className="apr-ferramentas">
        {escolha}
        <span className={`etiqueta ${alterado ? 'atencao' : 'bom'}`}>{!publicada ? 'Por publicar' : alterado ? `Alterado depois da versão ${publicada.numero}` : `Versão ${publicada.numero} publicada`}</span>
        <div className="apr-botoes">
          <div className="apr-vista" role="group" aria-label="Vista">{(['desenho', 'lista'] as const).map((v) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}>{v === 'desenho' ? 'Desenho' : 'Lista'}</button>)}</div>
          <button type="button" className="bt" disabled={!historia.antes.length} onClick={() => andar('antes')}>Anular</button>
          <button type="button" className="bt" disabled={!historia.depois.length} onClick={() => andar('depois')}>Refazer</button>
          <button type="button" className="bt" onClick={() => gravar(arrumar(d))}>Arrumar</button>
          <button type="button" className="bt principal" disabled={erros.length > 0 || !alterado} onClick={publicar}>Publicar</button>
        </div>
      </div>
      <div className="apr-bancada" data-vista={vista}>
        <div className="apr-area">
          {vista === 'desenho' ? <>
            <div className="apr-juntar" role="group" aria-label="Juntar passo"><span>{no && no.tipo !== 'fim' ? `Juntar depois de "${tituloNo(no)}"` : 'Escolha um passo e junte outro a seguir'}</span>{NOVOS.map((x) => <button key={x.tipo} type="button" className="bt" onClick={() => juntar(x.tipo, no?.id)}>{x.nome}</button>)}</div>
            <div className="apr-tela"><Suspense fallback={<p className="vazio" role="status">A carregar o desenho</p>}>
              <Diagrama desenho={d} marcas={marcas} percorridas={percorridas} selecionado={escolhido} escolher={setEscolhido} rotulo={`Desenho do fluxo ${fluxo.nome}`}
                editar={{ mover: (pos) => { if ([...pos].some(([k, p]) => { const n = d.nos.find((x) => x.id === k)!; return n.x !== p.x || n.y !== p.y })) gravar({ ...d, nos: d.nos.map((n) => (pos.has(n.id) ? { ...n, ...pos.get(n.id)! } : n)) }) }, ligar: (l) => gravar(ligar(d, l)), desligar: (ls) => gravar(ls.reduce((x, l) => desligar(x, l.de, l.saida), d)), eliminar }} />
            </Suspense></div>
            <p className="apr-meta">Arraste do ponto inferior de um passo para o ponto superior de outro para os ligar. A vista Lista faz o mesmo sem arrastar.</p>
          </> : (
            <ol className="apr-passos">{ordem(d).map((n) => (
              <li key={n.id} data-marca={problemas.find((p) => p.no === n.id)?.nivel}>
                <details open={escolhido === n.id} onToggle={(e) => { if (e.currentTarget.open) setEscolhido(n.id); else if (escolhido === n.id) setEscolhido(null) }}>
                  <summary><strong>{tituloNo(n)}</strong><span className="apr-meta">{TIPOS[n.tipo]}</span>{problemas.some((p) => p.no === n.id) && <span className={`etiqueta ${problemas.some((p) => p.no === n.id && p.nivel === 'erro') ? 'mau' : 'atencao'}`}>{problemas.some((p) => p.no === n.id && p.nivel === 'erro') ? 'Precisa de correção' : 'Aviso'}</span>}</summary>
                  <FormNo no={n} desenho={d} mudar={(x) => gravar(alterar(d, x))} ligar={mudarLigacao(n.id)} eliminar={() => eliminar([n.id])} />
                  {n.tipo !== 'fim' && <div className="apr-juntar" role="group" aria-label={`Juntar passo depois de ${tituloNo(n)}`}><span>Juntar a seguir</span>{NOVOS.map((x) => <button key={x.tipo} type="button" className="bt" onClick={() => juntar(x.tipo, n.id)}>{x.nome}</button>)}</div>}
                </details>
              </li>
            ))}</ol>
          )}
        </div>
        <aside className="apr-lado" aria-label="Propriedades e verificação">
          <Verificacao problemas={problemas} escolher={setEscolhido} />
          {vista === 'desenho' && <section><h2>{no ? tituloNo(no) : 'Propriedades do passo'}</h2>{no ? <FormNo key={no.id} no={no} desenho={d} mudar={(x) => gravar(alterar(d, x))} ligar={mudarLigacao(no.id)} eliminar={() => eliminar([no.id])} /> : <p className="apr-meta">Escolha um passo no desenho para ver e alterar as regras.</p>}</section>}
          <Teste arquivo={arquivo} teste={teste} setTeste={setTeste} impedido={erros.length > 0} simulacao={simulacao} />
        </aside>
      </div>
    </div>
  )
}

function Verificacao({ problemas, escolher }: { problemas: Problema[]; escolher: (id: string) => void }) {
  const erros = problemas.filter((p) => p.nivel === 'erro').length
  return (
    <section aria-live="polite">
      <h2>Verificação</h2>
      {!problemas.length ? <p className="nota bom">Sem problemas. Todos os caminhos chegam ao fim.</p> : <>
        <p className="apr-meta">{erros ? `${numero(erros)} ${erros === 1 ? 'erro impede' : 'erros impedem'} a publicação.` : 'Pode publicar, mas confirme os avisos.'}</p>
        <ul className="apr-problemas">{problemas.map((p, i) => <li key={i} className={`nota ${p.nivel === 'erro' ? 'mau' : 'atencao'}`}><span>{p.texto}</span>{p.no && <button type="button" className="bt simples" onClick={() => escolher(p.no!)}>Mostrar passo</button>}</li>)}</ul>
      </>}
    </section>
  )
}

function Teste({ arquivo, teste, setTeste, impedido, simulacao }: { arquivo: arq.Arquivo; teste: { por: string; dados: Dados } | null; setTeste: (t: { por: string; dados: Dados } | null) => void; impedido: boolean; simulacao: ReturnType<typeof simular> | null }) {
  const [f, setF] = useState({ por: 'lara', valor: '2500', departamento: 'Operações', categoria: 'Equipamento' })
  const correr = (n: typeof f) => { setF(n); if (teste) setTeste({ por: n.por, dados: { titulo: 'Teste', justificacao: '', valor: Number(n.valor) || 0.01, departamento: n.departamento, categoria: n.categoria } }) }
  return (
    <section>
      <h2>Testar com um pedido</h2>
      <form className="apr-form" onSubmit={(e) => { e.preventDefault(); setTeste({ por: f.por, dados: { titulo: 'Teste', justificacao: '', valor: Number(f.valor), departamento: f.departamento, categoria: f.categoria } }) }}>
        <div className="apr-duas apr-estreitas">
          <label className="campo">Pedido por<select value={f.por} onChange={(e) => correr({ ...f, por: e.target.value, departamento: arquivo.org.pessoas.find((p) => p.id === e.target.value)!.departamento })}>{arquivo.org.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className="campo">Valor em euros<input type="number" required min="0.01" max="9999999" step="0.01" value={f.valor} onChange={(e) => correr({ ...f, valor: e.target.value })} /></label>
          <label className="campo">Departamento<select value={f.departamento} onChange={(e) => correr({ ...f, departamento: e.target.value })}>{DEPARTAMENTOS.map((v) => <option key={v}>{v}</option>)}</select></label>
          <label className="campo">Categoria<select value={f.categoria} onChange={(e) => correr({ ...f, categoria: e.target.value })}>{CATEGORIAS.map((v) => <option key={v}>{v}</option>)}</select></label>
        </div>
        <div className="apr-botoes"><button type="submit" className="bt" disabled={impedido}>Mostrar percurso</button>{teste && <button type="button" className="bt simples" onClick={() => setTeste(null)}>Limpar</button>}</div>
      </form>
      <div role="status">{teste && (simulacao ? <><p>{simulacao.bloqueado ? 'O pedido fica parado: ninguém pode decidir um dos passos.' : simulacao.passos.length ? `Aprovado em ${numero(simulacao.passos.reduce((s, p) => s + p.prazo, 0))} dias úteis, no máximo, sem contar atrasos.` : 'Aprovado de imediato, sem ninguém decidir.'}</p><ol className="apr-decisores">{simulacao.passos.map((p) => <li key={p.no}>{p.decisores.map((x) => nomeDe(arquivo.org, x.pessoa)).join(' e ')}</li>)}</ol></> : <p>Corrija os erros do desenho para poder testar.</p>)}</div>
    </section>
  )
}
