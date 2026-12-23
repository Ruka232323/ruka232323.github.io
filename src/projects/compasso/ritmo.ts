/** Modelo do Compasso: padrão, agendamento e código de compartilhamento. Sem Web Audio. */
export const PASSOS = 16
export const BATERIA = ['bumbo', 'caixa', 'palma', 'prato', 'aberto'] as const
/** Pentatônica menor, do agudo para o grave: qualquer combinação soa bem. */
export const NOTAS = [74, 72, 69, 67, 65, 62, 60, 57] as const
export const LINHAS = BATERIA.length + NOTAS.length

export interface Padrao {
  /** Uma máscara de 16 bits por linha: bateria primeiro, notas depois. */
  linhas: number[]
  bpm: number
  /** Atraso dos passos ímpares, de 0 a 60 por cento de meio passo. */
  suingue: number
}

export const vazio = (): Padrao => ({ linhas: Array(LINHAS).fill(0), bpm: 104, suingue: 0 })
export const ligado = (p: Padrao, linha: number, passo: number) => ((p.linhas[linha]! >> passo) & 1) === 1
export const alternar = (p: Padrao, linha: number, passo: number): Padrao => ({ ...p, linhas: p.linhas.map((m, i) => (i === linha ? m ^ (1 << passo) : m)) })

/** Duração em segundos de uma semicolcheia. */
export const duracaoPasso = (bpm: number) => 60 / bpm / 4
export const atraso = (p: Padrao, passo: number) => (passo % 2 ? (duracaoPasso(p.bpm) / 2) * (p.suingue / 100) : 0)

export interface Relogio { passo: number; proximo: number }
/** Devolve os passos que começam antes de `ate` e o relógio já avançado. */
export function agendar(r: Relogio, p: Padrao, ate: number): { eventos: { passo: number; quando: number }[]; relogio: Relogio } {
  const eventos: { passo: number; quando: number }[] = []
  let { passo, proximo } = r
  while (proximo < ate) {
    eventos.push({ passo, quando: proximo + atraso(p, passo) })
    proximo += duracaoPasso(p.bpm)
    passo = (passo + 1) % PASSOS
  }
  return { eventos, relogio: { passo, proximo } }
}

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export function codificar(p: Padrao): string {
  return [p.bpm, p.suingue, ...p.linhas].map((n) => n.toString(36)).join('.')
}
/** Lê um código vindo do link; devolve undefined se não for válido. */
export function decodificar(codigo: string): Padrao | undefined {
  const partes = codigo.split('.')
  if (partes.length !== LINHAS + 2 || !partes.every((x) => /^[0-9a-z]{1,4}$/.test(x))) return undefined
  const [bpm, suingue, ...linhas] = partes.map((x) => parseInt(x, 36))
  if (linhas.some((m) => m > 0xffff)) return undefined
  return { bpm: limitar(bpm!, 60, 180), suingue: limitar(suingue!, 0, 60), linhas }
}

const m = (s: string) => [...s].reduce((a, c, i) => (c === 'x' ? a | (1 << i) : a), 0)
const N = '................'
export const PRONTOS: { id: string; nome: { pt: string; en: string }; padrao: Padrao }[] = [
  { id: 'mare', nome: { pt: 'Maré', en: 'Tide' }, padrao: { bpm: 96, suingue: 24, linhas: ['x.....x...x.....', '....x.......x...', N, 'x.x.x.x.x.x.x.x.', '..............x.', N, '......x.........', '..x.......x.....', N, 'x.......x.......', '....x.......x...', N, 'x.......x.......'].map(m) } },
  { id: 'estrada', nome: { pt: 'Estrada', en: 'Road' }, padrao: { bpm: 124, suingue: 0, linhas: ['x...x...x...x...', N, '....x.......x...', '..x...x...x...x.', N, N, 'x..x..x.........', '........x..x..x.', N, '..............x.', N, 'x.....x.........', '........x.....x.'].map(m) } },
  { id: 'noturno', nome: { pt: 'Noturno', en: 'Night' }, padrao: { bpm: 78, suingue: 38, linhas: ['x..x......x.....', '....x.......x..x', N, 'xxx.x.xxx.x.x.x.', N, '..........x.....', N, 'x.....x.........', '...x.........x..', N, 'x...............', '........x.......', N].map(m) } },
]
