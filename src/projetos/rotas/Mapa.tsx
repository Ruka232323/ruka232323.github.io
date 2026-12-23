import { useEffect, useRef, useState } from 'react'
import type { GeoJSONSource, Map as Carta, Marker, StyleSpecification } from 'maplibre-gl'
import urlTrabalhador from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Plano } from './simulacao'
import type { Problema } from './tipos'

/** As mesmas cores das séries de gráficos (--s1 a --s5); o mapa precisa dos valores. */
export const CORES = ['#0d5c6e', '#c2701c', '#6b5ca5', '#3f8f5b', '#a83e64']
const ESTILO = 'https://tiles.openfreemap.org/styles/positron'
const SEM_FUNDO: StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#eef1f3' } }] }

type Estado = 'a-carregar' | 'pronto' | 'sem-fundo' | 'sem-mapa'

export function Mapa({ pr, plano, destaque, escolher }: { pr: Problema; plano: Plano; destaque: number | null; escolher: (entrega: number) => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const carta = useRef<Carta | null>(null)
  const biblioteca = useRef<typeof import('maplibre-gl') | null>(null)
  const marcas = useRef<Marker[]>([])
  const aoEscolher = useRef(escolher)
  const [estado, setEstado] = useState<Estado>('a-carregar')
  useEffect(() => { aoEscolher.current = escolher })

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const [ml, estilo] = await Promise.all([
          import('maplibre-gl'),
          fetch(ESTILO, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : null)).catch(() => null),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ])
        if (!vivo || !caixa.current) return
        ml.setWorkerUrl(urlTrabalhador)
        biblioteca.current = ml
        const c = new ml.Map({
          container: caixa.current, style: estilo ?? SEM_FUNDO, center: [pr.armazem.lng, pr.armazem.lat], zoom: 8.4, minZoom: 5, maxZoom: 15,
          attributionControl: { compact: false }, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false,
          locale: { 'Map.Title': 'Mapa das rotas', 'NavigationControl.ZoomIn': 'Aproximar', 'NavigationControl.ZoomOut': 'Afastar', 'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl e a roda do rato para aproximar', 'CooperativeGesturesHandler.MacHelpText': 'Use ⌘ e a roda do rato para aproximar', 'CooperativeGesturesHandler.MobileHelpText': 'Use dois dedos para mover o mapa' },
        })
        carta.current = c
        c.touchZoomRotate.disableRotation()
        c.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
        // Mosaicos em falta não impedem as rotas: ficam só sem fundo nesse sítio.
        c.on('error', () => {})
        c.once('load', () => {
          if (!vivo) return
          c.addSource('rotas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
          c.addLayer({ id: 'rotas-contorno', type: 'line', source: 'rotas', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 5.5, 'line-opacity': ['get', 'opacidade'] } })
          c.addLayer({ id: 'rotas', type: 'line', source: 'rotas', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'cor'], 'line-width': 2.75, 'line-opacity': ['get', 'opacidade'] } })
          setEstado(estilo ? 'pronto' : 'sem-fundo')
        })
      } catch { if (vivo) setEstado('sem-mapa') }
    })()
    return () => { vivo = false; marcas.current = []; carta.current?.remove(); carta.current = null }
    // O mapa cria-se uma vez; os dados entram nos efeitos seguintes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const visivel = estado === 'pronto' || estado === 'sem-fundo'
  useEffect(() => {
    const c = carta.current
    if (!c || !visivel || !pr.entregas.length) return
    const lng = [pr.armazem, ...pr.entregas].map((e) => e.lng), lat = [pr.armazem, ...pr.entregas].map((e) => e.lat)
    c.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 28, animate: false })
  }, [visivel, pr.entregas, pr.armazem])

  useEffect(() => {
    const c = carta.current, ml = biblioteca.current
    if (!c || !ml || !visivel) return
    const casa: [number, number] = [pr.armazem.lng, pr.armazem.lat]
    const apagada = (v: number) => destaque !== null && destaque !== v
    void c.getSource<GeoJSONSource>('rotas')?.setData({
      type: 'FeatureCollection',
      features: plano.percursos.filter((p) => p.paragens.length).map((p) => ({ type: 'Feature', properties: { cor: CORES[p.carrinha % 5]!, opacidade: apagada(p.carrinha) ? 0.12 : 1 }, geometry: { type: 'LineString', coordinates: [casa, ...p.paragens.map((s) => [pr.entregas[s.entrega]!.lng, pr.entregas[s.entrega]!.lat]), casa] } })),
    })
    for (const x of marcas.current) x.remove()
    const marca = (classe: string, texto: string, titulo: string, onde: [number, number], cor?: string, clicar?: () => void) => {
      const el = document.createElement('div')
      el.className = `rotas-marca ${classe}`
      el.textContent = texto
      el.title = titulo
      // A lista ao lado tem os mesmos dados e botões; para o leitor de ecrã o mapa seria só repetição.
      el.setAttribute('aria-hidden', 'true')
      if (cor) el.style.setProperty('--cor', cor)
      if (clicar) el.addEventListener('click', clicar)
      return new ml.Marker({ element: el }).setLngLat(onde).addTo(c)
    }
    marcas.current = [
      ...plano.percursos.flatMap((p) => p.paragens.map((s, k) => {
        const e = pr.entregas[s.entrega]!
        return marca(`${apagada(p.carrinha) ? 'apagada' : ''}${s.folga < 0 ? ' atraso' : ''}`, String(k + 1), `${pr.carrinhas[p.carrinha]!.nome}, paragem ${k + 1}: ${e.localidade}`, [e.lng, e.lat], CORES[p.carrinha % 5], () => aoEscolher.current(s.entrega))
      })),
      ...plano.porColocar.map((i) => { const e = pr.entregas[i]!; return marca('fora', '?', `Por colocar: ${e.localidade}`, [e.lng, e.lat], undefined, () => aoEscolher.current(i)) }),
      marca('armazem', 'A', pr.armazem.nome, casa),
    ]
  }, [visivel, plano, pr, destaque])

  return (
    <div className="rotas-mapa">
      <div ref={caixa} className="rotas-carta" />
      {estado === 'a-carregar' && <p className="rotas-mapa-aviso" role="status">A carregar o mapa.</p>}
      {estado === 'sem-fundo' && <p className="rotas-mapa-aviso">Mapa de fundo indisponível. As rotas e a lista continuam certas.</p>}
      {estado === 'sem-mapa' && <p className="rotas-mapa-aviso centro">Este navegador não consegue mostrar o mapa. A lista das carrinhas tem a mesma informação.</p>}
    </div>
  )
}
