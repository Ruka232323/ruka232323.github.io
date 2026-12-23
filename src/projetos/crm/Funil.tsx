import { useEffect, useMemo, useRef, useState } from 'react'
import { data, euros, Janela, numero } from '../../comum/ui'
import * as c from './consultas'
import { useConsulta, useCrm } from './contexto'
import { MotivoDaPerda } from './FormOportunidade'
import { aberta, ETAPAS, nomeEtapa, type Etapa, type Oportunidade } from './modelo'

const PARADA = 14
const simples = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Funil({ editar }: { editar: (o: Partial<Oportunidade>) => void }) {
  const { hoje, gravar, equipa, eu } = useCrm()
  const { dados, erro } = useConsulta(async (tx) => ({ lista: await c.funil(tx, hoje), objetivo: await c.objetivoDoMes(tx), previsao: (await c.previsao(tx, hoje)).meses[0]! }), [hoje])
  const [texto, setTexto] = useState('')
  const [pessoa, setPessoa] = useState(0)
  const [arrastada, setArrastada] = useState<Oportunidade | null>(null)
  const [sobre, setSobre] = useState<Etapa | null>(null)
  const [perder, setPerder] = useState<Oportunidade | null>(null)
  const focar = useRef<number | null>(null)
  const quadro = useRef<HTMLDivElement>(null)

  // Depois de mover pelo menu, o cartão muda de coluna e o foco acompanha-o.
  useEffect(() => {
    if (focar.current === null) return
    const alvo = quadro.current?.querySelector<HTMLElement>(`[data-id="${focar.current}"] select`)
    if (alvo) { alvo.focus(); focar.current = null }
  }, [dados])

  const visiveis = useMemo(() => (dados?.lista ?? []).filter((o) => (!pessoa || o.responsavel_id === pessoa) && (!texto.trim() || simples(`${o.titulo} ${o.cliente}`).includes(simples(texto.trim())))), [dados, pessoa, texto])
  if (erro) return <p className="nota mau" role="alert">{erro}</p>
  if (!dados) return <p className="vazio" role="status">A carregar oportunidades</p>

  const mover = async (o: Oportunidade, etapa: Etapa, motivo: string | null = null) => {
    if (o.etapa === etapa) return
    if (etapa === 'perdida' && !motivo) return setPerder(o)
    setPerder(null)
    focar.current = o.id
    const anular = o.etapa === 'perdida' ? undefined : () => void gravar((tx) => c.mover(tx, { id: o.id, versao: o.versao + 1 }, o.etapa), `${o.titulo} voltou para ${nomeEtapa(o.etapa)}.`)
    await gravar((tx) => c.mover(tx, o, etapa, motivo), `${o.titulo} passou para ${nomeEtapa(etapa)}.`, anular)
  }
  const emAberto = dados.lista.filter((o) => aberta(o.etapa))
  const atrasadas = emAberto.filter((o) => o.fecho_previsto < hoje).length
  const paradas = emAberto.filter((o) => o.dias_parada > PARADA).length
  const { ganho, ponderado } = dados.previsao
  const previsto = Math.round(ganho + ponderado)
  const falta = Math.round(dados.objetivo) - previsto
  const atencao = emAberto.filter((o) => o.fecho_previsto < hoje || o.dias_parada > PARADA).length
  return (
    <>
      <dl className="indicadores">
        <div><dt>Em aberto</dt><dd>{euros(emAberto.reduce((s, o) => s + o.valor, 0), 0)}<small>{numero(emAberto.length)} oportunidades</small></dd></div>
        <div><dt>Ganho este mês</dt><dd>{euros(ganho, 0)}<small>objetivo de {euros(dados.objetivo, 0)}</small></dd></div>
        <div><dt>Previsão ponderada do mês</dt><dd>{euros(previsto, 0)}<small>{falta > 0 ? `faltam ${euros(falta, 0)} para o objetivo` : 'acima do objetivo'}</small></dd></div>
        <div><dt>A precisar de atenção</dt><dd>{numero(atencao)}<small>{numero(atrasadas)} com data passada, {numero(paradas)} sem movimento há mais de {PARADA} dias</small></dd></div>
      </dl>
      <div className="crm-filtros">
        <label className="campo"><span className="so-leitor">Procurar no funil</span><input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Procurar por negócio ou cliente" /></label>
        {eu.perfil !== 'comercial' && <label className="campo"><span className="so-leitor">Responsável</span><select value={pessoa} onChange={(e) => setPessoa(Number(e.target.value))}><option value={0}>Todos os responsáveis</option>{equipa.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>}
        <p className="crm-dica crm-arrasto">Arraste um cartão ou use o menu Mover.</p>
      </div>
      <div className="crm-quadro" ref={quadro} tabIndex={0} role="region" aria-label="Funil de oportunidades">
        {ETAPAS.map((e) => {
          const lista = visiveis.filter((o) => o.etapa === e.id)
          return (
            <section key={e.id} aria-label={e.nome} className="crm-coluna" data-etapa={e.id} data-sobre={sobre === e.id || undefined}
              onDragOver={(ev) => { if (arrastada) { ev.preventDefault(); setSobre(e.id) } }}
              onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node)) setSobre(null) }}
              onDrop={(ev) => { ev.preventDefault(); setSobre(null); if (arrastada) void mover(arrastada, e.id); setArrastada(null) }}>
              <header><h2>{e.nome}</h2><p>{numero(lista.length)} <span>{euros(lista.reduce((s, o) => s + o.valor, 0), 0)}</span></p></header>
              {lista.length ? <ul>{lista.map((o) => <Cartao key={o.id} o={o} hoje={hoje} editar={editar} mover={mover} arrastar={setArrastada} pessoal={eu.perfil === 'comercial'} />)}</ul> : <p className="crm-vazia">{e.id === 'ganha' || e.id === 'perdida' ? 'Nenhuma este mês' : 'Sem oportunidades'}</p>}
            </section>
          )
        })}
      </div>
      <Janela titulo="Dar como perdida" aberta={!!perder} fechar={() => setPerder(null)}>
        {perder && <FormPerda o={perder} cancelar={() => setPerder(null)} confirmar={(m) => void mover(perder, 'perdida', m)} />}
      </Janela>
    </>
  )
}

function Cartao({ o, hoje, editar, mover, arrastar, pessoal }: { o: Oportunidade; hoje: string; editar: (o: Oportunidade) => void; mover: (o: Oportunidade, e: Etapa) => Promise<void>; arrastar: (o: Oportunidade | null) => void; pessoal: boolean }) {
  const viva = aberta(o.etapa)
  return (
    <li className="crm-cartao" data-id={o.id} draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', o.titulo); e.dataTransfer.effectAllowed = 'move'; arrastar(o) }} onDragEnd={() => arrastar(null)}>
      <button type="button" className="crm-titulo" onClick={() => editar(o)}>{o.titulo}</button>
      <p className="crm-cliente">{o.cliente}</p>
      <p className="crm-valor"><strong>{euros(o.valor, 0)}</strong>{viva && <span>{o.probabilidade}%</span>}</p>
      {viva && <p className="crm-meta">Fecho {data(o.fecho_previsto).slice(0, 5)}{!pessoal && `, ${o.responsavel}`}</p>}
      {viva && o.fecho_previsto < hoje ? <span className="etiqueta mau">Data passada</span> : viva && o.dias_parada > PARADA ? <span className="etiqueta atencao">Parada há {o.dias_parada} dias</span> : null}
      {o.motivo_perda && <p className="crm-meta">{o.motivo_perda}</p>}
      <select aria-label={`Mover ${o.titulo}, ${o.cliente}`} value="" onChange={(e) => void mover(o, e.target.value as Etapa)}>
        <option value="" disabled>Mover</option>
        {ETAPAS.filter((e) => e.id !== o.etapa).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
      </select>
    </li>
  )
}

function FormPerda({ o, confirmar, cancelar }: { o: Oportunidade; confirmar: (motivo: string) => void; cancelar: () => void }) {
  const [motivo, setMotivo] = useState('')
  return (
    <form className="crm-form" onSubmit={(e) => { e.preventDefault(); confirmar(motivo) }}>
      <p>{o.titulo}, {o.cliente}, {euros(o.valor, 0)}.</p>
      <MotivoDaPerda valor={motivo} mudar={setMotivo} />
      <div className="crm-botoes"><button type="button" className="bt" onClick={cancelar}>Cancelar</button><button type="submit" className="bt principal">Confirmar perda</button></div>
    </form>
  )
}
