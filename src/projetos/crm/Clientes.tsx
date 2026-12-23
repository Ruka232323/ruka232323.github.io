import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { nifValido } from '../../comum/nif'
import { data, euros, Janela, numero } from '../../comum/ui'
import * as c from './consultas'
import { useConsulta, useCrm } from './contexto'
import { nomeEtapa, TIPOS, type Cliente, type Condicoes, type Contacto, type Ficha, type Oportunidade, type TipoAtividade } from './modelo'

export function Clientes({ escolhido, escolher, editarOportunidade }: { escolhido: number | null; escolher: (id: number | null) => void; editarOportunidade: (o: Partial<Oportunidade>) => void }) {
  const [texto, setTexto] = useState('')
  const procura = useDeferredValue(texto)
  const { dados, erro } = useConsulta((tx) => c.clientes(tx, procura), [procura])
  const [novo, setNovo] = useState(false)
  useEffect(() => {
    if (escolhido === null && dados?.length && matchMedia('(min-width: 60rem)').matches) escolher(dados[0]!.id)
  }, [dados, escolhido, escolher])
  return (
    <div className="crm-clientes" data-ficha={escolhido !== null || undefined}>
      <section className="crm-lista" aria-label="Lista de clientes">
        <div className="crm-filtros">
          <label className="campo"><span className="so-leitor">Procurar clientes</span><input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nome, NIF, localidade ou contacto" /></label>
          <button type="button" className="bt" onClick={() => setNovo(true)}>Novo cliente</button>
        </div>
        {erro && <p className="nota mau" role="alert">{erro}</p>}
        {!dados ? <p className="vazio" role="status">A carregar clientes</p> : !dados.length ? <p className="vazio">Nenhum cliente corresponde a "{texto}".</p> : (
          <ul>{dados.map((x) => (
            <li key={x.id}><button type="button" aria-current={x.id === escolhido || undefined} onClick={() => escolher(x.id)}>
              <span><strong>{x.nome}</strong><small>{x.localidade}, {x.responsavel}</small></span>
              <span className="crm-direita">{x.em_aberto > 0 ? euros(x.em_aberto, 0) : 'Sem negócios'}<small>{x.em_aberto > 0 ? 'em aberto' : 'visíveis'}</small></span>
            </button></li>
          ))}</ul>
        )}
      </section>
      {escolhido !== null && <FichaCliente key={escolhido} id={escolhido} voltar={() => escolher(null)} editarOportunidade={editarOportunidade} />}
      <Janela titulo="Novo cliente" aberta={novo} fechar={() => setNovo(false)}><FormCliente fechar={() => setNovo(false)} criado={escolher} /></Janela>
    </div>
  )
}

function FormCliente({ inicial, fechar, criado }: { inicial?: Cliente; fechar: () => void; criado?: (id: number) => void }) {
  const { gravar, equipa, eu } = useCrm()
  const [d, setD] = useState({ nome: inicial?.nome ?? '', nif: inicial?.nif ?? '', setor: inicial?.setor ?? '', localidade: inicial?.localidade ?? '', responsavel_id: inicial?.responsavel_id ?? eu.id })
  const [recusa, setRecusa] = useState('')
  const mudar = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  const guardar = async () => {
    const nif = d.nif.replace(/\s/g, '')
    if (!nifValido(nif)) return setRecusa('O NIF não é válido: confirme os nove algarismos.')
    let id = 0
    const ok = await gravar(async (tx) => { try { id = await c.guardarCliente(tx, { ...d, nif, id: inicial?.id }) } catch (e) { setRecusa(c.frase(e)); throw e } }, inicial ? 'Cliente guardado.' : 'Cliente criado.')
    if (ok) { fechar(); criado?.(id) }
  }
  return (
    <form className="crm-form" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
      <label className="campo">Nome<input required minLength={2} maxLength={120} value={d.nome} onChange={(e) => mudar({ nome: e.target.value })} /></label>
      <div className="crm-duas">
        <label className="campo">NIF<input required inputMode="numeric" maxLength={11} value={d.nif} aria-invalid={recusa.includes('NIF') || undefined} onChange={(e) => { setRecusa(''); mudar({ nif: e.target.value }) }} /></label>
        <label className="campo">Localidade<input maxLength={60} value={d.localidade} onChange={(e) => mudar({ localidade: e.target.value })} /></label>
        <label className="campo">Setor<input maxLength={60} value={d.setor} onChange={(e) => mudar({ setor: e.target.value })} /></label>
        <label className="campo">Responsável<select value={d.responsavel_id} disabled={equipa.length < 2} onChange={(e) => mudar({ responsavel_id: Number(e.target.value) })}>{equipa.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      </div>
      {recusa && <p className="nota mau" role="alert">{recusa}</p>}
      <div className="crm-botoes"><button type="button" className="bt fim" onClick={fechar}>Cancelar</button><button type="submit" className="bt principal">Guardar</button></div>
    </form>
  )
}

function FichaCliente({ id, voltar, editarOportunidade }: { id: number; voltar: () => void; editarOportunidade: (o: Partial<Oportunidade>) => void }) {
  const { hoje, equipa, eu } = useCrm()
  const { dados, erro } = useConsulta((tx) => c.ficha(tx, id, hoje), [id, hoje])
  const [editar, setEditar] = useState(false)
  const [contacto, setContacto] = useState<Partial<Contacto> | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const pronta = !!dados
  useEffect(() => { if (pronta && !matchMedia('(min-width: 60rem)').matches) titulo.current?.focus() }, [pronta])
  if (erro) return <p className="nota mau" role="alert">{erro}</p>
  if (dados === undefined) return <p className="vazio" role="status">A carregar a ficha</p>
  if (dados === null) return <p className="vazio">Este cliente não existe ou não está disponível para si.</p>
  const { cliente: x } = dados
  const minha = equipa.some((p) => p.id === x.responsavel_id)
  return (
    <article className="crm-ficha">
      <button type="button" className="bt simples crm-voltar" onClick={voltar}>Voltar à lista</button>
      <header className="crm-cab">
        <div><h2 ref={titulo} tabIndex={-1}>{x.nome}</h2><p className="crm-meta">NIF {x.nif}, {x.setor || 'sem setor'}, {x.localidade || 'sem localidade'}. Acompanhado por {x.responsavel}.</p></div>
        <div className="crm-acoes">{minha && <button type="button" className="bt" onClick={() => setEditar(true)}>Editar dados</button>}<button type="button" className="bt" onClick={() => editarOportunidade({ cliente_id: x.id })}>Nova oportunidade</button></div>
      </header>
      <div className="crm-ficha-grelha">
        <div>
          <section>
            <h3>Oportunidades</h3>
            {dados.oportunidades.length ? <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Oportunidades do cliente"><table className="tabela"><thead><tr><th>Negócio</th><th>Etapa</th><th className="num">Valor</th></tr></thead><tbody>{dados.oportunidades.map((o) => (
              <tr key={o.id}><td><button type="button" className="crm-titulo" onClick={() => editarOportunidade(o)}>{o.titulo}</button><div className="crm-meta">{o.fechada_em ? `Fechada em ${data(o.fechada_em)}` : `Fecho previsto ${data(o.fecho_previsto)}`}</div></td><td><span className={`etiqueta ${o.etapa === 'ganha' ? 'bom' : o.etapa === 'perdida' ? 'mau' : 'info'}`}>{nomeEtapa(o.etapa)}</span></td><td className="num">{euros(o.valor, 0)}</td></tr>
            ))}</tbody></table></div> : <p className="crm-meta">Sem oportunidades visíveis para {eu.nome}.</p>}
          </section>
          <Historico ficha={dados} />
        </div>
        <div>
          <section>
            <div className="crm-cab"><h3>Contactos</h3><button type="button" className="bt simples" onClick={() => setContacto({})}>Adicionar contacto</button></div>
            {dados.contactos.length ? <ul className="crm-contactos">{dados.contactos.map((k) => <li key={k.id}><div><strong>{k.nome}</strong><p className="crm-meta">{k.cargo}</p><p>{k.telefone}</p><p>{k.email}</p></div><button type="button" className="bt simples" aria-label={`Editar ${k.nome}`} onClick={() => setContacto(k)}>Editar</button></li>)}</ul> : <p className="crm-meta">Ainda sem contactos.</p>}
          </section>
          <FormCondicoes key={JSON.stringify(dados.condicoes)} clienteId={x.id} condicoes={dados.condicoes} />
        </div>
      </div>
      <Janela titulo="Editar cliente" aberta={editar} fechar={() => setEditar(false)}><FormCliente inicial={x} fechar={() => setEditar(false)} /></Janela>
      <Janela titulo={contacto?.id ? 'Editar contacto' : 'Novo contacto'} aberta={!!contacto} fechar={() => setContacto(null)}>{contacto && <FormContacto clienteId={x.id} inicial={contacto} fechar={() => setContacto(null)} />}</Janela>
    </article>
  )
}

function Historico({ ficha }: { ficha: Ficha }) {
  const { gravar } = useCrm()
  const [tipo, setTipo] = useState<TipoAtividade>('chamada')
  const [resumo, setResumo] = useState('')
  const [negocio, setNegocio] = useState(0)
  const abertas = ficha.oportunidades.filter((o) => !o.fechada_em)
  const registar = async () => { if (await gravar((tx) => c.registarAtividade(tx, { cliente_id: ficha.cliente.id, oportunidade_id: negocio || null, tipo, resumo }), 'Contacto registado no histórico.')) setResumo('') }
  return (
    <section>
      <h3>Histórico</h3>
      <form className="crm-atividade" onSubmit={(e) => { e.preventDefault(); void registar() }}>
        <label className="campo"><span className="so-leitor">Tipo</span><select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAtividade)}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="campo"><span className="so-leitor">Negócio relacionado</span><select value={negocio} onChange={(e) => setNegocio(Number(e.target.value))}><option value={0}>Cliente em geral</option>{abertas.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}</select></label>
        <label className="campo crm-resumo"><span className="so-leitor">O que aconteceu</span><input required minLength={3} maxLength={1000} value={resumo} onChange={(e) => setResumo(e.target.value)} placeholder="O que aconteceu" /></label>
        <button type="submit" className="bt">Registar</button>
      </form>
      {ficha.atividades.length ? <ol className="crm-linha-tempo">{ficha.atividades.map((a) => <li key={a.id}><p><strong>{TIPOS[a.tipo]}.</strong> {a.resumo}</p><p className="crm-meta">{data(a.quando)}, {a.autor}{a.oportunidade && `, ${a.oportunidade}`}</p></li>)}</ol> : <p className="crm-meta">Sem contactos registados.</p>}
    </section>
  )
}

function FormCondicoes({ clienteId, condicoes }: { clienteId: number; condicoes: Condicoes }) {
  const { gravar, eu } = useCrm()
  const [d, setD] = useState(condicoes)
  const pode = eu.perfil === 'direcao'
  if (!pode) return (
    <section><h3>Condições comerciais</h3>
      <dl className="crm-dados"><dt>Prazo de pagamento</dt><dd>{condicoes.prazo_pagamento ? `${condicoes.prazo_pagamento} dias` : 'Pronto pagamento'}</dd><dt>Desconto máximo</dt><dd>{numero(condicoes.desconto_maximo, condicoes.desconto_maximo % 1 ? 1 : 0)}%</dd><dt>Limite de crédito</dt><dd>{euros(condicoes.limite_credito, 0)}</dd></dl>
      <p className="crm-meta">Só a direção pode alterar.</p>
    </section>
  )
  return (
    <section><h3>Condições comerciais</h3>
      <form className="crm-form" onSubmit={(e) => { e.preventDefault(); void gravar((tx) => c.guardarCondicoes(tx, clienteId, d), 'Condições guardadas.') }}>
        <label className="campo">Prazo de pagamento<select value={d.prazo_pagamento} onChange={(e) => setD({ ...d, prazo_pagamento: Number(e.target.value) })}>{[0, 15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n ? `${n} dias` : 'Pronto pagamento'}</option>)}</select></label>
        <div className="crm-duas">
          <label className="campo">Desconto máximo, em %<input type="number" required min="0" max="40" step="0.5" value={d.desconto_maximo} onChange={(e) => setD({ ...d, desconto_maximo: e.target.valueAsNumber })} /></label>
          <label className="campo">Limite de crédito, em euros<input type="number" required min="0" max="9999999" step="100" value={d.limite_credito} onChange={(e) => setD({ ...d, limite_credito: e.target.valueAsNumber })} /></label>
        </div>
        <button type="submit" className="bt" disabled={JSON.stringify(d) === JSON.stringify(condicoes)}>Guardar condições</button>
      </form>
    </section>
  )
}

function FormContacto({ clienteId, inicial, fechar }: { clienteId: number; inicial: Partial<Contacto>; fechar: () => void }) {
  const { gravar } = useCrm()
  const [d, setD] = useState({ nome: inicial.nome ?? '', cargo: inicial.cargo ?? '', email: inicial.email ?? '', telefone: inicial.telefone ?? '' })
  const mudar = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  return (
    <form className="crm-form" onSubmit={async (e) => { e.preventDefault(); if (await gravar((tx) => c.guardarContacto(tx, clienteId, { ...d, id: inicial.id }), 'Contacto guardado.')) fechar() }}>
      <label className="campo">Nome<input required minLength={2} maxLength={120} value={d.nome} onChange={(e) => mudar({ nome: e.target.value })} /></label>
      <label className="campo">Cargo<input maxLength={80} value={d.cargo} onChange={(e) => mudar({ cargo: e.target.value })} /></label>
      <div className="crm-duas"><label className="campo">E-mail<input type="email" maxLength={160} value={d.email} onChange={(e) => mudar({ email: e.target.value })} /></label><label className="campo">Telefone<input type="tel" maxLength={30} value={d.telefone} onChange={(e) => mudar({ telefone: e.target.value })} /></label></div>
      <div className="crm-botoes">
        {inicial.id && <button type="button" className="bt perigo" onClick={async () => { if (await gravar((tx) => c.eliminarContacto(tx, inicial.id!), 'Contacto eliminado.')) fechar() }}>Eliminar</button>}
        <button type="button" className="bt fim" onClick={fechar}>Cancelar</button><button type="submit" className="bt principal">Guardar</button>
      </div>
    </form>
  )
}
