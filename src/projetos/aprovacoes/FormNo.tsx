import { CATEGORIAS, DEPARTAMENTOS, FUNCOES, NOME_SAIDA, saidasDe, seguinte, tituloNo, TIPOS, type Desenho, type Funcao, type No, type Saida } from './modelo'

const TODAS = Object.entries(FUNCOES) as [Funcao, string][]
interface Props { no: No; desenho: Desenho; mudar: (n: No) => void; ligar: (saida: Saida, para: string) => void; eliminar: () => void }

/** Propriedades de um passo. É o mesmo formulário ao lado do desenho e na lista, por isso tudo se faz sem arrastar. */
export function FormNo({ no, desenho, mudar, ligar, eliminar }: Props) {
  const destinos = desenho.nos.filter((n) => n.id !== no.id && n.tipo !== 'inicio')
  const nome = (n: No) => `${tituloNo(n)}${desenho.nos.some((m) => m.id !== n.id && tituloNo(m) === tituloNo(n)) ? ` (${n.id})` : ''}`
  return (
    <div className="apr-form">
      {no.tipo === 'aprovacao' && <label className="campo">Quem aprova<select value={no.funcao} onChange={(e) => mudar({ ...no, funcao: e.target.value as Funcao })}>{TODAS.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>}
      {no.tipo === 'paralelo' && <>
        <fieldset className="apr-opcoes"><legend>Quem aprova</legend>{TODAS.map(([id, n]) => <label key={id}><input type="checkbox" checked={no.funcoes.includes(id)} onChange={(e) => mudar({ ...no, funcoes: TODAS.map(([f]) => f).filter((f) => (f === id ? e.target.checked : no.funcoes.includes(f))) })} />{n}</label>)}</fieldset>
        <label className="campo">Para avançar<select value={no.regra} onChange={(e) => mudar({ ...no, regra: e.target.value as 'todos' | 'qualquer' })}><option value="todos">Todos têm de aprovar</option><option value="qualquer">Basta um aprovar</option></select></label>
      </>}
      {(no.tipo === 'aprovacao' || no.tipo === 'paralelo') && <div className="apr-duas apr-estreitas">
        <label className="campo">Prazo, em dias úteis<input type="number" min="1" max="60" step="1" value={no.prazo || ''} onChange={(e) => mudar({ ...no, prazo: Number(e.target.value) })} /></label>
        <label className="campo">Substituto<select value={no.substituto} onChange={(e) => mudar({ ...no, substituto: e.target.value as Funcao | '' })}><option value="">Nenhum</option>{TODAS.filter(([id]) => id !== 'superior').map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
      </div>}
      {no.tipo === 'condicao' && <div className="apr-duas apr-estreitas">
        <label className="campo">Comparar<select value={no.campo} onChange={(e) => { const campo = e.target.value as typeof no.campo; mudar({ ...no, campo, valor: campo === 'valor' ? '1000' : campo === 'departamento' ? DEPARTAMENTOS[0] : CATEGORIAS[0] }) }}><option value="valor">Valor</option><option value="departamento">Departamento</option><option value="categoria">Categoria</option></select></label>
        {no.campo === 'valor' ? <label className="campo">Acima de, em euros<input type="number" min="0" step="any" value={no.valor} onChange={(e) => mudar({ ...no, valor: e.target.value })} /></label>
          : <label className="campo">É igual a<select value={no.valor} onChange={(e) => mudar({ ...no, valor: e.target.value })}>{(no.campo === 'departamento' ? DEPARTAMENTOS : CATEGORIAS).map((v) => <option key={v}>{v}</option>)}</select></label>}
      </div>}
      {no.tipo === 'notificacao' && <label className="campo">Quem é avisado<select value={no.para} onChange={(e) => mudar({ ...no, para: e.target.value as Funcao | 'requerente' })}><option value="requerente">Quem pediu</option>{TODAS.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>}
      {saidasDe(no).length > 0 && <div className={saidasDe(no).length > 1 ? 'apr-duas apr-estreitas' : ''}>{saidasDe(no).map((s) => <label key={s} className="campo">{NOME_SAIDA[s]}<select value={seguinte(desenho, no.id, s) ?? ''} onChange={(e) => ligar(s, e.target.value)}><option value="">Sem ligação</option>{destinos.map((n) => <option key={n.id} value={n.id}>{nome(n)}</option>)}</select></label>)}</div>}
      {no.tipo === 'inicio' || no.tipo === 'fim' ? <p className="apr-meta">{no.tipo === 'inicio' ? 'Todos os pedidos começam aqui.' : 'Um pedido que chega aqui fica aprovado.'}</p> : null}
      {no.tipo !== 'inicio' && <button type="button" className="bt perigo" onClick={eliminar} aria-label={`Eliminar ${TIPOS[no.tipo]}: ${tituloNo(no)}`}>Eliminar passo</button>}
    </div>
  )
}
