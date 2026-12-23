import { useState } from 'react'
import * as c from './consultas'
import { useConsulta, useCrm } from './contexto'
import { diaISO, ETAPAS, maisDias, MOTIVOS, probabilidadeDe, type Etapa, type Oportunidade } from './modelo'
import { ListaDeMudancas } from './Registo'

export function MotivoDaPerda({ valor, mudar }: { valor: string; mudar: (v: string) => void }) {
  const i = valor.indexOf(':')
  const motivo = i < 0 ? valor : valor.slice(0, i), detalhe = i < 0 ? '' : valor.slice(i + 2)
  const juntar = (m: string, d: string) => mudar(d ? `${m}: ${d}` : m)
  return (
    <div className="crm-duas">
      <label className="campo">Motivo da perda<select required value={motivo} onChange={(e) => juntar(e.target.value, detalhe)}><option value="" disabled>Escolha um motivo</option>{MOTIVOS.map((m) => <option key={m}>{m}</option>)}</select></label>
      <label className="campo">Detalhe, se houver<input value={detalhe} maxLength={200} disabled={!motivo} onChange={(e) => juntar(motivo, e.target.value)} /></label>
    </div>
  )
}

export function FormOportunidade({ inicial, fechar, verCliente }: { inicial: Partial<Oportunidade>; fechar: () => void; verCliente: (id: number) => void }) {
  const { gravar, equipa, eu } = useCrm()
  const { dados: clientes } = useConsulta((tx) => c.clientes(tx), [])
  const [d, setD] = useState({
    cliente_id: inicial.cliente_id ?? 0, titulo: inicial.titulo ?? '', valor: inicial.valor?.toString() ?? '', etapa: inicial.etapa ?? ('contacto' as Etapa), probabilidade: String(inicial.probabilidade ?? 10),
    fecho_previsto: inicial.fecho_previsto ?? diaISO(maisDias(new Date(), 30)), responsavel_id: inicial.responsavel_id ?? eu.id, motivo_perda: inicial.motivo_perda ?? '',
  })
  const [aGravar, setAGravar] = useState(false)
  const [recusa, setRecusa] = useState('')
  const mudar = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  const fechada = d.etapa === 'ganha' || d.etapa === 'perdida'
  const guardar = async () => {
    setAGravar(true); setRecusa('')
    const ok = await gravar(async (tx) => {
      try {
        await c.guardarOportunidade(tx, { ...d, id: inicial.id, versao: inicial.versao, valor: Number(d.valor), probabilidade: Number(d.probabilidade), motivo_perda: d.etapa === 'perdida' ? d.motivo_perda : null })
      } catch (e) { setRecusa(c.frase(e)); throw e }
    }, inicial.id ? 'Oportunidade guardada.' : 'Oportunidade criada.')
    setAGravar(false)
    if (ok) fechar()
  }
  return (
    <form className="crm-form" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
      <label className="campo">Negócio<input required minLength={3} maxLength={140} value={d.titulo} onChange={(e) => mudar({ titulo: e.target.value })} /></label>
      <label className="campo">Cliente<select required value={d.cliente_id || ''} onChange={(e) => mudar({ cliente_id: Number(e.target.value) })}><option value="" disabled>Escolha um cliente</option>{(clientes ?? (inicial.cliente ? [{ id: inicial.cliente_id, nome: inicial.cliente }] : [])).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      <div className="crm-duas">
        <label className="campo">Valor em euros<input type="number" inputMode="decimal" required min="0.01" max="9999999" step="0.01" value={d.valor} onChange={(e) => mudar({ valor: e.target.value })} /></label>
        <label className="campo">Fecho previsto<input type="date" required value={d.fecho_previsto} onChange={(e) => mudar({ fecho_previsto: e.target.value })} /></label>
        <label className="campo">Etapa<select value={d.etapa} onChange={(e) => { const etapa = e.target.value as Etapa; mudar({ etapa, probabilidade: String(probabilidadeDe(etapa)) }) }}>{ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
        <label className="campo">Probabilidade, em %<input type="number" required min="0" max="100" step="1" disabled={fechada} value={d.probabilidade} onChange={(e) => mudar({ probabilidade: e.target.value })} /></label>
      </div>
      {d.etapa === 'perdida' && <MotivoDaPerda valor={d.motivo_perda} mudar={(motivo_perda) => mudar({ motivo_perda })} />}
      <label className="campo">Responsável<select value={d.responsavel_id} disabled={equipa.length < 2} onChange={(e) => mudar({ responsavel_id: Number(e.target.value) })}>{equipa.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      {recusa && <p className="nota mau" role="alert">{recusa}</p>}
      <div className="crm-botoes">
        {inicial.id && <button type="button" className="bt simples" onClick={() => verCliente(inicial.cliente_id!)}>Ver ficha do cliente</button>}
        <button type="button" className="bt fim" onClick={fechar}>Cancelar</button><button type="submit" className="bt principal" disabled={aGravar || !clientes}>Guardar</button>
      </div>
      {inicial.id && <section className="crm-historico"><h3>Alterações</h3><ListaDeMudancas tabela="oportunidades" linha={inicial.id} /></section>}
    </form>
  )
}
