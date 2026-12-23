import { useState } from 'react'
import { Janela, euros, numero } from '../../comum/ui'
import { CORES } from './Mapa'
import { VELOCIDADES, melhorPosicao, motivos, plano, type Matriz, type Paragem, type Plano } from './simulacao'
import { duracao, horas, type Carrinha, type Entrega, type Problema, type Rotas } from './tipos'

export const Cor = ({ v }: { v: number }) => <i className="rotas-cor" style={{ background: CORES[v % 5] }} aria-hidden="true" />

export function Folga({ p }: { p: Paragem }) {
  if (p.folga < 0) return <span className="etiqueta mau">{duracao(p.folga)} tarde</span>
  return p.folga < 15 ? <span className="etiqueta atencao">{duracao(p.folga)}</span> : <>{duracao(p.folga)}</>
}

export function Lista({ pr, pl, rotas, m, destaque, destacar, mover }: { pr: Problema; pl: Plano; rotas: Rotas; m: Matriz; destaque: number | null; destacar: (v: number | null) => void; mover: (i: number) => void }) {
  return (
    <div className="rotas-lista" role="region" aria-label="Paragens por carrinha" tabIndex={0}>
      {pl.porColocar.length > 0 && (
        <section className="rotas-fora">
          <h3>Por colocar ({pl.porColocar.length})</h3>
          <ul>{pl.porColocar.map((i) => <li key={i}><details><summary><b>{pr.entregas[i]!.localidade}</b>, {pr.entregas[i]!.peso} kg, {horas(pr.entregas[i]!.abre)} às {horas(pr.entregas[i]!.fecha)}</summary><ul>{motivos(pr, m, rotas, i).map((t) => <li key={t}>{t}</li>)}</ul><button type="button" className="bt simples" onClick={() => mover(i)}>Colocar à mão<span className="so-leitor">: {pr.entregas[i]!.localidade}</span></button></details></li>)}</ul>
        </section>
      )}
      {pl.percursos.map((p) => {
        const c = pr.carrinhas[p.carrinha]!
        return (
          <section key={p.carrinha}>
            <button type="button" className="rotas-carrinha" aria-pressed={destaque === p.carrinha} onClick={() => destacar(destaque === p.carrinha ? null : p.carrinha)}>
              <Cor v={p.carrinha} /><b>{c.nome}</b>
              <span>{p.paragens.length ? <>{horas(p.partida)} às {horas(p.regresso)}, {numero(p.km)} km, {numero(p.carga)}/{numero(c.capacidade)} kg</> : 'Sem entregas'}</span>
            </button>
            {p.problemas.length > 0 && <ul className="rotas-problemas">{p.problemas.map((t) => <li key={t}>{t}</li>)}</ul>}
            {p.paragens.length > 0 && (
              <table className="tabela">
                <thead><tr><th scope="col"><span className="so-leitor">Paragem</span></th><th scope="col">Entrega</th><th scope="col" className="num">Chegada</th><th scope="col" className="num">Folga</th><th scope="col"><span className="so-leitor">Ação</span></th></tr></thead>
                <tbody>
                  {p.paragens.map((s, k) => {
                    const e = pr.entregas[s.entrega]!
                    return <tr key={s.entrega}><td className="num">{k + 1}</td><th scope="row">{e.localidade} <small>{e.destinatario}{pr.fixas[e.id] !== undefined && ', presa'}</small></th><td className="num">{horas(s.chegada)}{s.pausa > 0 && <small>pausa {duracao(s.pausa)}</small>}{s.espera > 0 && <small>espera {duracao(s.espera)}</small>}</td><td className="num"><Folga p={s} /></td><td><button type="button" className="bt simples" onClick={() => mover(s.entrega)}>Mover<span className="so-leitor"> {e.localidade}</span></button></td></tr>
                  })}
                </tbody>
              </table>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** Dia de cada carrinha em proporção do tempo. A lista tem os mesmos valores em texto. */
export function LinhaDoTempo({ pr, pl, destaque }: { pr: Problema; pl: Plano; destaque: number | null }) {
  const de = Math.floor(Math.min(...pr.carrinhas.map((c) => c.inicio), ...pl.percursos.map((p) => p.partida)) / 60) * 60
  const ate = Math.ceil(Math.max(...pr.carrinhas.map((c) => c.fim), ...pl.percursos.map((p) => p.regresso)) / 60) * 60
  const x = (t: number) => `${((t - de) / (ate - de)) * 100}%`
  const larg = (a: number, b: number) => `${((b - a) / (ate - de)) * 100}%`
  const marcos = Array.from({ length: (ate - de) / 60 + 1 }, (_, k) => de + k * 60)
  return (
    <figure className="rotas-tempo">
      <figcaption>Dia de cada carrinha <span><i className="rotas-am viagem" />viagem</span><span><i className="rotas-am descarga" />descarga</span><span><i className="rotas-am espera" />espera</span><span><i className="rotas-am pausa" />pausa</span></figcaption>
      <div className="rotas-tempo-caixa" role="region" aria-label="Linha de tempo por carrinha" tabIndex={0}>
        <div className="rotas-tempo-corpo">
          <div className="rotas-eixo" aria-hidden="true">{marcos.map((t) => <span key={t} style={{ left: x(t) }}>{t / 60}h</span>)}</div>
          {pl.percursos.map((p) => {
            const c = pr.carrinhas[p.carrinha]!
            return (
              <div key={p.carrinha} className={`rotas-faixa${destaque !== null && destaque !== p.carrinha ? ' apagada' : ''}`}>
                <b>{c.nome}</b>
                <div role="img" aria-label={p.paragens.length ? `${c.nome}: sai às ${horas(p.partida)}, ${p.paragens.length} paragens, regressa às ${horas(p.regresso)}` : `${c.nome}: sem entregas`} style={{ '--cor': CORES[p.carrinha % 5] } as React.CSSProperties}>
                  {marcos.map((t) => <i key={t} className="marco" style={{ left: x(t) }} />)}
                  {p.paragens.length > 0 && <i className="viagem" style={{ left: x(p.partida), width: larg(p.partida, p.regresso) }} />}
                  {p.paragens.map((s, k) => {
                    const e = pr.entregas[s.entrega]!
                    return [
                      s.pausa > 0 && <i key={`p${k}`} className="pausa" title={`Pausa às ${horas(s.chegada)}`} style={{ left: x(s.chegada), width: larg(0, s.pausa) }} />,
                      s.espera > 0 && <i key={`e${k}`} className="espera" title={`Espera de ${duracao(s.espera)} até às ${horas(s.inicio)}`} style={{ left: x(s.inicio - s.espera), width: larg(0, s.espera) }} />,
                      <i key={k} className={`descarga${s.folga < 0 ? ' tarde' : ''}`} title={`${k + 1}. ${e.localidade}: descarga das ${horas(s.inicio)} às ${horas(s.saida)}. Aceita das ${horas(e.abre)} às ${horas(e.fecha)}`} style={{ left: x(s.inicio), width: larg(s.inicio, s.saida) }}>{k + 1}</i>,
                    ]
                  })}
                  <i className="fim" style={{ left: x(c.fim) }} title={`Fim do horário: ${horas(c.fim)}`} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </figure>
  )
}

export function Mover({ pr, pl, rotas, m, i, aplicar, prender, bloqueado }: { pr: Problema; pl: Plano; rotas: Rotas; m: Matriz; i: number; aplicar: (r: Rotas, texto: string) => void; prender: (sim: boolean) => void; bloqueado: boolean }) {
  const e = pr.entregas[i]!
  const atual = rotas.findIndex((r) => r.includes(i)), k = atual < 0 ? -1 : rotas[atual]!.indexOf(i)
  const sem = rotas.map((r) => r.filter((x) => x !== i))
  const opcoes = pr.carrinhas.map((c, v) => {
    if (v === atual) return { c, v, rotas, p: pl.percursos[v]!, km: 0, min: 0, custo: 0 }
    const novas = sem.with(v, melhorPosicao(pr, m, sem[v]!, v, i).rota), q = plano(pr, m, novas)
    return { c, v, rotas: novas, p: q.percursos[v]!, km: q.km - pl.km, min: q.minutos - pl.minutos, custo: q.custo - pl.custo }
  })
  const sinal = (v: number, f: (x: number) => string) => (Math.abs(v) < 0.05 ? 'sem diferença' : `${v > 0 ? '+' : '−'}${f(Math.abs(v))}`)
  const trocar = (d: number) => { const r = [...rotas[atual]!]; [r[k], r[k + d]] = [r[k + d]!, r[k]!]; aplicar(rotas.with(atual, r), `${e.localidade} passou para a paragem ${k + d + 1}.`) }
  return (
    <div className="rotas-mover">
      <p>{e.destinatario}. {e.peso} kg, {e.descarga} min de descarga, recebe das {horas(e.abre)} às {horas(e.fecha)}.</p>
      <ul className="rotas-opcoes" aria-label="Efeito em cada carrinha">
        {opcoes.map((o) => (
          <li key={o.v} className={o.v === atual ? 'atual' : ''}>
            <div>
              <Cor v={o.v} /><b>{o.c.nome}</b>
              <p>{o.v === atual ? `Atual, paragem ${k + 1} de ${rotas[atual]!.length}` : `${sinal(o.km, (x) => `${numero(x, 1)} km`)}, ${sinal(o.min, duracao)}, ${sinal(o.custo, (x) => euros(x))}`}</p>
              {o.p.problemas.length > 0 && <small>{o.p.problemas.join('; ')}</small>}
            </div>
            {o.v !== atual && <button type="button" className="bt" disabled={bloqueado} onClick={() => aplicar(o.rotas, `${e.localidade} passou para a ${o.c.nome}: ${sinal(o.km, (x) => `${numero(x, 1)} km`)}, ${sinal(o.custo, (x) => euros(x))}.`)}>Mover<span className="so-leitor"> para a {o.c.nome}</span></button>}
          </li>
        ))}
      </ul>
      {atual >= 0 && (
        <div className="rotas-acoes">
          <button type="button" className="bt" disabled={bloqueado || k === 0} onClick={() => trocar(-1)}>Fazer antes</button>
          <button type="button" className="bt" disabled={bloqueado || k === rotas[atual]!.length - 1} onClick={() => trocar(1)}>Fazer depois</button>
          <button type="button" className="bt" disabled={bloqueado} onClick={() => aplicar(sem, `${e.localidade} ficou por colocar.`)}>Retirar do plano</button>
        </div>
      )}
      {atual >= 0 && <label className="rotas-visto"><input type="checkbox" disabled={bloqueado} checked={pr.fixas[e.id] !== undefined} onChange={(x) => prender(x.target.checked)} /> Prender a esta carrinha quando otimizar</label>}
    </div>
  )
}

export function Entregas({ pr, rotas, mudar, bloqueado }: { pr: Problema; rotas: Rotas; mudar: (i: number, x: Partial<Entrega>) => void; bloqueado: boolean }) {
  const [filtro, setFiltro] = useState('')
  const [aberta, setAberta] = useState<number | null>(null)
  const limpo = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const e = aberta === null ? undefined : pr.entregas[aberta]
  const vistas = pr.entregas.map((x, i) => ({ x, i })).filter(({ x }) => limpo(`${x.id} ${x.destinatario} ${x.localidade}`).includes(limpo(filtro)))
  const paraHoras = (v: string) => { const [h, min] = v.split(':').map(Number); return (h ?? 0) * 60 + (min ?? 0) }
  return (
    <>
      <label className="campo rotas-filtro">Procurar entrega<input type="search" value={filtro} onChange={(x) => setFiltro(x.target.value)} /></label>
      <div className="tabela-caixa rotas-alta" role="region" aria-label="Entregas" tabIndex={0}>
        <table className="tabela">
          <thead><tr><th scope="col">Id</th><th scope="col">Destinatário</th><th scope="col">Localidade</th><th scope="col" className="num">Peso</th><th scope="col" className="num">Descarga</th><th scope="col">Horário</th><th scope="col">Carrinha</th><th scope="col"><span className="so-leitor">Ação</span></th></tr></thead>
          <tbody>
            {vistas.map(({ x, i }) => { const v = rotas.findIndex((r) => r.includes(i)); return <tr key={x.id}><td>{x.id}</td><td>{x.destinatario}</td><th scope="row">{x.localidade}</th><td className="num">{x.peso} kg</td><td className="num">{x.descarga} min</td><td>{horas(x.abre)} às {horas(x.fecha)}</td><td>{v < 0 ? <span className="etiqueta atencao">Por colocar</span> : <><Cor v={v} />{pr.carrinhas[v]!.nome}</>}</td><td><button type="button" className="bt simples" onClick={() => setAberta(i)}>Editar<span className="so-leitor"> {x.localidade}</span></button></td></tr> })}
          </tbody>
        </table>
        {!vistas.length && <p className="vazio">Nenhuma entrega corresponde à procura.</p>}
      </div>
      <Janela titulo={e ? `Entrega ${e.id}, ${e.localidade}` : 'Entrega'} aberta={!!e} fechar={() => setAberta(null)}>
        {e && aberta !== null && (
          <fieldset className="rotas-campos" disabled={bloqueado}>
            <legend className="so-leitor">Dados da entrega</legend>
            <label className="campo">Peso (kg)<input type="number" min={1} max={20000} value={e.peso} onChange={(x) => mudar(aberta, { peso: Math.min(20000, Math.max(1, x.target.valueAsNumber || 1)) })} /></label>
            <label className="campo">Descarga (minutos)<input type="number" min={0} max={480} value={e.descarga} onChange={(x) => mudar(aberta, { descarga: Math.min(480, Math.max(0, x.target.valueAsNumber || 0)) })} /></label>
            <label className="campo">Aceita de<input type="time" value={horas(e.abre)} onChange={(x) => x.target.value && mudar(aberta, { abre: Math.min(paraHoras(x.target.value), e.fecha) })} /></label>
            <label className="campo">Aceita até<input type="time" value={horas(e.fecha)} onChange={(x) => x.target.value && mudar(aberta, { fecha: Math.max(paraHoras(x.target.value), e.abre) })} /></label>
          </fieldset>
        )}
      </Janela>
    </>
  )
}

export interface Versao { nome: string; explicacao: string; rotas: Rotas }
export function Comparar({ pr, m, versoes, atual, abrir, bloqueado }: { pr: Problema; m: Matriz; versoes: Versao[]; atual: Rotas; abrir: (v: Versao) => void; bloqueado: boolean }) {
  const cols = [...versoes.map((v) => ({ ...v, p: plano(pr, m, v.rotas) })), { nome: 'Plano atual', explicacao: '', rotas: atual, p: plano(pr, m, atual) }]
  const linhas: [string, (p: Plano) => number, (v: number) => string][] = [
    ['Distância estimada', (p) => p.km, (v) => `${numero(v)} km`],
    ['Horas de motorista', (p) => p.minutos, duracao],
    ['Entregas fora de horário', (p) => p.foraDeHorario, (v) => numero(v)],
    ['Entregas por colocar', (p) => p.porColocar.length, (v) => numero(v)],
    ['Carrinhas com excesso de carga', (p) => p.percursos.filter((x) => x.carga > pr.carrinhas[x.carrinha]!.capacidade).length, (v) => numero(v)],
    ['Regressos depois do horário', (p) => p.percursos.filter((x) => x.regresso > pr.carrinhas[x.carrinha]!.fim).length, (v) => numero(v)],
    ['Custo estimado', (p) => p.custo, (v) => euros(v)],
  ]
  return (
    <>
      <div className="tabela-caixa" role="region" aria-label="Comparação de planos" tabIndex={0}>
        <table className="tabela">
          <thead><tr><th scope="col">Indicador</th>{cols.map((c) => <th scope="col" className="num" key={c.nome}>{c.nome}</th>)}</tr></thead>
          <tbody>
            {linhas.map(([nome, f, texto]) => <tr key={nome}><th scope="row">{nome}</th>{cols.map((c) => <td className="num" key={c.nome}>{texto(f(c.p))}</td>)}</tr>)}
            <tr><th scope="row">Ver no mapa</th>{cols.map((c, k) => <td className="num" key={c.nome}>{k < versoes.length ? <button type="button" className="bt" disabled={bloqueado} onClick={() => abrir(versoes[k]!)}>Abrir<span className="so-leitor"> {c.nome}</span></button> : 'Em uso'}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <dl className="rotas-explica">{versoes.map((v) => <div key={v.nome}><dt>{v.nome}</dt><dd>{v.explicacao}</dd></div>)}</dl>
    </>
  )
}

export function Frota({ pr, mudar, bloqueado }: { pr: Problema; mudar: (f: (p: Problema) => Problema) => void; bloqueado: boolean }) {
  const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : min))
  const carrinha = (v: number, x: Partial<Carrinha>) => mudar((p) => ({ ...p, carrinhas: p.carrinhas.map((c, k) => (k === v ? { ...c, ...x } : c)) }))
  const quantas = (n: number) => mudar((p) => ({ ...p, carrinhas: Array.from({ length: n }, (_, k) => p.carrinhas[k] ?? { ...p.carrinhas.at(-1)!, nome: `Carrinha ${k + 1}` }), fixas: Object.fromEntries(Object.entries(p.fixas).filter(([, v]) => v < n)) }))
  const parametro = (x: Partial<Problema['parametros']>) => mudar((p) => ({ ...p, parametros: { ...p.parametros, ...x } }))
  const opcoes = (de: number, ate: number) => Array.from({ length: (ate - de) / 30 + 1 }, (_, k) => de + k * 30)
  const P = pr.parametros
  return (
    <fieldset className="rotas-frota" disabled={bloqueado}>
      <legend className="so-leitor">Carrinhas e custos</legend>
      <section>
        <label className="campo rotas-curto">Número de carrinhas<select value={pr.carrinhas.length} onChange={(e) => quantas(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
        <div className="tabela-caixa" role="region" aria-label="Carrinhas" tabIndex={0}>
          <table className="tabela">
            <thead><tr><th scope="col">Carrinha</th><th scope="col">Capacidade (kg)</th><th scope="col">Início</th><th scope="col">Fim</th></tr></thead>
            <tbody>
              {pr.carrinhas.map((c, v) => (
                <tr key={c.nome}><th scope="row"><Cor v={v} />{c.nome}</th>
                  <td><input className="entrada" type="number" min={50} max={20000} step={50} aria-label={`Capacidade da ${c.nome}`} value={c.capacidade} onChange={(e) => carrinha(v, { capacidade: limitar(e.target.valueAsNumber, 0, 20000) })} /></td>
                  <td><select className="entrada" aria-label={`Início da ${c.nome}`} value={c.inicio} onChange={(e) => carrinha(v, { inicio: Number(e.target.value) })}>{opcoes(360, 660).map((t) => <option key={t} value={t}>{horas(t)}</option>)}</select></td>
                  <td><select className="entrada" aria-label={`Fim da ${c.nome}`} value={c.fim} onChange={(e) => carrinha(v, { fim: Number(e.target.value) })}>{opcoes(720, 1260).map((t) => <option key={t} value={t}>{horas(t)}</option>)}</select></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h3>Custos e pausa</h3>
        <div className="rotas-campos">
          <label className="campo">Custo por km (€)<input type="number" min={0} max={10} step={0.05} value={P.custoKm} onChange={(e) => parametro({ custoKm: limitar(e.target.valueAsNumber, 0, 10) })} /></label>
          <label className="campo">Custo por hora (€)<input type="number" min={0} max={100} step={0.5} value={P.custoHora} onChange={(e) => parametro({ custoHora: limitar(e.target.valueAsNumber, 0, 100) })} /></label>
          <label className="campo">Pausa (minutos)<input type="number" min={0} max={120} step={15} value={P.pausa} onChange={(e) => parametro({ pausa: limitar(e.target.valueAsNumber, 0, 120) })} /><small>Antes de completar 5 horas seguidas.</small></label>
          <label className="campo">Fator de estrada<input type="number" min={1} max={2} step={0.05} value={P.fatorEstrada} onChange={(e) => parametro({ fatorEstrada: limitar(e.target.valueAsNumber, 1, 2) })} /><small>1,3 é a linha reta mais 30%.</small></label>
        </div>
        <p className="nota">Os tempos usam {VELOCIDADES.map((v) => v.kmh).join(', ').replace(/, (\d+)$/, ' e $1')} km/h: os primeiros 5 km de cada viagem são os mais lentos, os 20 seguintes contam como estrada nacional e o resto como via rápida. São estimativas, sem trânsito.</p>
      </section>
    </fieldset>
  )
}

/** Só aparece na impressão: uma página por carrinha. */
export function Folhas({ pr, pl, dia, so }: { pr: Problema; pl: Plano; dia: string; so: number | null }) {
  return (
    <div className="rotas-folhas" aria-hidden="true">
      {pl.percursos.filter((p) => p.paragens.length && (so === null || so === p.carrinha)).map((p) => (
        <section key={p.carrinha}>
          <h2>{pr.carrinhas[p.carrinha]!.nome}: folha do motorista</h2>
          <p>{dia}. Sai do {pr.armazem.nome} às {horas(p.partida)} e regressa às {horas(p.regresso)}. {p.paragens.length} paragens, {numero(p.carga)} kg, cerca de {numero(p.km)} km.</p>
          <table>
            <thead><tr><th>N.º</th><th>Chegada</th><th>Aceita</th><th>Destinatário</th><th>Localidade</th><th>Peso</th><th>Recebido por</th></tr></thead>
            <tbody>{p.paragens.map((s, k) => { const e = pr.entregas[s.entrega]!; return <tr key={e.id}><td>{k + 1}</td><td>{horas(s.chegada)}{s.pausa > 0 && `, pausa até às ${horas(s.chegada + s.pausa)}`}</td><td>{horas(e.abre)} às {horas(e.fecha)}</td><td>{e.destinatario} ({e.id})</td><td>{e.localidade}</td><td>{e.peso} kg</td><td className="assina" /></tr> })}</tbody>
          </table>
          <p>Horas previstas a partir de distâncias estimadas, sem trânsito.</p>
        </section>
      ))}
    </div>
  )
}
