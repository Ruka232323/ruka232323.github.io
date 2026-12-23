import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { montar } from '../../lib/Casca'
import { useIdioma, type Txt } from '../../lib/i18n'
import { BATERIA, LINHAS, NOTAS, PASSOS, PRONTOS, alternar, codificar, decodificar, ligado, vazio, type Padrao } from './ritmo'
import { Motor } from './motor'
import './compasso.css'

const PECAS: Record<(typeof BATERIA)[number], Txt> = {
  bumbo: { pt: 'Bumbo', en: 'Kick' }, caixa: { pt: 'Caixa', en: 'Snare' }, palma: { pt: 'Palma', en: 'Clap' },
  prato: { pt: 'Chimbal', en: 'Hi-hat' }, aberto: { pt: 'Chimbal aberto', en: 'Open hat' },
}
const TONS_PT = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si']
const TONS_EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

function Compasso() {
  const { t } = useIdioma()
  const [p, setP] = useState<Padrao>(() => decodificar(location.hash.slice(1)) ?? PRONTOS[0]!.padrao)
  const [tocando, setTocando] = useState(false)
  const [passo, setPasso] = useState(-1)
  const [volume, setVolume] = useState(70)
  const [aviso, setAviso] = useState('')
  const atual = useRef(p)
  const motor = useRef<Motor>(null)
  const onda = useRef<HTMLCanvasElement>(null)
  const grade = useRef<HTMLDivElement>(null)

  useEffect(() => { atual.current = p; history.replaceState(null, '', `#${codificar(p)}`) }, [p])
  useEffect(() => { motor.current?.volume((volume / 100) ** 2) }, [volume])
  useEffect(() => () => { motor.current?.fechar(); motor.current = null }, [])

  const ligar = () => {
    // O contexto de áudio só pode nascer dentro de um gesto da pessoa.
    if (!motor.current) {
      motor.current = new Motor(() => atual.current)
      motor.current.volume((volume / 100) ** 2)
    }
    return motor.current
  }
  const alternarSom = async () => {
    try {
      if (tocando) { motor.current?.parar(); setTocando(false); setPasso(-1) }
      else { await ligar().tocar(); setTocando(true) }
    } catch {
      setAviso(t({ pt: 'Este navegador não liberou o áudio. Verifique as permissões de som do site.', en: 'This browser did not allow audio. Check the sound permission for this site.' }))
    }
  }

  useEffect(() => {
    if (!tocando) return
    let id = 0
    const dados = new Uint8Array(1024)
    const desenhar = () => {
      const m = motor.current
      if (m) {
        const s = m.passoAtual()
        if (s !== undefined) setPasso(s)
        const c = onda.current
        const g = c?.getContext('2d')
        if (c && g) {
          m.analisador.getByteTimeDomainData(dados)
          g.clearRect(0, 0, c.width, c.height)
          g.beginPath()
          for (let x = 0; x < c.width; x += 2) g.lineTo(x, (dados[Math.floor((x / c.width) * dados.length)]! / 255) * c.height)
          g.lineWidth = 3
          g.strokeStyle = '#a81c62'
          g.stroke()
        }
      }
      id = requestAnimationFrame(desenhar)
    }
    id = requestAnimationFrame(desenhar)
    return () => cancelAnimationFrame(id)
  }, [tocando])

  const tocarCelula = (l: number, s: number) => {
    if (!ligado(p, l, s) && !tocando) void ligar().previa(l).catch(() => {})
    setP(alternar(p, l, s))
  }
  const teclas = (e: KeyboardEvent<HTMLButtonElement>, l: number, s: number) => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]
    if (!d) return
    e.preventDefault()
    const nl = (l + d[0]! + LINHAS) % LINHAS
    const ns = (s + d[1]! + PASSOS) % PASSOS
    grade.current?.querySelector<HTMLButtonElement>(`[data-c="${nl}-${ns}"]`)?.focus()
  }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(location.href); setAviso(t({ pt: 'Link do ritmo copiado', en: 'Beat link copied' })) }
    catch { setAviso(t({ pt: 'Não foi possível copiar. Use o endereço da página.', en: 'Could not copy. Use the page address instead.' })) }
  }
  const nomeLinha = (l: number): Txt => {
    if (l < BATERIA.length) return PECAS[BATERIA[l]!]
    const n = NOTAS[l - BATERIA.length]!
    const o = Math.floor(n / 12) - 1
    return { pt: `${TONS_PT[n % 12]} ${o}`, en: `${TONS_EN[n % 12]}${o}` }
  }

  return (
    <div className="cp">
      <div className="cp-comandos">
        <button type="button" className="botao principal cp-tocar" onClick={alternarSom}>{tocando ? t({ pt: 'Parar', en: 'Stop' }) : t({ pt: 'Tocar', en: 'Play' })}</button>
        <label>{t({ pt: 'Andamento', en: 'Tempo' })} <output>{p.bpm} BPM</output><input type="range" min={60} max={180} value={p.bpm} onChange={(e) => setP({ ...p, bpm: Number(e.target.value) })} /></label>
        <label>{t({ pt: 'Suingue', en: 'Swing' })} <output>{p.suingue}%</output><input type="range" min={0} max={60} value={p.suingue} onChange={(e) => setP({ ...p, suingue: Number(e.target.value) })} /></label>
        <label>Volume <output>{volume}%</output><input type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></label>
      </div>
      <canvas ref={onda} className="cp-onda" width={1200} height={90} aria-hidden="true" />
      <p className="cp-dica">{t({ pt: 'Toque nas casas para ligar os sons. No teclado, use as setas para andar e Espaço para ligar.', en: 'Tap the cells to switch sounds on. On a keyboard, use the arrow keys to move and Space to toggle.' })}</p>
      <div className="cp-rolagem">
        <div className="cp-grade" ref={grade} role="group" aria-label={t({ pt: 'Grade do ritmo', en: 'Beat grid' })}>
          {p.linhas.map((_, l) => (
            <div className={`cp-linha${l === BATERIA.length ? ' cp-inicio-notas' : ''}`} key={l}>
              <span className="cp-nome">{t(nomeLinha(l))}</span>
              {Array.from({ length: PASSOS }, (_, s) => (
                <button key={s} type="button" data-c={`${l}-${s}`} tabIndex={l === 0 && s === 0 ? 0 : -1}
                  className={`cp-casa${s === passo ? ' agora' : ''}${s % 4 === 0 ? ' tempo' : ''}${l >= BATERIA.length ? ' nota' : ''}`}
                  aria-pressed={ligado(p, l, s)} aria-label={`${t(nomeLinha(l))}, ${t({ pt: 'passo', en: 'step' })} ${s + 1}`}
                  onClick={() => tocarCelula(l, s)} onKeyDown={(e) => teclas(e, l, s)} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="cp-prontos">
        <span id="cp-pr">{t({ pt: 'Começar de um ritmo pronto:', en: 'Start from a ready-made beat:' })}</span>
        <div role="group" aria-labelledby="cp-pr">
          {PRONTOS.map((x) => <button type="button" className="botao" key={x.id} onClick={() => setP(x.padrao)}>{t(x.nome)}</button>)}
          <button type="button" className="botao" onClick={() => setP({ ...vazio(), bpm: p.bpm })}>{t({ pt: 'Limpar tudo', en: 'Clear all' })}</button>
          <button type="button" className="botao" onClick={copiar}>{t({ pt: 'Copiar link', en: 'Copy link' })}</button>
        </div>
      </div>
      <p role="status">{aviso}</p>
    </div>
  )
}

montar('compasso', <Compasso />)
