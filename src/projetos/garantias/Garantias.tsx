import { useMemo, useRef, useState } from 'react'
import { data, descarregar, euros, Janela, numero, Separadores } from '../../comum/ui'
import { modelos, nomeModelo, oficina, oficinas } from './catalogo'
import { hojeLocal } from './datas'
import { Detalhe } from './Detalhe'
import { criarExemplo } from './exemplo'
import { Formulario } from './Formulario'
import { carregar, guardar, repor } from './guardar'
import { avaliar } from './motor'
import { Painel } from './Painel'
import { estados, nomePeca, prazoDe, valorPedido, type Estado, type Pedido, type Prazo, type Quem } from './pedido'
import { RegrasVista } from './RegrasVista'
import { aberto, csv, filtrar, painel, semFiltros, type Filtros } from './resumo'

export function EtiquetaPrazo({ p }: { p: Prazo | null }) {
  if (!p) return <span>Sem prazo</span>
  const t = p.nivel === 'vencido' ? `Venceu há ${numero(Math.max(1, -p.faltam))} d.u.` : p.nivel === 'hoje' ? 'Vence hoje' : `${p.faltam} d.u.`
  return <span className={`etiqueta ${p.nivel === 'vencido' ? 'mau' : p.nivel === 'normal' ? '' : 'atencao'}`} title={`Até ${data(p.data)}`}>{t}</span>
}
export const EtiquetaEstado = ({ e }: { e: Estado }) => <span className={`etiqueta ${estados[e].tom}`}>{estados[e].nome}</span>

export function Garantias() {
  const [hoje] = useState(hojeLocal)
  const [inicial] = useState(() => carregar(hoje))
  const [pedidos, setPedidos] = useState(inicial.pedidos)
  const [alterado, setAlterado] = useState(inicial.alterado)
  const [vista, setVista] = useState<'pedidos' | 'painel' | 'regras'>('pedidos')
  const [perfil, setPerfil] = useState<Quem>('oficina')
  const [f, setF] = useState<Filtros>(semFiltros)
  const [sel, setSel] = useState<string | null>(null)
  const [noDetalhe, setNoDetalhe] = useState(false)
  const [editar, setEditar] = useState<Pedido | 'novo' | null>(null)
  const [aviso, setAviso] = useState<{ tom: 'bom' | 'mau'; texto: string } | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const detalhe = useRef<HTMLDivElement>(null)

  const lista = useMemo(() => filtrar(pedidos, f, hoje), [pedidos, f, hoje])
  const r = useMemo(() => painel(pedidos, hoje), [pedidos, hoje])
  const valores = useMemo(() => new Map(pedidos.map((p) => [p.numero, p.decisao?.total ?? avaliar(p, pedidos, hoje).coberto])), [pedidos, hoje])
  const atual = pedidos.find((p) => p.numero === sel) ?? lista[0] ?? null

  const gravar = (novos: Pedido[], texto: string) => {
    setPedidos(novos)
    setAlterado(true)
    setAviso(guardar(novos) ? { tom: 'bom', texto } : { tom: 'mau', texto: `${texto} Mas o navegador não tem espaço para guardar: ao sair da página, esta alteração perde-se.` })
  }
  const substituir = (p: Pedido, texto: string) => { setSel(p.numero); gravar(pedidos.map((x) => x.numero === p.numero ? p : x), texto) }
  const abrir = (n: string) => {
    setSel(n); setNoDetalhe(true); setAviso(null)
    if (matchMedia('(max-width: 62rem)').matches) requestAnimationFrame(() => { detalhe.current?.focus(); detalhe.current?.scrollIntoView({ block: 'start' }) })
  }
  const verPedido = (n: string) => { setVista('pedidos'); setF({ ...semFiltros, estado: 'todos' }); abrir(n) }
  const mudar = (x: Partial<Filtros>) => { setF({ ...f, ...x }); setSel(null); setNoDetalhe(false) }

  if (editar) return (
    <Formulario base={editar === 'novo' ? null : editar} pedidos={pedidos} hoje={hoje} cancelar={() => setEditar(null)}
      guardar={(p) => {
        setEditar(null); setPerfil('oficina'); setVista('pedidos')
        if (!pedidos.some((x) => x.numero === p.numero)) { setF(semFiltros); setSel(p.numero); setNoDetalhe(true); gravar([p, ...pedidos], `Pedido ${p.numero} guardado como rascunho.`) } else substituir(p, `Pedido ${p.numero} atualizado.`)
      }} />
  )

  return (
    <div className="app">
      <div className="app-barra">
        <h2>Garantias da rede</h2>
        <label className="gar-perfil">Ver como
          <select className="entrada" value={perfil} onChange={(e) => setPerfil(e.target.value as Quem)}><option value="oficina">Oficina</option><option value="marca">Marca</option></select>
        </label>
        <div className="fim gar-acoes">
          {alterado && <button type="button" className="bt simples" onClick={() => setConfirmar(true)}>Repor exemplo</button>}
          <button type="button" className="bt" onClick={() => descarregar(`garantias-${hoje}.csv`, csv(lista, pedidos, hoje), 'text/csv;charset=utf-8')}>Exportar CSV</button>
          <button type="button" className="bt principal" onClick={() => setEditar('novo')}>Novo pedido</button>
        </div>
      </div>
      <div className="app-corpo gar-corpo">
        {aviso && <p className={`nota ${aviso.tom}`} role="status">{aviso.texto}</p>}
        <Separadores rotulo="Vistas" atual={vista} mudar={setVista} itens={[{ id: 'pedidos', nome: 'Pedidos' }, { id: 'painel', nome: 'Painel' }, { id: 'regras', nome: 'Condições de garantia' }]}>
          <div className="gar-painel-sep">
            {vista === 'painel' && <Painel r={r} abrir={verPedido} hoje={hoje} />}
            {vista === 'regras' && <RegrasVista hoje={hoje} />}
            {vista === 'pedidos' && <>
              <dl className="indicadores">
                <div><dt>Pedidos abertos</dt><dd>{r.abertos}</dd></div>
                <div><dt>A vencer ou vencidos</dt><dd>{r.alertas.length} <small>{r.alertas.filter((a) => a.prazo.nivel === 'vencido').length} fora do prazo</small></dd></div>
                <div><dt>Por recuperar</dt><dd>{euros(r.aprovadoPorPagar + r.estimado, 0)} <small>{r.porPagar + r.semDecisao} pedidos</small></dd></div>
                <div><dt>Recuperado</dt><dd>{euros(r.recuperado, 0)} <small>{r.pagos} pedidos pagos</small></dd></div>
                <div><dt>Dias úteis até à decisão</dt><dd>{r.tempoMedio === null ? 'Sem dados' : numero(r.tempoMedio, 1)} <small>em {r.decididos} pedidos</small></dd></div>
              </dl>
              <div className="gar-dividido" data-detalhe={noDetalhe}>
                <div className="gar-lista">
                  <div className="gar-filtros" role="search" aria-label="Filtrar pedidos">
                    <input className="entrada" type="search" aria-label="Pesquisar" placeholder="Pesquisar pedidos" value={f.texto} onChange={(e) => mudar({ texto: e.target.value })} />
                    <select className="entrada" aria-label="Estado" value={f.estado} onChange={(e) => mudar({ estado: e.target.value as Filtros['estado'] })}>
                      <option value="abertos">Em aberto</option><option value="todos">Todos os estados</option>
                      {(Object.keys(estados) as Estado[]).map((e) => <option key={e} value={e}>{estados[e].nome}</option>)}
                    </select>
                    <select className="entrada" aria-label="Oficina" value={f.oficina} onChange={(e) => mudar({ oficina: e.target.value })}><option value="">Oficina</option>{oficinas.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select>
                    <select className="entrada" aria-label="Modelo" value={f.modelo} onChange={(e) => mudar({ modelo: e.target.value as Filtros['modelo'] })}><option value="">Modelo</option>{modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
                    <label className="gar-caixa"><input type="checkbox" checked={f.urgente} onChange={(e) => mudar({ urgente: e.target.checked })} />A vencer</label>
                  </div>
                  <div className="tabela-caixa gar-tabela" tabIndex={0} role="region" aria-label="Lista de pedidos">
                    <table className="tabela">
                      <caption className="so-leitor">Pedidos por ordem de prazo</caption>
                      <thead><tr><th scope="col">Pedido</th><th scope="col">Prazo</th><th scope="col">Estado</th><th scope="col">Oficina</th><th scope="col" className="num">Coberto</th></tr></thead>
                      <tbody>{lista.map((p) => (
                        <tr key={p.numero} aria-selected={p.numero === atual?.numero} onClick={() => abrir(p.numero)}>
                          <th scope="row"><button type="button" className="gar-abrir" onClick={(e) => { e.stopPropagation(); abrir(p.numero) }}>{p.numero}</button> {nomeModelo(p.modelo)}<span>{nomePeca(p.ref)}</span></th>
                          <td>{aberto(p) || prazoDe(p, hoje) ? <EtiquetaPrazo p={prazoDe(p, hoje)} /> : 'Concluído'}</td>
                          <td><EtiquetaEstado e={p.estado} /></td>
                          <td>{oficina(p.oficina).local}</td>
                          <td className="num">{euros(valores.get(p.numero)!)}<span>de {euros(valorPedido(p))}</span></td>
                        </tr>))}
                      </tbody>
                    </table>
                    {!lista.length && <div className="vazio"><p>Nenhum pedido com estes filtros.</p><button type="button" className="bt" onClick={() => mudar(semFiltros)}>Limpar filtros</button></div>}
                  </div>
                  <p className="gar-conta" aria-live="polite">{lista.length} de {pedidos.length} pedidos. d.u.: dias úteis.</p>
                </div>
                <div className="gar-detalhe" ref={detalhe} tabIndex={-1}>
                  <button type="button" className="bt gar-voltar" onClick={() => setNoDetalhe(false)}>Voltar à lista</button>
                  {atual && lista.length ? <Detalhe key={`${atual.numero}${atual.historico.length}${perfil}`} p={atual} pedidos={pedidos} hoje={hoje} perfil={perfil} mudarPerfil={setPerfil} editar={() => setEditar(atual)} substituir={substituir} /> : <p className="vazio">Escolha um pedido para ver a cobertura.</p>}
                </div>
              </div>
            </>}
          </div>
        </Separadores>
      </div>
      <Janela titulo="Repor o exemplo" aberta={confirmar} fechar={() => setConfirmar(false)}>
        <p>Os pedidos que criou ou alterou neste navegador são eliminados e volta a lista inicial.</p>
        <div className="gar-acoes gar-fim"><button type="button" className="bt" onClick={() => setConfirmar(false)}>Cancelar</button><button type="button" className="bt perigo" onClick={() => { repor(); setPedidos(criarExemplo(hoje)); setAlterado(false); setSel(null); setF(semFiltros); setConfirmar(false); setAviso({ tom: 'bom', texto: 'Exemplo reposto.' }) }}>Eliminar e repor</button></div>
      </Janela>
    </div>
  )
}
