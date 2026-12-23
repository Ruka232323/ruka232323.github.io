import { useState } from 'react'
import { data, Janela } from '../../comum/ui'
import type { Acoes } from './Aprovacoes'
import * as arq from './arquivo'
import { diaISO, maisDias } from './calendario'
import { FUNCOES } from './modelo'
import { nomeDe } from './texto'

export function Pessoas({ arquivo, fazer, repor }: Acoes & { repor: () => void }) {
  const { org, relogio } = arquivo
  const [marcar, setMarcar] = useState<string | null>(null)
  const hoje = diaISO(new Date(relogio))
  return (
    <>
      <div className="apr-cab"><p className="apr-meta">Durante uma ausência, as decisões passam para a pessoa indicada. Se um prazo termina sem resposta, sobem para o superior.</p><button type="button" className="bt" onClick={repor}>Repor dados de exemplo</button></div>
      <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Pessoas e ausências">
        <table className="tabela">
          <thead><tr><th>Pessoa</th><th>Função nas aprovações</th><th>Superior</th><th className="num">À espera</th><th>Ausências</th><th><span className="so-leitor">Ações</span></th></tr></thead>
          <tbody>{org.pessoas.map((p) => (
            <tr key={p.id}>
              <th scope="row">{p.nome}<div className="apr-meta">{p.cargo}, {p.departamento}</div></th>
              <td>{p.funcao ? FUNCOES[p.funcao] : org.pessoas.some((x) => x.superior === p.id) ? 'Superior da equipa' : 'Só faz pedidos'}</td>
              <td>{p.superior ? nomeDe(org, p.superior) : 'Nenhum'}</td>
              <td className="num">{arq.aEsperaDe(arquivo, p.id)}</td>
              <td>{org.ausencias.filter((a) => a.pessoa === p.id && a.ate >= hoje).map((a) => (
                <div key={a.de} className="apr-ausencia"><span>{data(a.de)} a {data(a.ate)}, decide {nomeDe(org, a.delegado)} {a.de <= hoje && <span className="etiqueta atencao">Ausente hoje</span>}</span><button type="button" className="bt simples" aria-label={`Retirar ausência de ${p.nome}`} onClick={() => fazer((x) => arq.mudarAusencias(x, x.org.ausencias.filter((y) => !(y.pessoa === a.pessoa && y.de === a.de))), 'Ausência retirada. As decisões já passadas mantêm-se.')}>Retirar</button></div>
              ))}</td>
              <td className="num"><button type="button" className="bt" aria-label={`Marcar ausência de ${p.nome}`} onClick={() => setMarcar(p.id)}>Marcar ausência</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Janela titulo={`Ausência de ${nomeDe(org, marcar)}`} aberta={!!marcar} fechar={() => setMarcar(null)}>{marcar && <FormAusencia pessoa={marcar} arquivo={arquivo} fechar={() => setMarcar(null)} fazer={fazer} />}</Janela>
    </>
  )
}
function FormAusencia({ pessoa, arquivo, fazer, fechar }: Pick<Acoes, 'arquivo' | 'fazer'> & { pessoa: string; fechar: () => void }) {
  const hoje = new Date(arquivo.relogio)
  const outros = arquivo.org.pessoas.filter((p) => p.id !== pessoa)
  const [d, setD] = useState({ de: diaISO(hoje), ate: diaISO(maisDias(hoje, 4)), delegado: arquivo.org.pessoas.find((p) => p.id === pessoa)?.superior ?? outros[0]!.id })
  const [erro, setErro] = useState('')
  return (
    <form className="apr-form" onSubmit={(e) => { e.preventDefault(); const r = fazer((a) => arq.mudarAusencias(a, [...a.org.ausencias, { pessoa, ...d }]), 'Ausência marcada.'); if (r) setErro(r); else fechar() }}>
      <div className="apr-duas"><label className="campo">De<input type="date" required min={diaISO(hoje)} value={d.de} onChange={(e) => setD({ ...d, de: e.target.value })} /></label><label className="campo">Até<input type="date" required min={d.de} value={d.ate} onChange={(e) => setD({ ...d, ate: e.target.value })} /></label></div>
      <label className="campo">Quem decide entretanto<select value={d.delegado} onChange={(e) => setD({ ...d, delegado: e.target.value })}>{outros.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      {erro && <p className="nota mau" role="alert">{erro}</p>}
      <div className="apr-botoes"><button type="button" className="bt" onClick={fechar}>Cancelar</button><button type="submit" className="bt principal">Marcar</button></div>
    </form>
  )
}
