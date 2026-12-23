import { useEffect, useState } from 'react'
import { descarregar, numero } from '../../comum/ui'
import { pedir } from './cliente'
import { XLSX } from './Ficheiro'
import type { Plano } from './nucleo/limpar'
import type { Decisoes } from './nucleo/resultado'
import { mostrar, type TipoColuna } from './nucleo/tipos'
import type { Aberto, Analise, Previa } from './protocolo'

const REJEITAVEIS: [TipoColuna, string][] = [['nif', 'NIF inválido'], ['telefone', 'telefone inválido'], ['email', 'e-mail inválido'], ['data', 'data não reconhecida']]

export function Descarregar({ aberto, plano, analise, decisoes, irDuplicados }: { aberto: Aberto; plano: Plano; analise: Analise; decisoes: Decisoes; irDuplicados: () => void }) {
  const [rejeitar, setRejeitar] = useState<TipoColuna[]>([])
  const [p, setP] = useState<Previa | null>(null)
  const [estado, setEstado] = useState<'' | 'corre' | 'certo' | 'errado'>('')
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    setEstado('')
    pedir({ tipo: 'previa', decisoes, opcoes: { rejeitar } }).then((x) => { if (vivo) setP(x) }, (e: Error) => { if (vivo) setErro(e.message) })
    return () => { vivo = false }
  }, [decisoes, rejeitar, analise])
  const gerar = async () => {
    setEstado('corre'); setErro('')
    try {
      const r = await pedir({ tipo: 'gerar', decisoes, opcoes: { rejeitar } })
      if (!r.verificado) { setEstado('errado'); return }
      descarregar(`${aberto.nome.replace(/\.[^.]+$/, '')}-limpo.xlsx`, r.bytes as BlobPart, XLSX)
      setEstado('certo')
    } catch (e) { setEstado(''); setErro((e as Error).message) }
  }
  const porDecidir = analise.grupos.filter((g) => !decisoes[g.id]).length
  if (!p) return erro ? <p className="nota mau" role="alert">{erro}</p> : <p className="vazio">A preparar o resultado.</p>
  return (
    <div className="excel-pilha">
      {porDecidir > 0 && <p className="nota atencao">Há {numero(porDecidir)} {porDecidir === 1 ? 'grupo' : 'grupos'} de possíveis duplicados por decidir. Se descarregar agora, essas fichas ficam todas na lista. <button type="button" className="excel-ligacao" onClick={irDuplicados}>Rever duplicados</button></p>}
      <dl className="indicadores">
        <div><dt>Folha "Dados limpos"</dt><dd>{numero(p.limpas)}<small>de {numero(aberto.total)} linhas</small></dd></div>
        <div><dt>Folha "Registo de alterações"</dt><dd>{numero(p.registo)}<small>célula, antes, depois e regra</small></dd></div>
        <div><dt>Folha "Rejeitados"</dt><dd>{numero(p.rejeitadas)}<small>{p.motivos.length ? p.motivos.map((m) => `${numero(m.n)} ${m.motivo === 'Duplicado' ? (m.n === 1 ? 'duplicado' : 'duplicados') : m.motivo.toLowerCase().replace('nif', 'NIF')}`).join(', ') : 'nenhuma linha'}</small></dd></div>
        <div><dt>Grupos juntos</dt><dd>{numero(p.juntos)}<small>por decisão sua</small></dd></div>
      </dl>
      <div className="excel-saida">
        <fieldset><legend>Mandar também para os rejeitados as linhas com</legend>
          {REJEITAVEIS.filter(([t]) => plano.tipos.includes(t)).map(([t, n]) => <label key={t}><input type="checkbox" checked={rejeitar.includes(t)} onChange={(e) => setRejeitar(e.target.checked ? [...rejeitar, t] : rejeitar.filter((x) => x !== t))} />{n}</label>)}
        </fieldset>
        <button type="button" className="bt principal" onClick={gerar} disabled={estado === 'corre'}>{estado === 'corre' ? 'A criar o ficheiro' : 'Descarregar Excel limpo'}</button>
      </div>
      <div role="status">
        {estado === 'certo' && <p className="nota bom">Ficheiro criado e verificado: foi aberto de novo e as três folhas têm as linhas esperadas.</p>}
        {estado === 'errado' && <p className="nota mau">O ficheiro criado não passou na verificação e não foi descarregado.</p>}
        {erro && <p className="nota mau">{erro}</p>}
      </div>
      <h2>Primeiras linhas do resultado</h2>
      <div className="tabela-caixa excel-lista" tabIndex={0} role="region" aria-label="Primeiras linhas do resultado">
        <table className="tabela excel-previa"><thead><tr>{aberto.cabecalhos.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{p.amostra.map((l) => <tr key={l.linha}>{l.valores.map((v, c) => <td key={c} className={`${p.tipos[c] === 'valor' ? 'num' : ''} ${l.porConfirmar.includes(c) ? 'excel-marcada' : ''}`} title={l.porConfirmar.includes(c) ? 'Por confirmar' : undefined}>{typeof v === 'number' && p.tipos[c] === 'valor' ? numero(v, 2) : mostrar(v)}</td>)}</tr>)}</tbody></table>
      </div>
    </div>
  )
}
