import { useMemo } from 'react'
import { useIdioma } from '../lib/i18n'
import type { Slug } from '../data/projetos'
import { camadas, caminho, contornos } from './terreno'

/* Desenhos do que cada projeto faz. São ilustrações, não capturas de tela. */
const C = { tinta: '#14233f', tinta2: '#465673', papel: '#e8eff2', folha: '#f7fafb', linha: '#b3c3cd', rota: '#a81c62', agua: '#8fc1d6', varzea: '#a9c79a', planalto: '#ead9a0', serra: '#c79a63' }

/** Bloco em projeção isométrica. */
function Bloco({ x, y, l, a, topo, esq, dir }: { x: number; y: number; l: number; a: number; topo: string; esq: string; dir: string }) {
  const m = l / 2
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${-l} 0L0 ${m}V${m - a}L${-l} ${-a}Z`} fill={esq} />
      <path d={`M${l} 0L0 ${m}V${m - a}L${l} ${-a}Z`} fill={dir} />
      <path d={`M${-l} ${-a}L0 ${m - a}L${l} ${-a}L0 ${-m - a}Z`} fill={topo} />
    </g>
  )
}

function Cinzas() {
  const centro = [610, 262] as const
  const inimigos = useMemo(() => Array.from({ length: 34 }, (_, i) => {
    const ang = i * 2.39996, r = 0.42 + ((i * 0.7549 + 0.3) % 1) * 0.62
    return { x: centro[0] + Math.cos(ang) * r * 520, y: centro[1] + Math.sin(ang) * r * 240, l: 11 + (i % 4) * 3 }
  }).sort((a, b) => a.y - b.y), [])
  const alvos = [inimigos[6]!, inimigos[17]!, inimigos[28]!]
  const quadros = Array.from({ length: 25 }, (_, i) => i - 12)
  return (
    <svg viewBox="0 0 1200 500" preserveAspectRatio="xMidYMid slice">
      <defs><radialGradient id="fogo"><stop offset="0" stopColor="#f3b562" stopOpacity=".95" /><stop offset=".35" stopColor="#c7603a" stopOpacity=".55" /><stop offset="1" stopColor={C.tinta} stopOpacity="0" /></radialGradient></defs>
      <rect width="1200" height="500" fill={C.tinta} />
      <g stroke="#3a4d74" strokeWidth="1">
        {quadros.map((k) => <path key={k} d={`M${610 + k * 88 - 700} -88L${610 + k * 88 + 700} 612M${610 + k * 88 + 700} -88L${610 + k * 88 - 700} 612`} />)}
      </g>
      <ellipse cx={centro[0]} cy={centro[1]} rx="330" ry="165" fill="url(#fogo)" />
      {alvos.map((a, i) => {
        const p = 0.55 + i * 0.12, dx = a.x - centro[0], dy = a.y - 14 - centro[1] + 20
        return <path key={i} d={`M${centro[0] + dx * (p - 0.16)} ${centro[1] - 20 + dy * (p - 0.16)}L${centro[0] + dx * p} ${centro[1] - 20 + dy * p}`} stroke="#ffe2a8" strokeWidth="6" strokeLinecap="round" />
      })}
      {inimigos.map((e, i) => <Bloco key={i} x={e.x} y={e.y} l={e.l} a={e.l * 1.5} topo="#d98a5b" esq="#8d3f3f" dir="#5f2b3c" />)}
      <Bloco x={centro[0]} y={centro[1]} l={24} a={44} topo="#ffffff" esq="#d5e3ea" dir="#8fc1d6" />
    </svg>
  )
}

function Relevo() {
  const { d, rios } = useMemo(() => {
    const nx = 131, ny = 88
    const campo = (i: number, j: number) => {
      const x = i / nx, y = j / ny
      const borda = 1.15 - 3.1 * ((x - 0.5) ** 2 + ((y - 0.5) * 0.85) ** 2)
      return camadas(x * 4.4 + 71, y * 3 + 40, 6) * 1.25 * borda - 0.5
    }
    const grade = Array.from({ length: nx * ny }, (_, k) => campo(k % nx, Math.floor(k / nx)))
    const g = (i: number, j: number) => grade[j * nx + i]!
    const niveis: [number, string][] = [[-0.1, '#a6cfe0'], [-0.04, '#bcdce8'], [0, C.varzea], [0.09, '#c5d6a0'], [0.17, C.planalto], [0.25, C.serra], [0.33, '#a87a4c'], [0.4, C.folha]]
    // Rios: a inundação sobe do mar pelo caminho mais baixo; seguir o caminho de volta sempre chega à água.
    const abaixo = new Int32Array(nx * ny).fill(-1), visto = new Uint8Array(nx * ny)
    const fila: number[] = []
    grade.forEach((h, k) => { if (h <= 0) { visto[k] = 1; fila.push(k) } })
    while (fila.length) {
      let m = 0
      for (let q = 1; q < fila.length; q++) if (grade[fila[q]!]! < grade[fila[m]!]!) m = q
      const k = fila[m]!
      fila[m] = fila[fila.length - 1]!; fila.pop()
      const i = k % nx, j = Math.floor(k / nx)
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj, v = b * nx + a
        if (a < 0 || b < 0 || a >= nx || b >= ny || visto[v]) continue
        visto[v] = 1; abaixo[v] = k; fila.push(v)
      }
    }
    const rios: string[] = [], nascentes: [number, number][] = []
    const altos = grade.map((h, k) => [h, k] as const).filter(([h]) => h > 0.08 && h < 0.3).sort((p, q) => q[0] - p[0])
    for (const [, k0] of altos) {
      const i = k0 % nx, j = Math.floor(k0 / nx)
      if (rios.length > 9 || nascentes.some(([p, q]) => Math.hypot(p - i, q - j) < 7)) continue
      nascentes.push([i, j])
      const pts: [number, number][] = []
      for (let k = k0; k >= 0; k = abaixo[k]!) pts.push([k % nx, Math.floor(k / nx)])
      if (pts.length < 6) continue
      // Média entre vizinhos: tira os degraus da grade.
      const suave = pts.map((p, n) => {
        const viz = n === 0 || n === pts.length - 1 ? [p] : pts.slice(Math.max(0, n - 2), n + 3)
        return [0, 1].map((e) => (viz.reduce((q, v) => q + v[e as 0 | 1], 0) / viz.length).toFixed(2)).join(' ')
      })
      rios.push('M' + suave.join('L'))
    }
    return { d: niveis.map(([n, cor]) => ({ cor, n, d: caminho(contornos(g, nx, ny, n)) })), rios }
  }, [])
  return (
    <svg viewBox="0 0 130 87" preserveAspectRatio="xMidYMid slice">
      <rect width="130" height="87" fill={C.agua} />
      {d.map((c) => <path key={c.n} d={c.d} fill={c.cor} fillRule="evenodd" stroke={C.tinta} strokeOpacity={c.n === 0 ? 0.9 : 0.22} strokeWidth={c.n === 0 ? 0.4 : 0.2} />)}
      {rios.map((r) => <path key={r} d={r} fill="none" stroke="#2f7fa3" strokeWidth=".5" strokeLinejoin="round" strokeLinecap="round" />)}
    </svg>
  )
}

function Painel() {
  const { t } = useIdioma()
  const serie = Array.from({ length: 31 }, (_, i) => [30 + i * 18, 150 - (camadas(i * 0.23 + 3, 7, 3) - 0.5) * 190] as const)
  const linha = serie.map(([x, y]) => `${x} ${y.toFixed(1)}`).join('L')
  const colunas = [0.5, 0.62, 0.8, 0.74, 0.55, 0.42, 0.48]
  return (
    <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="400" fill="#cfe3eb" />
      <path d={`M${linha}L570 230L30 230Z`} fill={C.folha} />
      <g stroke={C.linha}>{[70, 110, 150, 190].map((y) => <path key={y} d={`M30 ${y}H570`} />)}</g>
      <path d={`M${linha}`} fill="none" stroke={C.rota} strokeWidth="4" strokeLinejoin="round" />
      <circle cx={serie[30]![0]} cy={serie[30]![1]} r="8" fill={C.rota} stroke={C.folha} strokeWidth="3" />
      <g transform="translate(30 262)">
        <circle cx="42" cy="44" r="21" fill={C.planalto} stroke={C.tinta} strokeWidth="2.5" />
        <path d="M42 84a20 20 0 0 1 4-39.500a28 28 0 0 1 53 6a17 17 0 0 1 1 33.500z" fill={C.folha} stroke={C.tinta} strokeWidth="2.5" strokeLinejoin="round" />
        {colunas.map((v, i) => <rect key={i} x={146 + i * 22} y={96 - v * 90} width="13" height={v * 90} fill={i === 2 ? C.serra : C.tinta2} />)}
      </g>
      <g transform="translate(350 262)">
        <rect width="220" height="96" fill="none" stroke={C.tinta} strokeWidth="2.500" strokeDasharray="8 6" />
        <text x="110" y="43" textAnchor="middle" fontSize="23" fontWeight="600" fill={C.tinta}>{t({ pt: 'Fonte fora do ar', en: 'Source is down' })}</text>
        <text x="110" y="72" textAnchor="middle" fontSize="21" fill={C.tinta}>{t({ pt: 'última leitura', en: 'last reading' })}</text>
      </g>
    </svg>
  )
}

function Quadro() {
  const { t } = useIdioma()
  const colunas = [
    { nome: t({ pt: 'A fazer', en: 'To do' }), itens: [70, 100, 52] },
    { nome: t({ pt: 'Fazendo', en: 'Doing' }), itens: [86] },
    { nome: t({ pt: 'Feito', en: 'Done' }), itens: [62, 92] },
  ]
  return (
    <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="400" fill={C.varzea} />
      {colunas.map((c, i) => (
        <g key={i} transform={`translate(${30 + i * 184} 34)`}>
          <rect width="172" height="332" fill={C.papel} />
          <text x="14" y="33" fontSize="22" fontWeight="650" fill={C.tinta}>{c.nome}</text>
          {c.itens.map((w, j) => (
            <g key={j} transform={`translate(12 ${50 + j * 84})`}>
              <rect width="148" height="70" fill={C.folha} stroke={C.linha} strokeWidth="1.5" />
              <rect x="12" y="16" width={w} height="8" fill={C.tinta} /><rect x="12" y="36" width={w * 0.7} height="6" fill={C.linha} />
            </g>
          ))}
        </g>
      ))}
      <rect x="226" y="168" width="148" height="70" fill="none" stroke={C.rota} strokeWidth="2.5" strokeDasharray="7 5" />
      <g transform="translate(262 196) rotate(4)">
        <rect x="5" y="7" width="148" height="70" fill={C.tinta} opacity=".22" />
        <rect width="148" height="70" fill={C.folha} stroke={C.rota} strokeWidth="3" />
        <rect x="12" y="16" width="96" height="8" fill={C.tinta} /><rect x="12" y="36" width="62" height="6" fill={C.linha} />
        <path d="M112 44l0 34 9-8 7 15 8-4-7-14 12-1z" fill={C.tinta} stroke={C.folha} strokeWidth="2" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** O ritmo "Maré", um dos que vêm prontos no Compasso. */
const MARE = ['x.....x...x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.', '..............x.', '......x.........', '..x.......x.....', 'x.......x.......', '....x.......x...', 'x.......x.......']
function Compasso() {
  const cores = [C.serra, C.serra, C.serra, C.serra, C.agua, C.agua, C.agua, C.agua, C.agua]
  const onda = Array.from({ length: 181 }, (_, i) => {
    const passo = i / 180 * 16, forca = [0, 4, 6, 8, 12].reduce((a, p) => a + (passo >= p ? Math.exp(-(passo - p) * 1.5) : 0), 0)
    return `${30 + i * 4.67} ${(425 + Math.sin(i * 1.7) * 34 * Math.min(1, forca)).toFixed(1)}`
  }).join('L')
  return (
    <svg viewBox="0 0 900 480" preserveAspectRatio="xMidYMid slice">
      <rect width="900" height="480" fill={C.tinta} />
      {[0, 2].map((k) => <rect key={k} x={30 + k * 211} y="28" width="205" height="348" fill="#20345a" />)}
      <rect x={30 + 8 * 52.75} y="16" width="47" height="372" fill={C.rota} />
      {MARE.map((l, j) => [...l].map((c, i) => (
        <rect key={`${i}-${j}`} x={35 + i * 52.75} y={36 + j * 38} width="37" height="26"
          fill={c === 'x' ? (i === 8 ? '#fff' : cores[j]) : 'none'} stroke={c === 'x' ? 'none' : '#5b6d92'} strokeWidth="1.5" />
      )))}
      <path d={`M${onda}`} fill="none" stroke={C.folha} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

function Api() {
  const { t } = useIdioma()
  const caixas = [
    { y: 54, nome: t({ pt: 'Página', en: 'Page' }), cor: C.folha, texto: C.tinta },
    { y: 172, nome: 'Service Worker', cor: C.rota, texto: '#fff' },
    { y: 290, nome: 'IndexedDB', cor: C.folha, texto: C.tinta },
  ]
  return (
    <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="400" fill={C.planalto} />
      <rect x="24" y="20" width="552" height="360" fill="none" stroke={C.tinta} strokeWidth="2.5" />
      <g stroke={C.tinta} strokeWidth="2.5" fill={C.tinta}>
        {[118, 236].map((y) => (
          <g key={y}>
            <path d={`M110 ${y}V${y + 44}M210 ${y + 10}V${y + 54}`} fill="none" />
            <path d={`M103 ${y + 42}h14l-7 12zM203 ${y + 12}h14l-7-12z`} stroke="none" />
          </g>
        ))}
      </g>
      {caixas.map((c) => (
        <g key={c.nome} transform={`translate(54 ${c.y})`}>
          <rect width="212" height="64" fill={c.cor} stroke={C.tinta} strokeWidth="2.5" />
          <text x="106" y="40" textAnchor="middle" fontSize="23" fontWeight="650" fill={c.texto}>{c.nome}</text>
        </g>
      ))}
      <g fontSize="22" fill={C.tinta}>
        <text x="296" y="138" fontWeight="650">GET /api/v1/tarefas</text>
        <text x="296" y="168">{t({ pt: 'A página pede as tarefas.', en: 'The page asks for tasks.' })}</text>
        <text x="296" y="256" fontWeight="650">200 OK</text>
        <text x="296" y="286">{t({ pt: 'A resposta vem do próprio', en: 'The answer comes from' })}</text>
        <text x="296" y="314">{t({ pt: 'navegador.', en: 'the browser itself.' })}</text>
      </g>
    </svg>
  )
}

const DESENHOS = { cinzas: Cinzas, relevo: Relevo, painel: Painel, quadro: Quadro, compasso: Compasso, api: Api }
export function Miniatura({ slug }: { slug: Slug }) {
  const D = DESENHOS[slug]
  return <D />
}
