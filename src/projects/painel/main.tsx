import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { montar } from '../../lib/Casca'
import { useIdioma, type Txt } from '../../lib/i18n'
import { MOEDAS, cambio, cidades, condicao, marcas, previsao, type Cidade, type Leitura, type Moeda, type Ponto, type Previsao } from './dados'
import './painel.css'

const NOMES: Record<Moeda, Txt> = {
  USD: { pt: 'Dólar americano', en: 'US dollar' }, EUR: { pt: 'Euro', en: 'Euro' }, BRL: { pt: 'Real brasileiro', en: 'Brazilian real' },
  GBP: { pt: 'Libra esterlina', en: 'British pound' }, JPY: { pt: 'Iene japonês', en: 'Japanese yen' }, ARS: { pt: 'Peso argentino', en: 'Argentine peso' },
}
const dia = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`)

/** Consulta que cancela a anterior quando muda e permite tentar de novo. */
function useConsulta<T>(fazer: (s: AbortSignal) => Promise<Leitura<T>>) {
  const [estado, setEstado] = useState<{ leitura?: Leitura<T>; erro?: boolean; carregando: boolean }>({ carregando: true })
  const [vez, setVez] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    setEstado((e) => ({ leitura: e.leitura, carregando: true }))
    fazer(c.signal).then(
      (leitura) => { if (!c.signal.aborted) setEstado({ leitura, carregando: false }) },
      () => { if (!c.signal.aborted) setEstado({ erro: true, carregando: false }) },
    )
    return () => c.abort()
  }, [fazer, vez])
  return { ...estado, repetir: () => setVez((v) => v + 1) }
}

function Situacao({ erro, carregando, salvoEm, fonte, repetir }: { erro?: boolean; carregando: boolean; salvoEm?: string; fonte: string; repetir: () => void }) {
  const { t, local } = useIdioma()
  if (erro) return (
    <div role="alert" className="pn-aviso">
      <p>{t({ pt: `Sem resposta de ${fonte}, e não há leitura guardada neste navegador. Confira a conexão e tente de novo.`, en: `No answer from ${fonte}, and no saved reading in this browser. Check your connection and try again.` })}</p>
      <button type="button" className="botao" onClick={repetir}>{t({ pt: 'Tentar de novo', en: 'Try again' })}</button>
    </div>
  )
  if (salvoEm) return <p role="status" className="pn-aviso">{t({ pt: `Sem resposta de ${fonte}. Mostrando a leitura guardada em`, en: `No answer from ${fonte}. Showing the reading saved on` })} {new Date(salvoEm).toLocaleString(local)}.</p>
  return <p role="status" className="so-leitor">{carregando ? t({ pt: 'Carregando', en: 'Loading' }) : t({ pt: 'Dados atualizados', en: 'Data updated' })}</p>
}

function useLargura() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(240, e!.contentRect.width)))
    if (ref.current) o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  return [ref, w] as const
}

function Linha({ pontos, titulo, formato }: { pontos: Ponto[]; titulo: string; formato: (v: number) => string }) {
  const { t, local } = useIdioma()
  const [caixa, w] = useLargura()
  const [i, setI] = useState<number>()
  const h = 300
  const esq = 56
  const base = h - 30
  const valores = pontos.map((p) => p.valor)
  const ys = marcas(Math.min(...valores), Math.max(...valores))
  const t0 = dia(pontos[0]!.data).getTime()
  const t1 = dia(pontos.at(-1)!.data).getTime()
  const x = (p: Ponto) => esq + ((dia(p.data).getTime() - t0) / (t1 - t0 || 1)) * (w - esq - 14)
  const y = (v: number) => base - ((v - ys[0]!) / (ys.at(-1)! - ys[0]!)) * (base - 14)
  const d = pontos.map((p, k) => `${k ? 'L' : 'M'}${x(p).toFixed(1)},${y(p.valor).toFixed(1)}`).join('')
  const nx = Math.min(pontos.length, w < 480 ? 3 : 5)
  const xs = Array.from({ length: nx }, (_, k) => pontos[Math.round((k * (pontos.length - 1)) / (nx - 1 || 1))]!)
  const curto = (s: string) => dia(s).toLocaleDateString(local, { day: 'numeric', month: 'short' })
  const achar = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    let m = 0
    pontos.forEach((p, k) => { if (Math.abs(x(p) - px) < Math.abs(x(pontos[m]!) - px)) m = k })
    setI(m)
  }
  const teclas = (e: KeyboardEvent) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[e.key]
    if (!passo) return
    e.preventDefault()
    setI(Math.min(pontos.length - 1, Math.max(0, (i ?? pontos.length - 1) + passo)))
  }
  const sel = i === undefined ? undefined : pontos[Math.min(i, pontos.length - 1)]
  const fim = pontos.at(-1)!
  return (
    <figure className="pn-graf" ref={caixa}>
      <figcaption>{titulo}</figcaption>
      <svg width={w} height={h} role="img" tabIndex={0} aria-label={t({ pt: `${titulo}. Mínima ${formato(Math.min(...valores))}, máxima ${formato(Math.max(...valores))}. Use as setas para percorrer os dias.`, en: `${titulo}. Low ${formato(Math.min(...valores))}, high ${formato(Math.max(...valores))}. Use the arrow keys to step through days.` })}
        onPointerMove={achar} onPointerDown={achar} onPointerLeave={() => setI(undefined)} onKeyDown={teclas} onBlur={() => setI(undefined)}>
        {ys.map((v) => <g key={v}><line x1={esq} x2={w - 14} y1={y(v)} y2={y(v)} className="pn-grade" /><text x={esq - 8} y={y(v) + 4} textAnchor="end">{v.toLocaleString(local, { maximumSignificantDigits: 5 })}</text></g>)}
        {xs.map((p, k) => <text key={p.data} x={x(p)} y={h - 8} textAnchor={k === 0 ? 'start' : k === nx - 1 ? 'end' : 'middle'}>{curto(p.data)}</text>)}
        <path d={d} className="pn-linha" />
        {sel && <line x1={x(sel)} x2={x(sel)} y1={14} y2={base} className="pn-cruz" />}
        <circle cx={x(sel ?? fim)} cy={y((sel ?? fim).valor)} r={5} className="pn-ponto" />
      </svg>
      {sel && <div className="pn-dica" role="status" style={{ left: Math.min(w - 170, Math.max(0, x(sel) - 80)) }}><strong>{formato(sel.valor)}</strong> {dia(sel.data).toLocaleDateString(local, { dateStyle: 'medium' })}</div>}
    </figure>
  )
}

function Cambio() {
  const { t, local } = useIdioma()
  const [de, setDe] = useState<Moeda>('USD')
  const [para, setPara] = useState<Moeda>('BRL')
  const [dias, setDias] = useState(90)
  const [valor, setValor] = useState('100')
  const id = useId()
  const fazer = useCallback((s: AbortSignal) => cambio(de, para, dias, s).then((r) => ({ ...r, dados: { de, para, pontos: r.dados } })), [de, para, dias])
  const c = useConsulta(fazer)
  const d = c.leitura?.dados
  const ult = d?.pontos.at(-1)
  const var_ = d && ult ? (ult.valor / d.pontos[0]!.valor - 1) * 100 : 0
  const dinheiro = (v: number, m: Moeda, casas = 2) => v.toLocaleString(local, { style: 'currency', currency: m, minimumFractionDigits: casas, maximumFractionDigits: casas })
  const taxa = (v: number) => dinheiro(v, d?.para ?? para, v < 0.1 ? 6 : 4)
  const n = Number(valor.replace(',', '.'))
  const opcoes = (outra: Moeda) => MOEDAS.filter((m) => m !== outra).map((m) => <option key={m} value={m}>{t(NOMES[m])}</option>)
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{t({ pt: 'Câmbio', en: 'Exchange rates' })}</h2>
      <div className="pn-filtros">
        <label>{t({ pt: 'De', en: 'From' })}<select className="campo" value={de} onChange={(e) => setDe(e.target.value as Moeda)}>{opcoes(para)}</select></label>
        <button type="button" className="botao" onClick={() => { setDe(para); setPara(de) }}>{t({ pt: 'Inverter', en: 'Swap' })}</button>
        <label>{t({ pt: 'Para', en: 'To' })}<select className="campo" value={para} onChange={(e) => setPara(e.target.value as Moeda)}>{opcoes(de)}</select></label>
        <label>{t({ pt: 'Período', en: 'Period' })}<select className="campo" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          <option value={30}>{t({ pt: '30 dias', en: '30 days' })}</option><option value={90}>{t({ pt: '90 dias', en: '90 days' })}</option><option value={365}>{t({ pt: '1 ano', en: '1 year' })}</option>
        </select></label>
      </div>
      <Situacao {...c} salvoEm={c.leitura?.salvoEm} fonte="Frankfurter" />
      {d && ult ? (
        <div className={c.carregando ? 'pn-velho' : ''}>
          <p className="pn-taxa"><strong>{dinheiro(1, d.de, 0)} = {taxa(ult.valor)}</strong>
            <span>{Math.abs(var_) < 0.005 ? t({ pt: 'Sem variação', en: 'No change' }) : `${var_ > 0 ? t({ pt: 'Subiu', en: 'Up' }) : t({ pt: 'Caiu', en: 'Down' })} ${Math.abs(var_).toLocaleString(local, { maximumFractionDigits: 2 })}%`} {t({ pt: 'no período. Referência de', en: 'over the period. Reference from' })} {dia(ult.data).toLocaleDateString(local, { dateStyle: 'long' })}.</span></p>
          <Linha pontos={d.pontos} formato={taxa} titulo={t({ pt: `Valor de 1 ${d.de} em ${d.para}`, en: `Value of 1 ${d.de} in ${d.para}` })} />
          <div className="pn-conversor">
            <label>{t({ pt: 'Converter', en: 'Convert' })} ({d.de})<input className="campo" inputMode="decimal" maxLength={12} value={valor} onChange={(e) => setValor(e.target.value)} aria-invalid={!Number.isFinite(n) || n < 0} /></label>
            <output>{Number.isFinite(n) && n >= 0 ? dinheiro(n * ult.valor, d.para) : t({ pt: 'Digite um número, por exemplo 250,50', en: 'Enter a number, for example 250.50' })}</output>
          </div>
          <details><summary>{t({ pt: 'Ver os valores em tabela', en: 'View the values as a table' })}</summary>
            <div className="pn-tabela" tabIndex={0} role="region" aria-label={t({ pt: 'Tabela de cotações', en: 'Rates table' })}><table><thead><tr><th scope="col">{t({ pt: 'Data', en: 'Date' })}</th><th scope="col">{d.para}</th></tr></thead>
              <tbody>{d.pontos.toReversed().map((p) => <tr key={p.data}><td>{dia(p.data).toLocaleDateString(local)}</td><td>{taxa(p.valor)}</td></tr>)}</tbody></table></div>
          </details>
        </div>
      ) : c.carregando && <div className="pn-vazio" />}
      <p className="pn-fonte">{t({ pt: 'Fonte: ', en: 'Source: ' })}<a href="https://frankfurter.dev">Frankfurter</a></p>
    </section>
  )
}

const INICIAIS: Cidade[] = [
  { id: 1, name: 'São Paulo', latitude: -23.5475, longitude: -46.6361, country: 'Brasil' },
  { id: 2, name: 'Lisboa', latitude: 38.7251, longitude: -9.1498, country: 'Portugal' },
  { id: 3, name: 'Recife', latitude: -8.0539, longitude: -34.8811, country: 'Brasil' },
]

function Tempo() {
  const { t, local, idioma } = useIdioma()
  const [cidade, setCidade] = useState(INICIAIS[0]!)
  const [busca, setBusca] = useState('')
  const [achadas, setAchadas] = useState<Cidade[]>()
  const [falhou, setFalhou] = useState(false)
  const [procurando, setProcurando] = useState(false)
  const id = useId()
  const fazer = useCallback((s: AbortSignal) => previsao(cidade.latitude, cidade.longitude, s).then((r) => ({ ...r, dados: { cidade, p: r.dados } })), [cidade])
  const c = useConsulta<{ cidade: Cidade; p: Previsao }>(fazer)
  const p = c.leitura?.dados.p
  const grau = (v: number) => `${Math.round(v).toLocaleString(local)}°`
  const procurar = async () => {
    if (busca.trim().length < 2) return
    setProcurando(true); setFalhou(false); setAchadas(undefined)
    try { setAchadas(await cidades(busca.trim(), idioma)) } catch { setFalhou(true) } finally { setProcurando(false) }
  }
  const escolher = (x: Cidade) => { setCidade(x); setAchadas(undefined); setBusca('') }
  let faixa: ReactNode = null
  if (p) {
    const min = Math.min(...p.daily.temperature_2m_min)
    const max = Math.max(...p.daily.temperature_2m_max)
    const pc = (v: number) => ((v - min) / (max - min || 1)) * 100
    faixa = (
      <table className="pn-dias">
        <caption>{t({ pt: 'Próximos 7 dias', en: 'Next 7 days' })}</caption>
        <thead className="so-leitor"><tr><th scope="col">{t({ pt: 'Dia', en: 'Day' })}</th><th scope="col">{t({ pt: 'Tempo', en: 'Weather' })}</th><th scope="col">{t({ pt: 'Chance de chuva', en: 'Chance of rain' })}</th><th scope="col">{t({ pt: 'Mínima e máxima', en: 'Low and high' })}</th></tr></thead>
        <tbody>{p.daily.time.map((dt, k) => {
          const lo = p.daily.temperature_2m_min[k]!
          const hi = p.daily.temperature_2m_max[k]!
          const chuva = p.daily.precipitation_probability_max[k]
          return (
            <tr key={dt}>
              <th scope="row">{dia(dt).toLocaleDateString(local, { weekday: 'short', day: 'numeric' })}</th>
              <td className="pn-cond">{t(condicao(p.daily.weather_code[k]!))}</td>
              <td className="pn-chuva">{chuva === null || chuva === undefined ? t({ pt: 'sem dado', en: 'no data' }) : `${chuva}% ${t({ pt: 'chuva', en: 'rain' })}`}</td>
              <td><span className="pn-faixa"><span>{grau(lo)}</span><span className="pn-trilho"><i style={{ left: `${pc(lo)}%`, right: `${100 - pc(hi)}%` }} /></span><span>{grau(hi)}</span></span></td>
            </tr>
          )
        })}</tbody>
      </table>
    )
  }
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{t({ pt: 'Tempo', en: 'Weather' })}</h2>
      <form className="pn-filtros" role="search" onSubmit={(e) => { e.preventDefault(); void procurar() }}>
        <label>{t({ pt: 'Cidade', en: 'City' })}<input className="campo" value={busca} maxLength={60} placeholder={cidade.name} onChange={(e) => setBusca(e.target.value)} /></label>
        <button className="botao" disabled={procurando || busca.trim().length < 2}>{t({ pt: 'Buscar', en: 'Search' })}</button>
      </form>
      <div role="status">
        {falhou && <p className="pn-aviso">{t({ pt: 'A busca de cidades não respondeu. Tente de novo ou use uma das sugestões.', en: 'The city search did not answer. Try again or use a suggestion.' })}</p>}
        {achadas?.length === 0 && <p className="pn-aviso">{t({ pt: 'Nenhuma cidade com esse nome. Confira a grafia.', en: 'No city by that name. Check the spelling.' })}</p>}
      </div>
      <div className="pn-cidades" role="group" aria-label={achadas?.length ? t({ pt: 'Cidades encontradas', en: 'Cities found' }) : t({ pt: 'Sugestões', en: 'Suggestions' })}>
        {(achadas?.length ? achadas : INICIAIS).map((x) => <button type="button" key={x.id} aria-pressed={x.id === cidade.id} onClick={() => escolher(x)}>{x.name}{achadas?.length ? `, ${[x.admin1, x.country].filter(Boolean).join(', ')}` : ''}</button>)}
      </div>
      <Situacao {...c} salvoEm={c.leitura?.salvoEm} fonte="Open-Meteo" />
      {p ? (
        <div className={c.carregando ? 'pn-velho' : ''}>
          <p className="pn-agora"><strong>{grau(p.current.temperature_2m)}C</strong>
            <span><b>{c.leitura!.dados.cidade.name}</b><br />{t(condicao(p.current.weather_code))}, {t({ pt: 'sensação de', en: 'feels like' })} {grau(p.current.apparent_temperature)}<br />{t({ pt: 'Umidade', en: 'Humidity' })} {p.current.relative_humidity_2m}%, {t({ pt: 'vento', en: 'wind' })} {Math.round(p.current.wind_speed_10m)} km/h</span></p>
          {faixa}
        </div>
      ) : c.carregando && <div className="pn-vazio" />}
      <p className="pn-fonte"><a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>{t({ pt: '. Cidades: ', en: '. Cities: ' })}<a href="https://www.geonames.org/">GeoNames</a></p>
    </section>
  )
}

montar('painel', <div className="pn"><Cambio /><Tempo /></div>)
