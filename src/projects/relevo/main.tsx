import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { montar } from '../../lib/Casca'
import { useIdioma, type Txt } from '../../lib/i18n'
import { BIOMAS, CORES, type Bioma, type Camada } from './mundo'
import type { Pedido, Rascunho, Resposta } from './worker'
import './relevo.css'

const L = 720
const A = 450
const NOMES: Record<Bioma, Txt> = {
  oceano: { pt: 'Mar aberto', en: 'Open sea' }, costa: { pt: 'Mar raso', en: 'Shallow sea' }, praia: { pt: 'Praia', en: 'Beach' },
  deserto: { pt: 'Deserto', en: 'Desert' }, campo: { pt: 'Campo', en: 'Grassland' }, floresta: { pt: 'Floresta', en: 'Forest' },
  mata: { pt: 'Mata úmida', en: 'Rainforest' }, taiga: { pt: 'Taiga', en: 'Taiga' }, tundra: { pt: 'Tundra', en: 'Tundra' },
  rocha: { pt: 'Rocha', en: 'Bare rock' }, neve: { pt: 'Neve', en: 'Snow' },
}
const CAMADAS: { id: Camada; nome: Txt }[] = [
  { id: 'biomas', nome: { pt: 'Biomas', en: 'Biomes' } },
  { id: 'altitude', nome: { pt: 'Altitude', en: 'Elevation' } },
  { id: 'umidade', nome: { pt: 'Umidade', en: 'Moisture' } },
]
const SILABAS = ['ara', 'bel', 'cau', 'dor', 'ema', 'gua', 'iri', 'jur', 'lua', 'mar', 'nor', 'pira', 'que', 'ria', 'sol', 'tau', 'ubi', 'vel']
const sortear = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), (n) => SILABAS[n % SILABAS.length]).join('')

function daUrl() {
  const q = new URLSearchParams(location.search)
  const num = (k: string, min: number, max: number, pad: number) => {
    const v = q.has(k) ? Number(q.get(k)) : NaN
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : pad
  }
  return { semente: (q.get('semente') ?? 'maresia').slice(0, 40) || 'maresia', mar: num('mar', 20, 85, 55), escala: num('escala', 50, 200, 100), umidade: num('umidade', -40, 40, 0) }
}

function Relevo() {
  const { t, local } = useIdioma()
  const [aj, setAj] = useState(daUrl)
  const [camada, setCamada] = useState<Camada>('biomas')
  const [mundo, setMundo] = useState<Resposta>()
  const [erro, setErro] = useState(false)
  const [sonda, setSonda] = useState<{ x: number; y: number }>({ x: L / 2, y: A / 2 })
  const [copiado, setCopiado] = useState('')
  const tela = useRef<HTMLCanvasElement>(null)
  const worker = useRef<Worker>(null)
  const id = useRef(0)
  const espera = !mundo || mundo.id !== id.current

  useEffect(() => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = ({ data }: MessageEvent<Resposta | Rascunho>) => {
      if (data.id !== id.current) return // resposta de um pedido já superado
      const g = tela.current?.getContext('2d')
      const imagem = new ImageData(data.px, data.largura, data.altura)
      if ('rascunho' in data) {
        const menor = new OffscreenCanvas(data.largura, data.altura)
        menor.getContext('2d')!.putImageData(imagem, 0, 0)
        g?.drawImage(menor, 0, 0, L, A)
        return
      }
      g?.putImageData(imagem, 0, 0)
      setMundo(data)
    }
    w.onerror = () => setErro(true)
    return () => w.terminate()
  }, [])

  useEffect(() => {
    const espera = setTimeout(() => {
      const pedido: Pedido = { id: ++id.current, camada, ajustes: { semente: aj.semente, largura: L, altura: A, mar: aj.mar / 100, escala: aj.escala / 100, umidade: aj.umidade / 100 } }
      worker.current?.postMessage(pedido)
      const q = new URLSearchParams({ semente: aj.semente, mar: String(aj.mar), escala: String(aj.escala), umidade: String(aj.umidade) })
      history.replaceState(null, '', `?${q}`)
    }, 120)
    return () => clearTimeout(espera)
  }, [aj, camada])

  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const lim = (v: number, m: number) => Math.min(m - 1, Math.max(0, Math.floor(v)))
    setSonda({ x: lim(((e.clientX - r.left) / r.width) * L, L), y: lim(((e.clientY - r.top) / r.height) * A, A) })
  }
  const baixar = () => tela.current?.toBlob((b) => {
    if (!b) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(b)
    a.download = `relevo-${aj.semente.replace(/[^\p{L}\p{N}-]+/gu, '-')}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  })
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopiado(t({ pt: 'Link copiado', en: 'Link copied' }))
    } catch {
      setCopiado(t({ pt: 'Não foi possível copiar. Use o endereço da página.', en: 'Could not copy. Use the page address instead.' }))
    }
  }

  let leitura = t({ pt: 'Calculando o mundo', en: 'Building the world' })
  if (mundo) {
    const i = sonda.y * L + sonda.x
    const alt = mundo.altitude[i]!
    const metros = Math.round((alt < 0 ? alt * 6000 : alt * 4800) / 10) * 10
    const nome = alt >= 0 && mundo.fluxo[i]! > mundo.limiarRio ? t({ pt: 'Rio', en: 'River' }) : t(NOMES[BIOMAS[mundo.bioma[i]!]!])
    leitura = `${nome}, ${metros.toLocaleString(local)} m`
  }
  const presentes = useMemo(() => {
    if (!mundo) return []
    const conta = new Uint32Array(BIOMAS.length)
    for (const b of mundo.bioma) conta[b]!++
    return BIOMAS.map((b, i) => ({ b, n: conta[i]! / mundo.bioma.length })).filter((x) => x.n >= 0.005)
  }, [mundo])

  const faixa = (k: 'mar' | 'escala' | 'umidade', nome: Txt, min: number, max: number) => (
    <label className="rl-faixa">
      <span>{t(nome)}</span><output>{aj[k]}%</output>
      <input type="range" min={min} max={max} step={5} value={aj[k]} onChange={(e) => setAj({ ...aj, [k]: Number(e.target.value) })} />
    </label>
  )

  return (
    <div className="rl">
      <div className="rl-mapa">
        <div className="rl-tela" onPointerMove={mover} onPointerDown={mover} aria-busy={espera}>
          <canvas ref={tela} width={L} height={A} role="img" aria-label={t({ pt: `Mapa do mundo ${aj.semente}`, en: `Map of the world ${aj.semente}` })} />
          <span className="rl-mira" style={{ left: `${((sonda.x + 0.5) / L) * 100}%`, top: `${((sonda.y + 0.5) / A) * 100}%` }} />
        </div>
        <p className="rl-leitura"><strong>{leitura}</strong>{mundo && <span>{t({ pt: 'Calculado em', en: 'Computed in' })} {Math.round(mundo.ms)} ms</span>}</p>
        {erro && <p role="alert">{t({ pt: 'O cálculo falhou neste navegador. Recarregue a página para tentar de novo.', en: 'The calculation failed in this browser. Reload the page to try again.' })}</p>}
        {camada === 'biomas' && (
          <ul className="rl-legenda">
            {presentes.map(({ b, n }) => <li key={b}><i style={{ background: b === 'oceano' ? '#5b9dbb' : CORES[b] }} />{t(NOMES[b])} {Math.round(n * 100) || '<1'}%</li>)}
          </ul>
        )}
      </div>
      <form className="rl-ajustes" onSubmit={(e) => e.preventDefault()}>
        <label className="rl-semente">
          <span>{t({ pt: 'Semente', en: 'Seed' })}</span>
          <input className="campo" value={aj.semente} maxLength={40} spellCheck={false} onChange={(e) => setAj({ ...aj, semente: e.target.value })} />
        </label>
        <button type="button" className="botao principal" onClick={() => setAj({ ...aj, semente: sortear() })}>{t({ pt: 'Sortear outro mundo', en: 'Roll another world' })}</button>
        {faixa('mar', { pt: 'Área de mar', en: 'Sea area' }, 20, 85)}
        {faixa('escala', { pt: 'Tamanho dos continentes', en: 'Continent size' }, 50, 200)}
        {faixa('umidade', { pt: 'Umidade', en: 'Moisture' }, -40, 40)}
        <fieldset className="rl-camadas">
          <legend>{t({ pt: 'O que mostrar', en: 'What to show' })}</legend>
          {CAMADAS.map((c) => (
            <label key={c.id}><input type="radio" name="camada" checked={camada === c.id} onChange={() => setCamada(c.id)} />{t(c.nome)}</label>
          ))}
        </fieldset>
        <div className="rl-acoes">
          <button type="button" className="botao" onClick={baixar} disabled={!mundo}>{t({ pt: 'Baixar PNG', en: 'Download PNG' })}</button>
          <button type="button" className="botao" onClick={copiar}>{t({ pt: 'Copiar link', en: 'Copy link' })}</button>
        </div>
        <p role="status">{copiado}</p>
      </form>
    </div>
  )
}

montar('relevo', <Relevo />)
