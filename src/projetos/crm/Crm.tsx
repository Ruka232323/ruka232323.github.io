import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Janela, Separadores } from '../../comum/ui'
import { comoUtilizador, repor, type Base, type Sessao, type Transacao } from './base'
import { Clientes } from './Clientes'
import * as c from './consultas'
import { Contexto, hojeISO, type Crm as Ctx } from './contexto'
import { FormOportunidade } from './FormOportunidade'
import { Funil } from './Funil'
import { ligar } from './ligacao'
import { migracoes } from './migracoes'
import { PERFIS, type Oportunidade, type Perfil, type Utilizador } from './modelo'
import { Previsao } from './Previsao'
import { Registo } from './Registo'
import { Seguranca } from './Seguranca'
import './crm.css'

type Aba = 'funil' | 'clientes' | 'previsao' | 'registo' | 'seguranca'
const ABAS: { id: Aba; nome: string }[] = [{ id: 'funil', nome: 'Funil' }, { id: 'clientes', nome: 'Clientes' }, { id: 'previsao', nome: 'Previsão' }, { id: 'registo', nome: 'Registo de alterações' }, { id: 'seguranca', nome: 'Segurança' }]
const ALCANCE: Record<Perfil, string> = { direcao: 'Vê toda a empresa e altera condições comerciais.', chefe: 'Vê as oportunidades da sua equipa.', comercial: 'Vê apenas as suas oportunidades.' }
const CHAVE = 'crm.utilizador'
const lembrado = () => { try { return Number(localStorage.getItem(CHAVE)) } catch { return 0 } }
const lembrar = (id: number) => { try { localStorage.setItem(CHAVE, String(id)) } catch { /* sem armazenamento, começa sempre no primeiro */ } }

export function Crm() {
  const [db, setDb] = useState<Base | null>(null)
  const [pessoas, setPessoas] = useState<Utilizador[]>([])
  const [erro, setErro] = useState('')
  const [temporaria, setTemporaria] = useState(false)
  const iniciado = useRef(false)
  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    ligar().then(async (l) => {
      setPessoas(await c.utilizadores(l.db))
      setTemporaria(l.temporaria)
      setDb(l.db)
    }).catch((e) => setErro(c.frase(e)))
  }, [])
  if (erro) return <div className="app"><div className="app-corpo"><div className="nota mau" role="alert"><p>{erro}</p><p><button type="button" className="bt" onClick={() => location.reload()}>Tentar de novo</button></p></div></div></div>
  if (!db) return (
    <div className="app crm-espera" role="status">
      <div><strong>A preparar a base de dados</strong><p>Na primeira visita, o PostgreSQL é instalado neste navegador (cerca de 6 MB). Pode demorar alguns segundos.</p><div className="progresso crm-indeterminado"><i /></div></div>
    </div>
  )
  return <Aplicacao db={db} pessoas={pessoas} temporaria={temporaria} />
}

function Aplicacao({ db, pessoas, temporaria }: { db: Base; pessoas: Utilizador[]; temporaria: boolean }) {
  const [quem, setQuem] = useState(() => (pessoas.find((p) => p.id === lembrado()) ?? pessoas[0]!).id)
  const [revisao, setRevisao] = useState(0)
  const [aba, setAba] = useState<Aba>('funil')
  const [equipa, setEquipa] = useState<Ctx['equipa']>([])
  const [aviso, setAviso] = useState<{ texto: string; mau?: boolean; anular?: () => void } | null>(null)
  const [editar, setEditar] = useState<Partial<Oportunidade> | null>(null)
  const [cliente, setCliente] = useState<number | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [aRepor, setARepor] = useState(false)
  const eu = pessoas.find((p) => p.id === quem)!
  const sessao = useMemo<Sessao>(() => ({ empresaId: eu.empresa_id, utilizadorId: eu.id }), [eu])
  const correr = useCallback(<T,>(fn: (tx: Transacao) => Promise<T>) => comoUtilizador(db, sessao, fn), [db, sessao])
  const gravar = useCallback<Ctx['gravar']>(async (fn, sucesso, anular) => {
    try {
      await correr(fn)
      setAviso({ texto: sucesso, anular })
      return true
    } catch (e) {
      setAviso({ texto: c.frase(e), mau: true })
      return false
    } finally { setRevisao((n) => n + 1) }
  }, [correr])
  useEffect(() => {
    let vivo = true
    void correr(c.equipa).then((e) => { if (vivo) setEquipa(e) })
    return () => { vivo = false }
  }, [correr])

  const ctx = useMemo<Ctx>(() => ({ db, eu, sessao, hoje: hojeISO(), equipa, revisao, correr, gravar }), [db, eu, sessao, equipa, revisao, correr, gravar])
  const empresas = [...new Map(pessoas.map((p) => [p.empresa_id, p.empresa]))]
  const mudarPessoa = (id: number) => { setQuem(id); lembrar(id); setAviso(null); setCliente(null); setEditar(null); setEquipa([]) }
  const reporDados = async () => {
    setARepor(true)
    try { await repor(db, migracoes, new Date()); setAviso({ texto: 'Dados de exemplo repostos.' }) } catch (e) { setAviso({ texto: c.frase(e), mau: true }) }
    setARepor(false); setConfirmar(false); setCliente(null); setRevisao((n) => n + 1)
  }
  return (
    <Contexto value={ctx}>
      <div className="app crm">
        <div className="app-barra">
          <label className="crm-quem">Está a usar como
            <select className="entrada" value={quem} onChange={(e) => mudarPessoa(Number(e.target.value))}>
              {empresas.map(([id, nome]) => <optgroup key={id} label={nome}>{pessoas.filter((p) => p.empresa_id === id).map((p) => <option key={p.id} value={p.id}>{p.nome}, {PERFIS[p.perfil]}</option>)}</optgroup>)}
            </select>
          </label>
          <p className="crm-alcance"><strong>{eu.empresa}</strong><span>{ALCANCE[eu.perfil]}</span></p>
          <div className="fim crm-acoes">
            <button type="button" className="bt simples" onClick={() => setConfirmar(true)}>Repor dados</button>
            <button type="button" className="bt principal" onClick={() => setEditar({})}>Nova oportunidade</button>
          </div>
        </div>
        {temporaria && <p className="nota atencao">Este navegador não permite guardar dados. As alterações perdem-se ao fechar a página.</p>}
        <div className="crm-aviso" role={aviso?.mau ? 'alert' : 'status'}>
          {aviso && <p className={`nota ${aviso.mau ? 'mau' : 'bom'}`}><span>{aviso.texto}</span>{aviso.anular && <button type="button" className="bt simples" onClick={aviso.anular}>Anular</button>}<button type="button" className="bt simples" onClick={() => setAviso(null)}>Fechar aviso</button></p>}
        </div>
        <Separadores rotulo="Áreas do CRM" itens={ABAS} atual={aba} mudar={setAba}>
          {/* A chave descarta o ecrã inteiro ao mudar de pessoa: nada do utilizador anterior fica visível. */}
          <div className="app-corpo" key={quem}>
            {aba === 'funil' && <Funil editar={setEditar} />}
            {aba === 'clientes' && <Clientes escolhido={cliente} escolher={setCliente} editarOportunidade={setEditar} />}
            {aba === 'previsao' && <Previsao />}
            {aba === 'registo' && <Registo />}
            {aba === 'seguranca' && <Seguranca />}
          </div>
        </Separadores>
        <Janela titulo={editar?.id ? 'Oportunidade' : 'Nova oportunidade'} aberta={!!editar} fechar={() => setEditar(null)}>
          {editar && <FormOportunidade inicial={editar} fechar={() => setEditar(null)} verCliente={(id) => { setEditar(null); setCliente(id); setAba('clientes') }} />}
        </Janela>
        <Janela titulo="Repor os dados de exemplo" aberta={confirmar} fechar={() => setConfirmar(false)}>
          <p>As alterações que fez são eliminadas deste navegador e as três empresas voltam ao estado inicial.</p>
          <div className="crm-botoes"><button type="button" className="bt" onClick={() => setConfirmar(false)}>Cancelar</button><button type="button" className="bt perigo" disabled={aRepor} onClick={() => void reporDados()}>{aRepor ? 'A repor' : 'Repor dados'}</button></div>
        </Janela>
      </div>
    </Contexto>
  )
}
