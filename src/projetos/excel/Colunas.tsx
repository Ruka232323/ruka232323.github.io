import { numero } from '../../comum/ui'
import type { Plano } from './nucleo/limpar'
import { NOME_TIPO, TIPOS, type TipoColuna } from './nucleo/tipos'
import type { Aberto, Analise } from './protocolo'

export function Colunas({ aberto, plano, analise, mudar, seguinte }: { aberto: Aberto; plano: Plano; analise: Analise; mudar: (p: Plano) => void; seguinte: () => void }) {
  return (
    <div className="excel-pilha">
      <p>Cada coluna foi reconhecida pelo cabeçalho e pelos valores. Corrija o tipo se estiver errado: é ele que decide as correções e a procura de duplicados.</p>
      <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Colunas do ficheiro">
        <table className="tabela">
          <thead><tr><th scope="col">Coluna</th><th scope="col">Tipo</th><th scope="col">Exemplos</th><th scope="col" className="num">Preenchida</th><th scope="col" className="num">Distintos</th><th scope="col">Problemas encontrados</th><th scope="col" className="num">Por confirmar</th></tr></thead>
          <tbody>{aberto.cabecalhos.map((h, c) => {
            const p = analise.perfis[c]!, r = aberto.reconhecidos[c]!
            return (
              <tr key={h}>
                <th scope="row">{h}</th>
                <td><select className="entrada excel-tipo" aria-label={`Tipo da coluna ${h}`} value={plano.tipos[c]} onChange={(e) => mudar({ ...plano, tipos: plano.tipos.with(c, e.target.value as TipoColuna), excecoes: plano.excecoes.filter((x) => !x.endsWith(`:${c}`)) })}>{TIPOS.map((t) => <option key={t} value={t}>{NOME_TIPO[t]}</option>)}</select><small>{plano.tipos[c] === r.tipo ? r.motivo : 'Escolhido por si'}</small></td>
                <td className="excel-exemplos">{p.amostra.map((a, i) => <span key={i}>{a}</span>)}</td>
                <td className="num">{numero((100 * p.preenchidas) / aberto.total)}%</td>
                <td className="num">{numero(p.distintas)}</td>
                <td>{p.problemas.length ? <ul className="excel-problemas">{p.problemas.map((x) => <li key={x.nome}><strong>{numero(x.n)}</strong> {x.nome}</li>)}</ul> : <span className="etiqueta bom">Sem problemas</span>}</td>
                <td className="num">{p.pendentes ? <span className="etiqueta atencao">{numero(p.pendentes)}</span> : '0'}</td>
              </tr>
            )
          })}</tbody>
        </table>
      </div>
      <div className="excel-fim"><button type="button" className="bt principal" onClick={seguinte}>Seguinte: correções</button></div>
    </div>
  )
}
