import { useState } from 'react'
import { data, euros } from '../../comum/ui'
import * as c from './consultas'
import { useConsulta, useCrm } from './contexto'
import { nomeEtapa, type Mudanca } from './modelo'

const TABELAS: Record<string, string> = { oportunidades: 'Oportunidade', clientes: 'Cliente', condicoes: 'Condições', contactos: 'Contacto' }
const CAMPOS: Record<string, string> = {
  titulo: 'Negócio', valor: 'Valor', etapa: 'Etapa', probabilidade: 'Probabilidade', fecho_previsto: 'Fecho previsto', responsavel_id: 'Responsável', motivo_perda: 'Motivo da perda', cliente_id: 'Cliente',
  nome: 'Nome', nif: 'NIF', setor: 'Setor', localidade: 'Localidade', prazo_pagamento: 'Prazo de pagamento', desconto_maximo: 'Desconto máximo', limite_credito: 'Limite de crédito', cargo: 'Cargo', email: 'E-mail', telefone: 'Telefone',
}
const hora = (d: Date) => `${data(d)} ${d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`

export function descrever(m: Mudanca, nomes: Map<number, string>): string {
  if (m.operacao === 'INSERT') return 'Criado'
  if (m.operacao === 'DELETE') return 'Eliminado'
  const valor = (campo: string, v: unknown) => {
    if (v === null || v === '') return 'vazio'
    if (campo === 'etapa') return nomeEtapa(String(v))
    if (campo === 'valor' || campo === 'limite_credito') return euros(Number(v), 0)
    if (campo === 'responsavel_id') return nomes.get(Number(v)) ?? `n.º ${v}`
    if (campo === 'cliente_id') return `n.º ${v}`
    if (campo === 'fecho_previsto') return data(String(v))
    if (campo === 'prazo_pagamento') return `${v} dias`
    if (campo === 'probabilidade' || campo === 'desconto_maximo') return `${Number(v)}%`
    return String(v)
  }
  const mudou = Object.keys(CAMPOS).filter((k) => m.depois && k in m.depois && JSON.stringify(m.antes?.[k]) !== JSON.stringify(m.depois[k]))
  return mudou.map((k) => `${CAMPOS[k]}: de ${valor(k, m.antes![k])} para ${valor(k, m.depois![k])}`).join('; ') || 'Sem diferenças'
}
const useNomes = () => new Map(useCrm().equipa.map((p) => [p.id, p.nome]))

export function ListaDeMudancas({ tabela, linha }: { tabela: string; linha: number }) {
  const { dados } = useConsulta((tx) => c.mudancas(tx, { tabela, linha }, 20), [tabela, linha])
  const nomes = useNomes()
  if (!dados) return <p>A carregar</p>
  if (!dados.length) return <p className="crm-meta">Ainda não houve alterações.</p>
  return <ol className="crm-linha-tempo">{dados.map((m) => <li key={m.id}><p>{descrever(m, nomes)}</p><p className="crm-meta">{m.autor}, {hora(m.quando)}</p></li>)}</ol>
}

export function Registo() {
  const [tabela, setTabela] = useState('')
  const { dados, erro } = useConsulta((tx) => c.mudancas(tx, { tabela: tabela || undefined }), [tabela])
  const nomes = useNomes()
  return (
    <>
      <div className="crm-filtros">
        <label className="campo"><span className="so-leitor">Tipo de registo</span><select value={tabela} onChange={(e) => setTabela(e.target.value)}><option value="">Todas as alterações</option>{Object.entries(TABELAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <p className="crm-dica">Escrito pela própria base de dados em cada alteração. Ninguém o pode editar ou apagar a partir do programa.</p>
      </div>
      {erro && <p className="nota mau" role="alert">{erro}</p>}
      {!dados ? <p className="vazio" role="status">A carregar o registo</p> : !dados.length ? <p className="vazio">Ainda não há alterações deste tipo.</p> : (
        <div className="tabela-caixa crm-alta" tabIndex={0} role="region" aria-label="Registo de alterações">
          <table className="tabela">
            <thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Alteração</th></tr></thead>
            <tbody>{dados.map((m) => <tr key={m.id}><td className="crm-data">{hora(m.quando)}</td><td>{m.autor}</td><td>{m.alvo || `n.º ${m.linha_id}`}<div className="crm-meta">{TABELAS[m.tabela] ?? m.tabela}</div></td><td>{descrever(m, nomes)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  )
}
