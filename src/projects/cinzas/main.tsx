import { useEffect, useRef, useState } from 'react'
import { montar } from '../../lib/Casca'
import { useIdioma, type Txt } from '../../lib/i18n'
import { PASSO, avancar, escolher, novo, pontos, type Entrada, type Jogo, type Melhoria } from './regras'
import type { Cena } from './cena'
import './cinzas.css'

const TEXTO: Record<Melhoria, { nome: Txt; efeito: Txt }> = {
  cadencia: { nome: { pt: 'Mão leve', en: 'Quick hands' }, efeito: { pt: 'Atira 22% mais rápido', en: 'Shoot 22% faster' } },
  dano: { nome: { pt: 'Ponta quente', en: 'Hot tip' }, efeito: { pt: 'Tiros causam 28% mais dano', en: 'Shots deal 28% more damage' } },
  tiros: { nome: { pt: 'Leque', en: 'Fan' }, efeito: { pt: 'Um projétil a mais por disparo', en: 'One extra projectile per shot' } },
  velocidade: { nome: { pt: 'Passo largo', en: 'Long stride' }, efeito: { pt: 'Anda 10% mais rápido', en: 'Move 10% faster' } },
  vida: { nome: { pt: 'Casca grossa', en: 'Thick skin' }, efeito: { pt: '25 a mais de vida máxima', en: '25 more maximum health' } },
  perfurar: { nome: { pt: 'Agulha', en: 'Needle' }, efeito: { pt: 'Tiros atravessam mais um inimigo', en: 'Shots pierce one more enemy' } },
  cura: { nome: { pt: 'Calor vivo', en: 'Living heat' }, efeito: { pt: 'Recupera 1 de vida por abate', en: 'Recover 1 health per kill' } },
  esquiva: { nome: { pt: 'Reflexo', en: 'Reflex' }, efeito: { pt: 'A esquiva volta 25% mais cedo', en: 'Dodge recharges 25% sooner' } },
}
const RECORDE = 'cinzas:recorde'
const lerRecorde = () => { try { return Number(localStorage.getItem(RECORDE)) || 0 } catch { return 0 } }
type Tela = 'inicio' | 'jogando' | 'pausa' | 'melhoria' | 'fim'
interface Hud { vida: number; max: number; onda: number; pontos: number; restam: number; esquiva: boolean }

function Cinzas() {
  const { t, local } = useIdioma()
  const [tela, setTela] = useState<Tela>('inicio')
  const [hud, setHud] = useState<Hud>({ vida: 100, max: 100, onda: 1, pontos: 0, restam: 0, esquiva: true })
  const [semWebgl, setSemWebgl] = useState(false)
  const [recorde, setRecorde] = useState(lerRecorde)
  const [bateu, setBateu] = useState(false)
  const [alavanca, setAlavanca] = useState<{ x: number; y: number; dx: number; dy: number }>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena>(null)
  const jogo = useRef<Jogo>(null)
  const telaRef = useRef<Tela>('inicio')
  const entrada = useRef({ teclas: new Set<string>(), toque: [0, 0] as [number, number], mouse: undefined as [number, number] | undefined, atirando: false, esquivar: false })

  const ir = (x: Tela) => { telaRef.current = x; setTela(x) }
  const lerHud = (j: Jogo) => setHud({ vida: Math.ceil(j.vida), max: j.vidaMax, onda: j.onda, pontos: pontos(j), restam: j.inimigos.length + j.aNascer.length, esquiva: j.esquivaEspera <= 0 })

  useEffect(() => {
    let vivo = true
    let id = 0
    let antes = 0
    let sobra = 0
    let hudEm = 0
    let obs: ResizeObserver | undefined
    jogo.current ??= novo(1)
    const quadro = (agora: number) => {
      id = requestAnimationFrame(quadro)
      const j = jogo.current!
      const dt = Math.min(0.1, (agora - antes) / 1000)
      antes = agora
      if (telaRef.current === 'jogando') {
        const e = entrada.current
        const tem = (...k: string[]) => k.some((x) => e.teclas.has(x))
        const ent: Entrada = {
          mx: e.toque[0] + (tem('KeyD', 'ArrowRight') ? 1 : 0) - (tem('KeyA', 'ArrowLeft') ? 1 : 0),
          mz: e.toque[1] + (tem('KeyS', 'ArrowDown') ? 1 : 0) - (tem('KeyW', 'ArrowUp') ? 1 : 0),
          mira: e.mouse && e.atirando ? cena.current?.noChao(...e.mouse) : undefined,
          atirar: true,
          esquivar: e.esquivar,
        }
        sobra += dt
        while (sobra >= PASSO && j.fase === 'jogando') { avancar(j, ent); sobra -= PASSO; ent.esquivar = false; e.esquivar = false }
        if (j.fase !== 'jogando') {
          sobra = 0
          lerHud(j)
          if (j.fase === 'fim') {
            const p = pontos(j)
            const melhor = lerRecorde()
            setBateu(p > melhor)
            setRecorde(Math.max(p, melhor))
            try { if (p > melhor) localStorage.setItem(RECORDE, String(p)) } catch { /* sem armazenamento, sem recorde */ }
          }
          ir(j.fase)
        } else if (agora - hudEm > 100) { hudEm = agora; lerHud(j) }
      }
      cena.current?.desenhar(j)
    }
    import('./cena').then(({ Cena }) => {
      if (!vivo || !canvas.current || !palco.current) return
      try { cena.current = new Cena(canvas.current, matchMedia('(prefers-reduced-motion: reduce)').matches) }
      catch { setSemWebgl(true); return }
      obs = new ResizeObserver(([x]) => { if (x!.contentRect.width) cena.current?.redimensionar(x!.contentRect.width, x!.contentRect.height) })
      obs.observe(palco.current)
      id = requestAnimationFrame((a) => { antes = a; quadro(a) })
    }).catch(() => vivo && setSemWebgl(true))

    const jogando = () => telaRef.current === 'jogando'
    const pausar = () => { entrada.current.teclas.clear(); entrada.current.toque = [0, 0]; setAlavanca(undefined); if (jogando()) ir('pausa') }
    const baixo = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (jogando()) pausar()
        else if (telaRef.current === 'pausa') ir('jogando')
        return
      }
      if (!jogando() || e.ctrlKey || e.metaKey || e.altKey) return
      if (/^(Key[WASD]|Arrow|Space)/.test(e.code)) e.preventDefault()
      if (e.code === 'Space' && !e.repeat) entrada.current.esquivar = true
      entrada.current.teclas.add(e.code)
    }
    const cima = (e: KeyboardEvent) => entrada.current.teclas.delete(e.code)
    const solta = () => { entrada.current.atirando = false }
    const oculta = () => { if (document.hidden) pausar() }
    addEventListener('keydown', baixo)
    addEventListener('keyup', cima)
    addEventListener('pointerup', solta)
    addEventListener('blur', pausar)
    document.addEventListener('visibilitychange', oculta)
    return () => {
      vivo = false
      cancelAnimationFrame(id)
      obs?.disconnect()
      cena.current?.fim()
      cena.current = null
      removeEventListener('keydown', baixo)
      removeEventListener('keyup', cima)
      removeEventListener('pointerup', solta)
      removeEventListener('blur', pausar)
      document.removeEventListener('visibilitychange', oculta)
    }
  }, [])

  useEffect(() => { if (tela !== 'jogando' && tela !== 'inicio') painel.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }) }, [tela])

  const comecar = () => {
    jogo.current = novo(crypto.getRandomValues(new Uint32Array(1))[0]!)
    entrada.current.teclas.clear()
    lerHud(jogo.current)
    palco.current?.scrollIntoView({ block: 'center' })
    ir('jogando')
  }
  const melhorar = (m: Melhoria) => { escolher(jogo.current!, m); lerHud(jogo.current!); ir('jogando') }
  const num = (n: number) => n.toLocaleString(local)

  if (semWebgl) return <p role="alert">{t({ pt: 'O jogo precisa de WebGL 2, que não está disponível neste navegador. Tente em um navegador atualizado ou ative a aceleração gráfica.', en: 'The game needs WebGL 2, which is not available in this browser. Try an up-to-date browser or turn on graphics acceleration.' })}</p>

  return (
    <div className="cz">
      <div className={`cz-palco ${tela}`} ref={palco}
        onPointerDown={(e) => {
          if (tela !== 'jogando' || (e.target as HTMLElement).closest('button')) return
          const r = e.currentTarget.getBoundingClientRect()
          if (e.pointerType === 'mouse') {
            entrada.current.atirando = true
            entrada.current.mouse = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
          } else if (!alavanca) {
            e.currentTarget.setPointerCapture(e.pointerId)
            setAlavanca({ x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 })
          }
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          if (e.pointerType === 'mouse') entrada.current.mouse = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]
          else if (alavanca && e.currentTarget.hasPointerCapture(e.pointerId)) {
            let dx = e.clientX - r.left - alavanca.x
            let dy = e.clientY - r.top - alavanca.y
            const d = Math.hypot(dx, dy)
            if (d > 46) { dx *= 46 / d; dy *= 46 / d }
            entrada.current.toque = [dx / 46, dy / 46]
            setAlavanca({ ...alavanca, dx, dy })
          }
        }}
        onLostPointerCapture={() => { entrada.current.toque = [0, 0]; setAlavanca(undefined) }}>
        <canvas ref={canvas} role="img" aria-label={t({ pt: 'Arena do jogo Cinzas', en: 'Cinders game arena' })} />
        {tela !== 'inicio' && (
          <div className="cz-hud">
            <div className="cz-vida" role="meter" aria-label={t({ pt: 'Vida', en: 'Health' })} aria-valuemin={0} aria-valuemax={hud.max} aria-valuenow={hud.vida}><i style={{ width: `${(hud.vida / hud.max) * 100}%` }} /><span>{hud.vida} / {hud.max}</span></div>
            <p>{t({ pt: 'Onda', en: 'Wave' })} {hud.onda}<br />{t({ pt: 'Restam', en: 'Left' })} {hud.restam}</p>
            <p>{num(hud.pontos)} {t({ pt: 'pontos', en: 'points' })}</p>
          </div>
        )}
        {tela === 'jogando' && <>
          <button type="button" className="cz-pausar" onClick={() => ir('pausa')}>{t({ pt: 'Pausar', en: 'Pause' })}</button>
          <button type="button" className="cz-esquiva" disabled={!hud.esquiva} onPointerDown={(e) => { e.preventDefault(); entrada.current.esquivar = true }}>{t({ pt: 'Esquivar', en: 'Dodge' })}</button>
          {alavanca && <span className="cz-alavanca" style={{ left: alavanca.x, top: alavanca.y }}><i style={{ transform: `translate(${alavanca.dx}px, ${alavanca.dy}px)` }} /></span>}
        </>}
        {tela !== 'jogando' && (
          <div className="cz-painel" ref={painel}>
            {tela === 'inicio' && <><h2>{t({ pt: 'Aguente o máximo de ondas', en: 'Last as many waves as you can' })}</h2>
              <p>{t({ pt: 'Os tiros saem sozinhos no alvo mais próximo. Sua parte é se posicionar, esquivar e escolher bem as melhorias.', en: 'You fire at the nearest target automatically. Your part is positioning, dodging and picking good upgrades.' })}</p>
              <button type="button" className="botao principal" onClick={comecar}>{t({ pt: 'Começar', en: 'Start' })}</button></>}
            {tela === 'pausa' && <><h2>{t({ pt: 'Jogo pausado', en: 'Game paused' })}</h2><button type="button" className="botao principal" onClick={() => ir('jogando')}>{t({ pt: 'Continuar', en: 'Resume' })}</button><button type="button" className="botao" onClick={comecar}>{t({ pt: 'Recomeçar', en: 'Restart' })}</button></>}
            {tela === 'melhoria' && <><h2>{t({ pt: `Onda ${hud.onda} vencida. Escolha uma melhoria`, en: `Wave ${hud.onda} cleared. Pick an upgrade` })}</h2>
              <div className="cz-opcoes">{jogo.current?.opcoes.map((m) => <button type="button" key={m} onClick={() => melhorar(m)}><strong>{t(TEXTO[m].nome)}</strong>{t(TEXTO[m].efeito)}</button>)}</div></>}
            {tela === 'fim' && <><h2>{t({ pt: `Você chegou à onda ${hud.onda}`, en: `You reached wave ${hud.onda}` })}</h2>
              <p>{num(hud.pontos)} {t({ pt: 'pontos.', en: 'points.' })} {bateu ? t({ pt: 'É o seu novo recorde.', en: 'That is your new best.' }) : `${t({ pt: 'Seu recorde é', en: 'Your best is' })} ${num(recorde)}.`}</p>
              <button type="button" className="botao principal" onClick={comecar}>{t({ pt: 'Jogar de novo', en: 'Play again' })}</button></>}
          </div>
        )}
      </div>
      <dl className="cz-controles">
        <div><dt>{t({ pt: 'Andar', en: 'Move' })}</dt><dd>{t({ pt: 'WASD ou setas. No toque, arraste o dedo na arena.', en: 'WASD or arrow keys. On touch, drag your finger on the arena.' })}</dd></div>
        <div><dt>{t({ pt: 'Mirar', en: 'Aim' })}</dt><dd>{t({ pt: 'Automático. Segure o botão do mouse para escolher a direção.', en: 'Automatic. Hold the mouse button to choose the direction.' })}</dd></div>
        <div><dt>{t({ pt: 'Esquivar', en: 'Dodge' })}</dt><dd>{t({ pt: 'Espaço ou o botão na tela. Você fica invulnerável por um instante.', en: 'Space or the on-screen button. You cannot be hurt for a moment.' })}</dd></div>
        <div><dt>{t({ pt: 'Pausar', en: 'Pause' })}</dt><dd>{t({ pt: 'Esc ou P. Também pausa ao sair da janela.', en: 'Esc or P. It also pauses when you leave the window.' })}</dd></div>
      </dl>
    </div>
  )
}

montar('cinzas', <Cinzas />)
