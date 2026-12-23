import { useState } from 'react'
import { Janela, euros, numero } from '../../comum/ui'
import { ACRESCIMO, avaliar, type Avaliacao } from './avaliacao'
import { CRITERIOS, DIAS, DIAS_CURTOS, FUNCOES, NOME_TURNO, SEMANA, TURNOS, type Contrato, type Criterio, type Escala, type Funcao, type Pessoa, type Problema, type Turno } from './tipos'
import { REGRAS, verificar, type Regra } from './verificador'

const FUNCAO: Record<Funcao, string> = { responsavel: 'Responsável', caixa: 'Caixa', atendimento: 'Atendimento' }
type Mudar = (f: (p: Problema) => Problema) => void

export function PorPessoa({ pr, av }: { pr: Problema; av: Avaliacao }) {
  return (
    <div className="tabela-caixa" role="region" aria-label="Resumo por pessoa" tabIndex={0}>
      <table className="tabela">
        <thead><tr><th scope="col">Pessoa</th><th scope="col" className="num">Contrato</th><th scope="col" className="num">Horas</th><th scope="col" className="num">Suplementares</th><th scope="col" className="num">Custo extra</th><th scope="col" className="num">Fechos</th><th scope="col" className="num">Dias de fim de semana</th><th scope="col" className="num">Pontos</th><th scope="col">O que não foi possível cumprir</th></tr></thead>
        <tbody>
          {pr.equipa.map((p) => {
            const r = av.pessoas.find((x) => x.id === p.id)!
            return <tr key={p.id}><th scope="row">{p.nome}</th><td className="num">{p.contrato} h</td><td className="num">{r.horas} h</td><td className="num">{r.extra} h</td><td className="num">{euros(r.custoExtra)}</td><td className="num">{r.fechos}</td><td className="num">{r.fimDeSemana}</td><td className="num">{r.pontos}</td><td>{r.quebras.join('; ') || (p.ausente.length === 7 ? 'Ausente toda a semana' : 'Tudo cumprido')}</td></tr>
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Necessidades({ pr, mudar, bloqueado }: { pr: Problema; mudar: Mudar; bloqueado: boolean }) {
  const editar = (d: number, t: Turno, f: Funcao, v: number) => mudar((p) => ({ ...p, necessidade: p.necessidade.map((x, i) => (i === d ? { ...x, [t]: { ...x[t], [f]: Math.min(9, Math.max(0, Math.trunc(v) || 0)) } } : x)) }))
  const copiar = () => mudar((p) => ({ ...p, necessidade: p.necessidade.map((x, i) => (i > 0 && i < 5 ? structuredClone(p.necessidade[0]!) : x)) }))
  return (
    <>
      <div className="escalas-linha"><p>Quantas pessoas são precisas em cada turno e função. Conta quem está presente em todo o período indicado.</p><button type="button" className="bt" disabled={bloqueado} onClick={copiar}>Copiar segunda para os dias úteis</button></div>
      <div className="tabela-caixa" role="region" aria-label="Necessidade por turno" tabIndex={0}>
        <table className="tabela escalas-necessidade">
          <thead><tr><th scope="col">Turno</th><th scope="col">Função</th>{SEMANA.map((d) => <th scope="col" key={d}>{DIAS_CURTOS[d]}</th>)}<th scope="col" className="num">Semana</th></tr></thead>
          <tbody>
            {TURNOS.flatMap((t) => FUNCOES.map((f, i) => (
              <tr key={t + f}>
                {i === 0 && <th scope="rowgroup" rowSpan={3}>{NOME_TURNO[t]}<small>{{ manha: '8h às 12h', tarde: '14h às 18h', fecho: '18h às 22h' }[t]}</small></th>}
                <th scope="row">{FUNCAO[f]}</th>
                {SEMANA.map((d) => <td key={d}><input className="entrada" type="number" min={0} max={9} disabled={bloqueado} aria-label={`${FUNCAO[f]}, ${NOME_TURNO[t].toLowerCase()} de ${DIAS[d]}`} value={pr.necessidade[d]![t][f]} onChange={(e) => editar(d, t, f, e.target.valueAsNumber)} /></td>)}
                <td className="num">{SEMANA.reduce<number>((s, d) => s + pr.necessidade[d]![t][f], 0)}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function Equipa({ pr, mudar, bloqueado, remover, adicionar }: { pr: Problema; mudar: Mudar; bloqueado: boolean; remover: (id: string) => void; adicionar: () => string }) {
  const [aberta, setAberta] = useState<string | null>(null)
  const pessoa = pr.equipa.find((p) => p.id === aberta)
  const editar = (x: Partial<Pessoa>) => mudar((p) => ({ ...p, equipa: p.equipa.map((q) => (q.id === aberta ? { ...q, ...x } : q)) }))
  const dias = (l: number[]) => (l.length === 7 ? 'Toda a semana' : l.map((d) => DIAS_CURTOS[d]).join(', ') || 'Nenhum')
  return (
    <>
      <div className="escalas-linha"><p>Contratos, funções, ausências e pedidos de cada pessoa.</p><button type="button" className="bt" disabled={bloqueado} onClick={() => setAberta(adicionar())}>Adicionar pessoa</button></div>
      <div className="tabela-caixa" role="region" aria-label="Equipa" tabIndex={0}>
        <table className="tabela">
          <thead><tr><th scope="col">Pessoa</th><th scope="col">Contrato</th><th scope="col">Funções</th><th scope="col">Prefere</th><th scope="col">Folga pedida</th><th scope="col">Férias ou baixa</th><th scope="col">Não pode</th><th scope="col"><span className="so-leitor">Ações</span></th></tr></thead>
          <tbody>
            {pr.equipa.map((p) => (
              <tr key={p.id}>
                <th scope="row">{p.nome}</th><td>{p.contrato} h</td><td>{[...p.competencias, 'atendimento' as const].map((f) => FUNCAO[f]).join(', ')}</td><td>{p.prefere ? NOME_TURNO[p.prefere] : 'Indiferente'}</td><td>{dias(p.folgaPedida)}</td><td>{dias(p.ausente)}</td>
                <td>{TURNOS.map((t) => [t, p.indisponivel.filter((i) => i.turno === t).map((i) => i.dia)] as const).filter((x) => x[1].length).map(([t, l]) => `${NOME_TURNO[t]}: ${dias(l)}`).join('; ') || 'Sem limites'}</td>
                <td><button type="button" className="bt simples" onClick={() => setAberta(p.id)} aria-label={`Editar ${p.nome}`}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Janela titulo={pessoa?.nome || 'Pessoa'} aberta={!!pessoa} fechar={() => setAberta(null)}>
        {pessoa && <Ficha p={pessoa} editar={editar} bloqueado={bloqueado} remover={() => { setAberta(null); remover(pessoa.id) }} />}
      </Janela>
    </>
  )
}

const alternar = (l: number[], d: number) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d].sort())

function Ficha({ p, editar, bloqueado, remover }: { p: Pessoa; editar: (x: Partial<Pessoa>) => void; bloqueado: boolean; remover: () => void }) {
  const linhas: { nome: string; tem: (d: number) => boolean; troca: (d: number) => void }[] = [
    { nome: 'Férias ou baixa', tem: (d) => p.ausente.includes(d), troca: (d) => editar({ ausente: alternar(p.ausente, d) }) },
    { nome: 'Pede folga', tem: (d) => p.folgaPedida.includes(d), troca: (d) => editar({ folgaPedida: alternar(p.folgaPedida, d) }) },
    ...TURNOS.map((t) => ({ nome: `Não pode: ${NOME_TURNO[t].toLowerCase()}`, tem: (d: number) => p.indisponivel.some((i) => i.dia === d && i.turno === t), troca: (d: number) => editar({ indisponivel: p.indisponivel.some((i) => i.dia === d && i.turno === t) ? p.indisponivel.filter((i) => i.dia !== d || i.turno !== t) : [...p.indisponivel, { dia: d, turno: t }] }) })),
  ]
  return (
    <fieldset className="escalas-ficha" disabled={bloqueado}>
      <legend className="so-leitor">Dados de {p.nome}</legend>
      <div className="escalas-campos">
        <label className="campo">Nome<input value={p.nome} maxLength={40} onChange={(e) => editar({ nome: e.target.value })} /></label>
        <label className="campo">Contrato<select value={p.contrato} onChange={(e) => editar({ contrato: Number(e.target.value) as Contrato })}>{[40, 30, 20].map((c) => <option key={c} value={c}>{c} horas por semana</option>)}</select></label>
        <label className="campo">Retribuição mensal (€)<input type="number" min={0} max={9999} value={p.mensal} onChange={(e) => editar({ mensal: Math.min(9999, Math.max(0, e.target.valueAsNumber || 0)) })} /></label>
        <label className="campo">Turno preferido<select value={p.prefere ?? ''} onChange={(e) => editar({ prefere: (e.target.value || null) as Turno | null })}><option value="">Indiferente</option>{TURNOS.map((t) => <option key={t} value={t}>{NOME_TURNO[t]}</option>)}</select></label>
      </div>
      <div className="escalas-vistos" role="group" aria-label="Funções">
        {(['responsavel', 'caixa'] as const).map((f) => <label key={f} className="escalas-visto"><input type="checkbox" checked={p.competencias.includes(f)} onChange={() => editar({ competencias: (['responsavel', 'caixa'] as const).filter((x) => (x === f) !== p.competencias.includes(x)) })} /> Pode ser {f === 'caixa' ? 'caixa' : 'responsável'}</label>)}
      </div>
      <div className="tabela-caixa" role="region" aria-label="Disponibilidade" tabIndex={0}>
        <table className="tabela escalas-disponibilidade">
          <thead><tr><th scope="col">Dia</th>{SEMANA.map((d) => <th scope="col" key={d}>{DIAS_CURTOS[d]}</th>)}</tr></thead>
          <tbody>{linhas.map((l) => <tr key={l.nome}><th scope="row">{l.nome}</th>{SEMANA.map((d) => <td key={d}><label><input type="checkbox" checked={l.tem(d)} onChange={() => l.troca(d)} aria-label={`${l.nome}, ${DIAS[d]}`} /></label></td>)}</tr>)}</tbody>
        </table>
      </div>
      <button type="button" className="bt perigo" onClick={remover}>Remover da equipa</button>
    </fieldset>
  )
}

export interface Versao { nome: string; escala: Escala }
export function Comparar({ pr, versoes, atual, guardar, repor, bloqueado }: { pr: Problema; versoes: Versao[]; atual: Escala; guardar: () => void; repor: (v: Versao) => void; bloqueado: boolean }) {
  const colunas = [...versoes, { nome: 'Escala atual', escala: atual }].map((v) => ({ ...v, a: avaliar(pr, v.escala), regras: verificar(pr, v.escala).length }))
  const linhas: [string, (c: (typeof colunas)[number]) => string][] = [
    ['Lugares por preencher', (c) => numero(c.a.faltas)],
    ['Regras não cumpridas', (c) => numero(c.regras)],
    ['Horas trabalhadas', (c) => `${numero(c.a.horas)} h`],
    ['Horas suplementares', (c) => `${numero(c.a.horasExtra)} h`],
    ['Custo das horas suplementares', (c) => euros(c.a.custoExtra)],
    ['Custo total da semana', (c) => euros(c.a.custoBase + c.a.custoExtra)],
    ...(Object.keys(CRITERIOS) as Criterio[]).map((k): (typeof linhas)[number] => [CRITERIOS[k].nome, (c) => numero(c.a.criterios[k].vezes)]),
    ['Pontos de penalização', (c) => numero(c.a.pontos)],
  ]
  return (
    <>
      <div className="escalas-linha"><p>Todas as versões são avaliadas com a equipa e a necessidade que estão agora no ecrã.</p><button type="button" className="bt" disabled={bloqueado || versoes.length >= 4} onClick={guardar}>Guardar escala atual</button></div>
      <div className="tabela-caixa" role="region" aria-label="Comparação de versões" tabIndex={0}>
        <table className="tabela">
          <thead><tr><th scope="col">Indicador</th>{colunas.map((c) => <th scope="col" className="num" key={c.nome}>{c.nome}</th>)}</tr></thead>
          <tbody>
            {linhas.map(([nome, f]) => <tr key={nome}><th scope="row">{nome}</th>{colunas.map((c) => <td className="num" key={c.nome}>{f(c)}</td>)}</tr>)}
            <tr><th scope="row">Usar esta versão</th>{colunas.map((c, i) => <td className="num" key={c.nome}>{i < versoes.length ? <button type="button" className="bt" disabled={bloqueado} onClick={() => repor(versoes[i]!)}>Abrir<span className="so-leitor"> {c.nome}</span></button> : 'Em uso'}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </>
  )
}

const PRIORIDADE = [[0, 'Ignorar'], [1, 'Normal'], [3, 'Alta']] as const
export function RegrasPainel({ pr, av, mudar, bloqueado }: { pr: Problema; av: Avaliacao; mudar: Mudar; bloqueado: boolean }) {
  return (
    <div className="escalas-duas">
      <section>
        <h2>Regras que nunca se quebram</h2>
        <ul className="escalas-regras">{(Object.keys(REGRAS) as Regra[]).filter((r) => (r !== 'suplementar' || !pr.regras.horasExtra) && (r !== 'mudanca-turno' || pr.regras.turnoSoMudaAposFolga)).map((r) => <li key={r}><b>{REGRAS[r].nome}</b><small>{REGRAS[r].base}</small></li>)}</ul>
        <div className="escalas-vistos">
          <label className="campo">Máximo de dias seguidos<select disabled={bloqueado} value={pr.regras.maxSeguidos} onChange={(e) => mudar((p) => ({ ...p, regras: { ...p.regras, maxSeguidos: Number(e.target.value) as 5 | 6 } }))}><option value={5}>5 dias</option><option value={6}>6 dias</option></select></label>
          <label className="escalas-visto"><input type="checkbox" disabled={bloqueado} checked={pr.regras.turnoSoMudaAposFolga} onChange={(e) => mudar((p) => ({ ...p, regras: { ...p.regras, turnoSoMudaAposFolga: e.target.checked } }))} /> A equipa trabalha em regime de turnos (só muda de turno depois da folga)</label>
          <label className="escalas-visto"><input type="checkbox" disabled={bloqueado} checked={pr.regras.horasExtra} onChange={(e) => mudar((p) => ({ ...p, regras: { ...p.regras, horasExtra: e.target.checked } }))} /> Permitir um dia de trabalho suplementar por pessoa, pago com mais {ACRESCIMO * 100}%</label>
        </div>
        <p className="nota">Regras gerais do Código do Trabalho. O contrato coletivo do setor pode prever outras; confirme antes de usar a escala.</p>
      </section>
      <section>
        <h2>Prioridades quando não dá para cumprir tudo</h2>
        <div className="tabela-caixa" role="region" aria-label="Prioridades" tabIndex={0}>
          <table className="tabela">
            <thead><tr><th scope="col">Critério</th><th scope="col">Prioridade</th><th scope="col" className="num">Pontos</th><th scope="col" className="num">Nesta escala</th></tr></thead>
            <tbody>{(Object.keys(CRITERIOS) as Criterio[]).map((c) => <tr key={c}><th scope="row">{CRITERIOS[c].nome}</th><td><select className="entrada" disabled={bloqueado} aria-label={`Prioridade: ${CRITERIOS[c].nome}`} value={pr.pesos[c]} onChange={(e) => mudar((p) => ({ ...p, pesos: { ...p.pesos, [c]: Number(e.target.value) } }))}>{PRIORIDADE.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></td><td className="num">{CRITERIOS[c].pontos * pr.pesos[c]} {CRITERIOS[c].unidade}</td><td className="num">{av.criterios[c].vezes} x, {av.criterios[c].pontos} pontos</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
