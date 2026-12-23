import { saidasDe, seguinte, type Desenho, type Ligacao, type No, type Saida, type TipoNo } from './modelo'

export const LARGURA = 264, ALTURA = 50, PASSO = 88
const COLUNA = LARGURA + 70

/** Ordem de leitura: cada passo aparece depois de todos os que levam a ele. Passos soltos ficam no fim. */
export function ordem(d: Desenho): No[] {
  const nivel = niveis(d)
  return [...d.nos].sort((a, b) => (nivel.get(a.id) ?? 1e6) - (nivel.get(b.id) ?? 1e6) || a.x - b.x || a.id.localeCompare(b.id))
}
/** Nível = caminho mais longo desde o início, para as ligações apontarem sempre para baixo. */
function niveis(d: Desenho): Map<string, number> {
  const nivel = new Map<string, number>()
  const visitar = (id: string, n: number, caminho: Set<string>) => {
    if (caminho.has(id) || (nivel.get(id) ?? -1) >= n) return
    nivel.set(id, n)
    const c = new Set(caminho).add(id)
    for (const s of ['sim', 'seguinte', 'nao'] as Saida[]) { const p = seguinte(d, id, s); if (p) visitar(p, n + 1, c) }
  }
  const inicio = d.nos.find((n) => n.tipo === 'inicio')
  if (inicio) visitar(inicio.id, 0, new Set())
  return nivel
}

/** Arruma os passos de cima para baixo: o "sim" segue em frente e o "não" sai pela direita. */
export function arrumar(d: Desenho): Desenho {
  const nivel = niveis(d)
  const ultimo = Math.max(0, ...nivel.values())
  const x = new Map<string, number>()
  const nos: No[] = []
  for (let k = 0; k <= ultimo; k++) {
    const linha = d.nos.filter((n) => nivel.get(n.id) === k).map((n) => {
      const pais = d.ligacoes.filter((l) => l.para === n.id && x.has(l.de))
      return { n, desejo: pais.length ? Math.min(...pais.map((l) => x.get(l.de)! + (l.saida === 'nao' ? COLUNA : 0))) : 0 }
    }).sort((a, b) => a.desejo - b.desejo)
    let livre = -Infinity
    linha.forEach(({ n, desejo }) => {
      const px = Math.max(desejo, livre)
      livre = px + COLUNA
      x.set(n.id, px)
      nos.push({ ...n, x: Math.round(px), y: k * PASSO })
    })
  }
  d.nos.filter((n) => !nivel.has(n.id)).forEach((n, i) => nos.push({ ...n, x: i * COLUNA, y: (ultimo + 1.4) * PASSO }))
  return { nos: d.nos.map((n) => nos.find((m) => m.id === n.id)!), ligacoes: d.ligacoes }
}

export function novoNo(tipo: TipoNo, id: string): No {
  const base = { id, x: 0, y: 0 }
  switch (tipo) {
    case 'aprovacao': return { ...base, tipo, funcao: 'superior', prazo: 2, substituto: 'administracao' }
    case 'paralelo': return { ...base, tipo, funcoes: ['compras', 'controlo'], regra: 'todos', prazo: 3, substituto: 'administracao' }
    case 'condicao': return { ...base, tipo, campo: 'valor', valor: '1000' }
    case 'notificacao': return { ...base, tipo, para: 'requerente' }
    default: return { ...base, tipo }
  }
}
export function ligar(d: Desenho, l: Ligacao): Desenho {
  const de = d.nos.find((n) => n.id === l.de), para = d.nos.find((n) => n.id === l.para)
  if (!de || !para || l.de === l.para || para.tipo === 'inicio' || !saidasDe(de).includes(l.saida)) return d
  return { ...d, ligacoes: [...d.ligacoes.filter((x) => !(x.de === l.de && x.saida === l.saida)), l] }
}
export const desligar = (d: Desenho, de: string, saida: Saida): Desenho => ({ ...d, ligacoes: d.ligacoes.filter((l) => !(l.de === de && l.saida === saida)) })

/** Põe um passo novo a seguir a outro, sem partir o caminho que já existia. */
export function inserir(d: Desenho, tipo: TipoNo, depois?: string): { desenho: Desenho; id: string } {
  let k = d.nos.length + 1
  while (d.nos.some((n) => n.id === `n${k}`)) k++
  const n = novoNo(tipo, `n${k}`)
  const antes = d.nos.find((x) => x.id === depois && x.tipo !== 'fim')
  if (!antes) return { id: n.id, desenho: { ...d, nos: [...d.nos, { ...n, x: Math.max(...d.nos.map((m) => m.x)) + COLUNA, y: 0 }] } }
  const saida = saidasDe(antes).find((s) => !seguinte(d, antes.id, s)) ?? (antes.tipo === 'condicao' ? 'sim' : 'seguinte')
  const destino = seguinte(d, antes.id, saida)
  n.x = antes.x + (saida === 'nao' ? COLUNA : 0)
  n.y = antes.y + PASSO
  const nos = d.nos.map((m) => (m.y >= n.y - PASSO / 2 && m.id !== antes.id ? { ...m, y: m.y + PASSO } : m))
  let desenho: Desenho = ligar({ ...d, nos: [...nos, n] }, { de: antes.id, saida, para: n.id })
  if (destino) for (const s of saidasDe(n)) desenho = ligar(desenho, { de: n.id, saida: s, para: destino })
  return { desenho, id: n.id }
}
/** Retira um passo e liga os anteriores ao seguinte, quando só há um caminho possível. */
export function retirar(d: Desenho, id: string): Desenho {
  const destinos = [...new Set(d.ligacoes.filter((l) => l.de === id).map((l) => l.para))].filter((x) => x !== id)
  let r: Desenho = { nos: d.nos.filter((n) => n.id !== id), ligacoes: d.ligacoes.filter((l) => l.de !== id && l.para !== id) }
  if (destinos.length === 1) for (const l of d.ligacoes) if (l.para === id && l.de !== id) r = ligar(r, { ...l, para: destinos[0]! })
  return r
}
export const alterar = (d: Desenho, no: No): Desenho => {
  const antes = d.nos.find((n) => n.id === no.id)
  return { nos: d.nos.map((n) => (n.id === no.id ? no : n)), ligacoes: antes?.tipo === no.tipo ? d.ligacoes : d.ligacoes.filter((l) => l.de !== no.id || saidasDe(no).includes(l.saida)) }
}
export const igual = (a: Desenho, b: Desenho) => {
  const limpo = (d: Desenho) => JSON.stringify([d.nos.map(({ x: _x, y: _y, ...n }) => n).sort((m, n) => m.id.localeCompare(n.id)), d.ligacoes.map((l) => `${l.de} ${l.saida} ${l.para}`).sort()])
  return limpo(a) === limpo(b)
}
