import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useIdioma } from '../lib/i18n'
import type { Slug } from '../data/projetos'
import { altitude, caminho, contornos, enquadrar, FAIXAS, projetar, rota, type Vista } from './terreno'
import { posicionar, type Lado } from './rotulos'
import type { Relevo3D } from './relevo3d'

/** Para a direita gira menos, para a costa não passar por baixo do texto. */
const GIRO = [-0.3, 0.13] as const
const alturas = rota.map((p) => altitude(...p.mapa))

/** Mapa sem WebGL: as mesmas curvas, projetadas e empilhadas por altitude. */
function MapaEstatico({ w, h, v }: { w: number; h: number; v: Vista }) {
  const camadas = useMemo(() => {
    const nx = 170, ny = 130
    const x = (i: number) => -0.5 + (i / (nx - 1)) * 2.2, y = (j: number) => -0.5 + (j / (ny - 1)) * 1.9
    const grade = Array.from({ length: nx * ny }, (_, k) => altitude(x(k % nx), y(Math.floor(k / nx))))
    return FAIXAS.map(([nivel, cor]) => ({
      cor, nivel,
      d: caminho(contornos((i, j) => grade[j * nx + i]!, nx, ny, nivel).map((a) => a.map(([i, j]) => projetar(v, x(i), y(j), nivel)))),
    }))
  }, [v])
  const linha = rota.map((p, i) => projetar(v, p.mapa[0], p.mapa[1], alturas[i]!).join(',')).join(' ')
  return (
    <svg className="mapa-estatico" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {camadas.map((c) => (
        <path key={c.nivel} d={c.d} fill={c.cor} fillRule="evenodd" stroke={c.nivel < 0 ? '#5d93ab' : '#14233f'} strokeOpacity={c.nivel === 0 ? 0.9 : 0.4} strokeWidth={c.nivel === 0 ? 1.4 : 0.8} />
      ))}
      <polyline points={linha} fill="none" stroke="#a81c62" strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  )
}

export function Mapa({ ativo, aoAtivar }: { ativo: Slug | null; aoAtivar: (s: Slug | null) => void }) {
  const { t, idioma } = useIdioma()
  const caixaRef = useRef<HTMLDivElement>(null)
  const regiaoRef = useRef<HTMLDivElement>(null)
  const telaRef = useRef<HTMLDivElement>(null)
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const m = useRef({
    giro: 0, alvo: 0, avanco: 0, inicio: 0, quadro: 0, visivel: true, w: 0, h: 0,
    vista: null as Vista | null, lados: [] as Lado[], cena: null as Relevo3D | null, arrastou: false,
  }).current
  const [modo, setModo] = useState<'carregando' | '3d' | 'estatico'>('carregando')
  const [medida, setMedida] = useState<{ w: number; h: number; v: Vista } | null>(null)
  const [parado, setParado] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  const rotular = useRef(() => {
    if (!m.vista) return
    const pts = rota.map((p, i) => {
      const [x, y] = projetar(m.vista!, p.mapa[0], p.mapa[1], alturas[i]!, m.giro)
      const r = links.current[i]?.firstElementChild as HTMLElement | null
      return { x, y, w: r?.offsetWidth ?? 0, h: r?.offsetHeight ?? 0 }
    })
    m.lados = posicionar(pts, { x: 6, y: 6, w: m.w - 12, h: m.h - 12 }, m.lados)
    pts.forEach((p, i) => {
      const a = links.current[i]
      if (!a) return
      a.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
      a.dataset.lado = m.lados[i]
    })
  }).current

  // Desenha só enquanto algo muda; parado, não há laço de animação.
  const animar = useRef(() => {
    if (m.quadro || !m.cena || !m.vista || !m.visivel || document.hidden) return
    m.quadro = requestAnimationFrame((agora) => {
      m.quadro = 0
      if (!m.cena) return
      m.giro += (m.alvo - m.giro) * 0.14
      if (Math.abs(m.alvo - m.giro) < 0.0004) m.giro = m.alvo
      if (m.avanco < rota.length - 1) {
        m.inicio ||= agora
        const k = Math.min(1, (agora - m.inicio) / 1800)
        m.avanco = (rota.length - 1) * (1 - (1 - k) ** 2)
      }
      m.cena.desenhar(m.giro, m.avanco)
      rotular()
      if (m.giro !== m.alvo || m.avanco < rota.length - 1) animar()
    })
  }).current

  useLayoutEffect(() => {
    const el = caixaRef.current!, reg = regiaoRef.current!
    const medir = () => {
      const a = el.getBoundingClientRect(), b = reg.getBoundingClientRect()
      if (!a.width || !a.height) return
      m.w = Math.round(a.width); m.h = Math.round(a.height)
      m.vista = enquadrar({ x: b.x - a.x, y: b.y - a.y, w: b.width, h: b.height })
      setMedida({ w: m.w, h: m.h, v: m.vista })
      m.cena?.ajustar(m.w, m.h, m.vista)
      if (m.cena) m.cena.desenhar(m.giro, m.avanco)
      rotular()
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el); ro.observe(reg)
    let vivo = true
    document.fonts.ready.then(() => { if (vivo) rotular() })
    return () => { vivo = false; ro.disconnect() }
  }, [m, rotular])

  useLayoutEffect(rotular, [idioma, rotular])

  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const f = () => setParado(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])

  useEffect(() => {
    if (parado) { m.avanco = rota.length - 1; m.alvo = 0; m.giro = 0 }
    animar()
  }, [parado, m, animar])

  useEffect(() => {
    let vivo = true
    const falhar = () => { m.cena?.liberar(); m.cena = null; if (vivo) setModo('estatico') }
    import('./relevo3d').then(({ criarRelevo }) => {
      if (!vivo) return
      m.cena = criarRelevo(telaRef.current!, falhar)
      if (m.vista) m.cena.ajustar(m.w, m.h, m.vista)
      setModo('3d')
      animar()
    }).catch(falhar)
    const io = new IntersectionObserver(([e]) => { m.visivel = e!.isIntersecting; animar() })
    io.observe(caixaRef.current!)
    const aba = () => animar()
    document.addEventListener('visibilitychange', aba)
    return () => {
      vivo = false
      io.disconnect(); document.removeEventListener('visibilitychange', aba)
      cancelAnimationFrame(m.quadro); m.quadro = 0
      m.cena?.liberar(); m.cena = null
    }
  }, [m, animar])

  const gira = modo === '3d' && !parado
  const pegar = (e: React.PointerEvent) => {
    m.arrastou = false
    if (!gira || e.button !== 0) return
    const x0 = e.clientX, alvo0 = m.alvo
    const mover = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - x0) > 6) m.arrastou = true
      if (!m.arrastou) return
      m.alvo = Math.max(GIRO[0], Math.min(GIRO[1], alvo0 + (ev.clientX - x0) * 0.0016))
      animar()
    }
    const soltar = () => {
      removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar); removeEventListener('pointercancel', soltar)
    }
    addEventListener('pointermove', mover); addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar)
  }

  return (
    <div ref={caixaRef} className="mapa" data-modo={modo} data-gira={gira} onPointerDown={pegar}>
      <div ref={telaRef} className="mapa-tela">
        {modo === 'estatico' && medida && <MapaEstatico {...medida} />}
      </div>
      <div ref={regiaoRef} className="mapa-regiao" />
      <nav aria-label={t({ pt: 'Projetos no mapa', en: 'Projects on the map' })}>
        {rota.map((p, i) => (
          <a
            key={p.slug} ref={(el) => { links.current[i] = el }} href={`/projetos/${p.slug}/`} className="ponto" draggable={false}
            data-ativo={ativo === p.slug || undefined}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') aoAtivar(p.slug) }} onPointerLeave={() => aoAtivar(null)}
            onFocus={() => aoAtivar(p.slug)} onBlur={() => aoAtivar(null)}
            onClick={(e) => { if (m.arrastou) e.preventDefault() }}
          ><span>{t(p.nome)}</span></a>
        ))}
      </nav>
      {gira && <p className="mapa-dica">{t({ pt: 'Arraste para girar o relevo', en: 'Drag to turn the terrain' })}</p>}
    </div>
  )
}
