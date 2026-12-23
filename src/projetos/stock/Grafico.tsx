import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { data, numero } from '../../comum/ui'
import { somarSemanas, type Artigo, type Evento } from './tipos'
import { H, type Analise } from './validacao'

interface Ponto { i: number; dia: Date; semana: string; vendido?: number; previsto?: number; baixo?: number; alto?: number; evento?: Evento['tipo'] }
const curta = (d: Date) => d.toLocaleDateString('pt-PT', { month: 'short', timeZone: 'UTC' }).replace('.', '')

export function Grafico({ artigo, analise, inicio, eventos, anos }: { artigo: Artigo; analise: Analise; inicio: string; eventos: Evento[]; anos: 1 | 3 }) {
  const caixa = useRef<HTMLDivElement>(null), tela = useRef<HTMLDivElement>(null)
  const [largura, setLargura] = useState(0)
  const [escala, setEscala] = useState<{ x: (d: Date) => number; inverter: (px: number) => Date; topo: number; fundo: number } | null>(null)
  const [foco, setFoco] = useState<number | null>(null)
  const n = artigo.vendas.length, de = Math.max(0, n - 52 * anos)
  const pontos: Ponto[] = Array.from({ length: n - de + H }, (_, k) => {
    const i = de + k, semana = somarSemanas(inicio, i), h = i - n
    return { i, semana, dia: new Date(`${semana}T00:00:00Z`), evento: eventos.find((e) => e.artigo === artigo.id && e.semana === semana)?.tipo, ...(h < 0 ? { vendido: artigo.vendas[i]! } : { previsto: analise.futuro[h]!, baixo: analise.baixo[h]!, alto: Math.max(analise.alto[h]!, analise.futuro[h]!) }) }
  })

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setLargura(Math.round(e!.contentRect.width)))
    o.observe(caixa.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => { setFoco(null) }, [artigo.id, anos])
  useEffect(() => {
    if (!largura) return
    let vivo = true
    void import('@observablehq/plot').then((Plot) => {
      if (!vivo || !tela.current) return
      const passado = pontos.filter((p) => p.vendido !== undefined), futuro = pontos.filter((p) => p.previsto !== undefined), altura = 230
      const svg = Plot.plot({
        width: largura, height: altura, marginLeft: 38, marginRight: 8, marginTop: 14, marginBottom: 26,
        style: { fontFamily: 'inherit', fontSize: '13px', color: 'var(--tinta-2)', background: 'transparent', overflow: 'visible' },
        x: { type: 'utc', label: null, ticks: anos === 3 ? (largura < 480 ? 'year' : '6 months') : largura < 480 ? 4 : 8, tickFormat: (d: Date) => d.getUTCMonth() === 0 || anos === 3 ? `${curta(d)} ${d.getUTCFullYear()}` : curta(d), tickSize: 0 },
        y: { label: null, grid: false, ticks: 4, tickSize: 0, domain: [0, Math.max(4, ...pontos.map((p) => Math.max(p.vendido ?? 0, p.alto ?? 0))) * 1.05], tickFormat: (v: number) => numero(v) },
        marks: [
          Plot.gridY({ stroke: 'var(--linha)', strokeOpacity: 1, ticks: 4 }),
          Plot.areaY(futuro, { x: 'dia', y1: 'baixo', y2: 'alto', fill: 'var(--s2)', fillOpacity: 0.2 }),
          Plot.lineY(passado, { x: 'dia', y: 'vendido', stroke: 'var(--s1)', strokeWidth: 2, strokeLinejoin: 'round' }),
          Plot.lineY(futuro, { x: 'dia', y: 'previsto', stroke: 'var(--s2)', strokeWidth: 2, strokeLinejoin: 'round' }),
          Plot.dot(pontos.filter((p) => p.evento), { x: 'dia', y: (p: Ponto) => p.vendido ?? p.previsto, r: 5, symbol: (p: Ponto) => p.evento === 'promocao' ? 'triangle' : 'square', fill: 'var(--tinta)', stroke: 'var(--fundo)', strokeWidth: 2 }),
        ],
      })
      const x = svg.scale('x')!
      tela.current.replaceChildren(svg)
      setEscala({ x: x.apply as (d: Date) => number, inverter: x.invert as (px: number) => Date, topo: 14, fundo: 26 })
    })
    return () => { vivo = false }
    // Os pontos derivam destas mesmas propriedades.
  }, [largura, artigo, analise, eventos, anos, inicio])

  const k = foco === null ? null : Math.min(foco, pontos.length - 1), p = k === null ? null : pontos[k]!
  const texto = (q: Ponto) => `Semana de ${data(q.semana)}: ${q.vendido !== undefined ? `vendidas ${numero(q.vendido)}` : `previstas ${numero(q.previsto!)}, entre ${numero(q.baixo!)} e ${numero(q.alto!)}`}${q.evento ? `, ${q.evento === 'promocao' ? 'promoção' : 'rutura de stock'}` : ''}`
  const teclas = (e: KeyboardEvent) => {
    const atual = k ?? n - de - 1
    const novo = ({ ArrowLeft: atual - 1, ArrowDown: atual - 1, ArrowRight: atual + 1, ArrowUp: atual + 1, PageUp: atual + 13, PageDown: atual - 13, Home: 0, End: pontos.length - 1 } as Record<string, number>)[e.key]
    if (novo === undefined) { if (e.key === 'Escape') setFoco(null); return }
    e.preventDefault()
    setFoco(Math.max(0, Math.min(pontos.length - 1, novo)))
  }
  const mover = (e: PointerEvent) => {
    if (!escala) return
    const t = escala.inverter(e.clientX - caixa.current!.getBoundingClientRect().left).getTime()
    setFoco(Math.max(0, Math.min(pontos.length - 1, Math.round((t - pontos[0]!.dia.getTime()) / 6048e5))))
  }
  const px = p && escala ? escala.x(p.dia) : 0
  return (
    <figure>
      <figcaption className="stk-legenda"><span><i style={{ background: 'var(--s1)' }} />Vendido por semana</span><span><i style={{ background: 'var(--s2)' }} />Previsto</span><span><i className="faixa" />Intervalo de 80%</span>{pontos.some((q) => q.evento === 'promocao') && <span><i className="promo" />Promoção</span>}{pontos.some((q) => q.evento === 'rutura') && <span><i className="rutura" />Rutura</span>}</figcaption>
      <div ref={caixa} className="stk-grafico" tabIndex={0} role="slider" aria-label={`Vendas e previsão de ${artigo.nome}. Use as setas para percorrer as semanas.`} aria-valuemin={0} aria-valuemax={pontos.length - 1} aria-valuenow={k ?? n - de - 1} aria-valuetext={texto(p ?? pontos[n - de - 1]!)} onKeyDown={teclas} onBlur={() => setFoco(null)} onPointerMove={mover} onPointerDown={mover} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setFoco(null) }}>
        <div ref={tela} aria-hidden="true" />
        {p && escala && <>
          <i className="stk-mira" style={{ left: px, top: escala.topo, bottom: escala.fundo }} />
          <div className="stk-dica" aria-hidden="true" style={px > largura / 2 ? { right: largura - px + 10 } : { left: px + 10 }}>
            <strong>{numero(p.vendido ?? p.previsto!)} {p.vendido !== undefined ? 'vendidas' : 'previstas'}</strong>{p.previsto !== undefined && <span>Entre {numero(p.baixo!)} e {numero(p.alto!)}</span>}<span>Semana de {data(p.semana)}</span>{p.evento && <span>{p.evento === 'promocao' ? 'Promoção' : 'Rutura de stock'}</span>}
          </div>
        </>}
      </div>
    </figure>
  )
}
