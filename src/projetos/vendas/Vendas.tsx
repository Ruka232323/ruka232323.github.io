import { useCallback, useEffect, useMemo, useState } from 'react'
import { Separadores } from '../../comum/ui'
import { ContextoVendas, type Contexto } from './contexto'
import { Dinamica } from './Dinamica'
import { iniciar, type Motor, type Progresso } from './motor'
import { porLoja } from './nucleo/consultas'
import { acertarPeriodo, alternar, DIMENSOES, escreverEndereco, lerEndereco, mesLongo, nomeDe, periodos, semFiltros, todosOsMeses, type Dimensao, type Estado, type Medida, type Vista } from './nucleo/estado'
import { Painel } from './Painel'
import { Sql } from './Sql'
import { Variacao } from './Variacao'

const NOMES: Record<Dimensao, string> = { loja: 'Loja', categoria: 'Categoria', produto: 'Produto', vendedor: 'Vendedor', mes: 'Mês' }
const VISTAS: { id: Vista; nome: string }[] = [{ id: 'painel', nome: 'Painel' }, { id: 'variacao', nome: 'O que explica a variação' }, { id: 'tabela', nome: 'Tabela dinâmica' }, { id: 'sql', nome: 'SQL' }]

function Barra({ estado, mudar }: { estado: Estado; mudar: (e: Estado) => void }) {
  const preset = periodos.find((p) => p.de === estado.de && p.ate === estado.ate)?.id ?? 'outro'
  const filtros = DIMENSOES.flatMap((d) => estado.filtros[d].map((id) => ({ d, id })))
  const meses = todosOsMeses.map((m) => <option key={m} value={m}>{mesLongo(m)}</option>)
  return (
    <div className="app-barra vendas-barra">
      <label className="vendas-campo">Período
        <select className="entrada" value={preset} onChange={(e) => { const p = periodos.find((x) => x.id === e.target.value); if (p) mudar({ ...estado, de: p.de, ate: p.ate }) }}>
          {periodos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          {preset === 'outro' && <option value="outro">Personalizado</option>}
        </select>
      </label>
      <label className="vendas-campo">De<select className="entrada" value={estado.de} onChange={(e) => mudar({ ...estado, ...acertarPeriodo(e.target.value, estado.ate, 'de') })}>{meses}</select></label>
      <label className="vendas-campo">Até<select className="entrada" value={estado.ate} onChange={(e) => mudar({ ...estado, ...acertarPeriodo(estado.de, e.target.value, 'ate') })}>{meses}</select></label>
      <div className="vendas-alterna fim" role="group" aria-label="Valor analisado">
        {(['vendas', 'margem'] as Medida[]).map((m) => <button key={m} type="button" aria-pressed={estado.medida === m} onClick={() => mudar({ ...estado, medida: m })}>{m === 'vendas' ? 'Vendas' : 'Margem'}</button>)}
      </div>
      {filtros.length > 0 && (
        <div className="vendas-filtros" role="group" aria-label="Filtros ativos">
          {filtros.map(({ d, id }) => <button key={d + id} type="button" onClick={() => mudar(alternar(estado, d, id))} aria-label={`Retirar filtro ${NOMES[d]}: ${nomeDe(d, id)}`}><span>{NOMES[d]}: <strong>{nomeDe(d, id)}</strong></span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" /></svg></button>)}
          <button type="button" className="limpar" onClick={() => mudar({ ...estado, filtros: semFiltros() })}>Limpar filtros</button>
        </div>
      )}
    </div>
  )
}

export function Vendas() {
  const [estado, setEstado] = useState<Estado>(() => lerEndereco(location.search))
  const [motor, setMotor] = useState<Motor | null>(null)
  const [progresso, setProgresso] = useState<Progresso>({ fase: 'A preparar', feito: 0 })
  const [erro, setErro] = useState('')
  const poupar = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true
  const [aceite, setAceite] = useState(!poupar)
  const [sql, setSql] = useState('')

  const carregar = useCallback(() => {
    setErro('')
    iniciar(setProgresso).then(setMotor, (e: unknown) => setErro(e instanceof Error ? e.message : String(e)))
  }, [])
  useEffect(() => { if (aceite) carregar() }, [aceite, carregar])
  useEffect(() => {
    const voltar = () => setEstado(lerEndereco(location.search))
    addEventListener('popstate', voltar)
    return () => removeEventListener('popstate', voltar)
  }, [])
  const mudar = useCallback((e: Estado) => {
    setEstado(e)
    history.pushState(null, '', `${location.pathname}${escreverEndereco(e)}${location.hash}`)
  }, [])
  const contexto = useMemo<Contexto | null>(() => motor && {
    motor, estado, mudar,
    alternar: (d, id) => mudar(alternar(estado, d, id)),
    verSql: (s) => { setSql(s); mudar({ ...estado, vista: 'sql' }) },
  }, [motor, estado, mudar])

  if (!contexto) return (
    <div className="app vendas-carregar">
      {erro ? (
        <div role="alert"><h2>Não foi possível abrir a análise</h2><p>{erro} Verifique a ligação à internet. É preciso um navegador atualizado.</p><button type="button" className="bt principal" onClick={carregar}>Tentar de novo</button></div>
      ) : !aceite ? (
        <div><h2>Poupança de dados ligada</h2><p>A análise precisa de descarregar cerca de 8 MB.</p><button type="button" className="bt principal" onClick={() => setAceite(true)}>Carregar a análise</button></div>
      ) : (
        <div>
          <h2>A preparar 505 mil linhas de venda</h2>
          <p role="status">{progresso.fase}</p>
          <div className="progresso" role="progressbar" aria-label="Carregamento" aria-valuenow={Math.round(progresso.feito * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progresso.feito * 100}%` }} /></div>
          <p>A base de dados corre no seu navegador. São cerca de 8 MB de transferência na primeira visita.</p>
        </div>
      )}
    </div>
  )
  return (
    <ContextoVendas value={contexto}>
      <div className="app vendas">
        <Separadores rotulo="Vistas da análise" itens={VISTAS} atual={estado.vista} mudar={(vista) => mudar({ ...estado, vista })}>
          <Barra estado={estado} mudar={mudar} />
          <div className="app-corpo">
            {estado.vista === 'painel' && <Painel />}
            {estado.vista === 'variacao' && <Variacao />}
            {estado.vista === 'tabela' && <Dinamica />}
            {estado.vista === 'sql' && <Sql texto={sql || porLoja(estado)} setTexto={setSql} />}
          </div>
        </Separadores>
      </div>
    </ContextoVendas>
  )
}
