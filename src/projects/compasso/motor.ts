import { BATERIA, LINHAS, NOTAS, agendar, ligado, type Padrao, type Relogio } from './ritmo'

const ADIANTE = 0.12 // segundos agendados à frente
const TIQUE = 25 // ms entre verificações

/** Toca um Padrao. Todos os timbres são sintetizados com osciladores e ruído. */
export class Motor {
  private ctx: AudioContext
  private saida: GainNode
  private eco: DelayNode
  private ruido: AudioBuffer
  private timer = 0
  private relogio: Relogio = { passo: 0, proximo: 0 }
  private fila: { passo: number; quando: number }[] = []
  readonly analisador: AnalyserNode

  constructor(private lerPadrao: () => Padrao) {
    const c = (this.ctx = new AudioContext())
    this.saida = c.createGain()
    const comp = c.createDynamicsCompressor()
    this.analisador = c.createAnalyser()
    this.analisador.fftSize = 1024
    this.saida.connect(comp).connect(this.analisador).connect(c.destination)
    this.eco = c.createDelay(1)
    const volta = c.createGain()
    volta.gain.value = 0.32
    const nivel = c.createGain()
    nivel.gain.value = 0.28
    this.eco.connect(volta).connect(this.eco)
    this.eco.connect(nivel).connect(this.saida)
    this.ruido = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = this.ruido.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }

  volume(v: number) { this.saida.gain.setTargetAtTime(v, this.ctx.currentTime, 0.01) }

  async tocar() {
    await this.ctx.resume()
    clearInterval(this.timer)
    this.relogio = { passo: 0, proximo: this.ctx.currentTime + 0.06 }
    this.fila = []
    this.tique()
    this.timer = window.setInterval(() => this.tique(), TIQUE)
  }
  parar() {
    clearInterval(this.timer)
    this.fila = []
  }
  fechar() {
    this.parar()
    void this.ctx.close()
  }

  private tique() {
    const p = this.lerPadrao()
    const agora = this.ctx.currentTime
    // Aba suspensa: retoma do presente em vez de despejar os passos perdidos.
    if (this.relogio.proximo < agora - 0.05) this.relogio.proximo = agora + 0.02
    this.eco.delayTime.setTargetAtTime((60 / p.bpm) * 0.75, agora, 0.02)
    const r = agendar(this.relogio, p, agora + ADIANTE)
    this.relogio = r.relogio
    for (const e of r.eventos) {
      this.fila.push(e)
      for (let l = 0; l < LINHAS; l++) if (ligado(p, l, e.passo)) this.som(l, e.quando)
    }
  }

  /** Passo que se está ouvindo agora, para o cursor da tela. */
  passoAtual(): number | undefined {
    const agora = this.ctx.currentTime
    let atual: number | undefined
    while (this.fila.length && this.fila[0]!.quando <= agora) atual = this.fila.shift()!.passo
    return atual
  }

  async previa(linha: number) {
    await this.ctx.resume()
    this.som(linha, this.ctx.currentTime + 0.005)
  }

  private som(linha: number, t: number) {
    const nome = BATERIA[linha]
    if (nome === 'bumbo') this.tom(t, 'sine', 150, 46, 0.32, 0.95)
    else if (nome === 'caixa') { this.chiado(t, 'highpass', 1400, 0.17, 0.45); this.tom(t, 'triangle', 210, 160, 0.1, 0.4) }
    else if (nome === 'palma') for (const d of [0, 0.012, 0.026]) this.chiado(t + d, 'bandpass', 1500, d ? 0.13 : 0.03, 0.5)
    else if (nome === 'prato') this.chiado(t, 'highpass', 8200, 0.045, 0.24)
    else if (nome === 'aberto') this.chiado(t, 'highpass', 7200, 0.28, 0.2)
    else this.nota(t, NOTAS[linha - BATERIA.length]!)
  }
  private envelope(t: number, dur: number, pico: number) {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(pico, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    return g
  }
  private tom(t: number, tipo: OscillatorType, de: number, ate: number, dur: number, pico: number) {
    const o = this.ctx.createOscillator()
    o.type = tipo
    o.frequency.setValueAtTime(de, t)
    o.frequency.exponentialRampToValueAtTime(ate, t + dur * 0.4)
    o.connect(this.envelope(t, dur, pico)).connect(this.saida)
    o.start(t)
    o.stop(t + dur + 0.02)
  }
  private chiado(t: number, tipo: BiquadFilterType, freq: number, dur: number, pico: number) {
    const s = this.ctx.createBufferSource()
    s.buffer = this.ruido
    const f = this.ctx.createBiquadFilter()
    f.type = tipo
    f.frequency.value = freq
    s.connect(f).connect(this.envelope(t, dur, pico)).connect(this.saida)
    s.start(t, Math.random() * 0.5)
    s.stop(t + dur + 0.02)
  }
  private nota(t: number, midi: number) {
    const freq = 440 * 2 ** ((midi - 69) / 12)
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.Q.value = 5
    f.frequency.setValueAtTime(freq * 7, t)
    f.frequency.exponentialRampToValueAtTime(freq * 1.6, t + 0.28)
    const g = this.envelope(t, 0.5, 0.17)
    f.connect(g)
    g.connect(this.saida)
    g.connect(this.eco)
    for (const [tipo, d] of [['sawtooth', -5], ['square', 5]] as const) {
      const o = this.ctx.createOscillator()
      o.type = tipo
      o.frequency.value = freq
      o.detune.value = d
      o.connect(f)
      o.start(t)
      o.stop(t + 0.55)
    }
  }
}
