import { useState } from 'react'
import { data, euros, numero } from '../../comum/ui'
import { campanhas, componentes, nomeModelo, type Componente } from './catalogo'
import type { Dia } from './datas'
import { nomePeca } from './pedido'
import { versaoEm, versoes, type Regra } from './regras'

const efeitos: Record<Regra['efeito']['tipo'], string> = { recusar: 'Se falhar, não cobre', pedir: 'Se falhar, pede informação', limitar: 'Limita o valor pago', dispensar: 'Dispensa outras regras' }
export function RegrasVista({ hoje }: { hoje: Dia }) {
  const vigente = versaoEm(hoje)
  const [id, setId] = useState(vigente.id)
  const v = versoes.find((x) => x.id === id)!, outra = versoes.find((x) => x.id !== id)!
  const par = v.parametros
  const texto = (r: Regra) => ({
    submissao: `Até ${par.diasSubmissao} dias úteis depois da entrada na oficina`, fotografias: `Mínimo de ${par.fotosMinimas}`,
    reincidencia: 'A partir da terceira avaria igual, exige relatório técnico', campanha: 'Paga sem olhar a prazo, quilómetros ou revisões',
    'peca-substituida': `Peça nova com ${par.garantiaPecaMeses} meses de garantia própria`, desgaste: `Primeiros ${par.desgasteMeses} meses e ${numero(par.desgasteKm)} km`,
    revisoes: `Motor e transmissão. Tolerância de ${numero(par.toleranciaKm)} km ou ${par.toleranciaDias} dias`, 'tempo-padrao': `${euros(par.precoHora)} por hora, até ao tempo da tabela`,
    consumiveis: `Até ${euros(par.tetoConsumiveis)} por linha`, quadro: '17 caracteres e algarismo de controlo quando é obrigatório', prazo: 'Ver a tabela de prazos', quilometros: 'Ver a tabela de prazos',
    ligacao: 'Mão de obra e consumíveis seguem a peça', 'preco-tabela': 'Até ao preço de tabela da peça',
  } as Record<string, string>)[r.id] ?? ''
  return (
    <div className="gar-grelha">
      <div className="gar-largo gar-versao">
        <label className="campo">Versão das condições<select value={id} onChange={(e) => setId(e.target.value)}>{versoes.toReversed().map((x) => <option key={x.id} value={x.id}>{x.id}{x.id === vigente.id ? ' (em vigor)' : ' (anterior)'}</option>)}</select></label>
        <p>{v.resumo} Cada pedido usa a versão que estava em vigor no dia em que a mota entrou na oficina.</p>
      </div>
      <section><h3>Regras</h3><table className="tabela"><thead><tr><th scope="col">Regra</th><th scope="col">Efeito</th></tr></thead><tbody>{v.regras.map((r) => <tr key={r.id}><th scope="row">{r.titulo}<small>{texto(r)}</small></th><td>{efeitos[r.efeito.tipo]}</td></tr>)}</tbody></table></section>
      <section><h3>Prazos por componente</h3>
        <table className="tabela"><thead><tr><th scope="col">Componente</th><th scope="col" className="num">Meses</th><th scope="col" className="num">Quilómetros</th></tr></thead>
          <tbody>{(Object.keys(componentes) as Componente[]).map((c) => { const a = v.prazos[c], b = outra.prazos[c]; return <tr key={c}><th scope="row" className="gar-maiuscula">{componentes[c]}{(a.meses !== b.meses || a.km !== b.km) && <small>Na versão {outra.id}: {b.meses} meses{b.km ? `, ${numero(b.km)} km` : ''}</small>}</th><td className="num">{a.meses}</td><td className="num">{a.km ? numero(a.km) : 'Sem limite'}</td></tr> })}</tbody></table>
        <h3 className="gar-topo">Campanhas de recolha</h3>
        <table className="tabela"><thead><tr><th scope="col">Campanha</th><th scope="col">Abrange</th></tr></thead><tbody>{campanhas.map((c) => <tr key={c.id}><th scope="row">{c.id}<small>{c.titulo}</small></th><td>{nomeModelo(c.modelo)}, séries {c.serieDe} a {c.serieAte}<small>{nomePeca(c.ref)}, desde {data(c.desde)}</small></td></tr>)}</tbody></table>
      </section>
    </div>
  )
}
