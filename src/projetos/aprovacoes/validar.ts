import { escolher } from './motor'
import { CATEGORIAS, DEPARTAMENTOS, FUNCOES, NOME_SAIDA, saidasDe, seguinte, tituloNo, type Desenho, type No, type Organizacao } from './modelo'

export interface Problema { nivel: 'erro' | 'aviso'; no?: string; texto: string }

/** O que se sabe sobre um pedido que chegou a um certo ponto do desenho. */
interface Restricao { min: number; max: number; departamento: string[]; categoria: string[] }
const LIVRE: Restricao = { min: 0, max: Infinity, departamento: [...DEPARTAMENTOS], categoria: [...CATEGORIAS] }
const possivel = (r: Restricao) => r.min < r.max && r.departamento.length > 0 && r.categoria.length > 0
function apertar(r: Restricao, n: Extract<No, { tipo: 'condicao' }>, sim: boolean): Restricao {
  if (n.campo === 'valor') return sim ? { ...r, min: Math.max(r.min, Number(n.valor)) } : { ...r, max: Math.min(r.max, Number(n.valor)) }
  return { ...r, [n.campo]: r[n.campo].filter((x) => (x === n.valor) === sim) }
}

/** Encontra um ciclo e devolve os passos que o formam, pela ordem em que se repetem. */
export function ciclo(d: Desenho): string[] | null {
  const estado = new Map<string, 'aberto' | 'fechado'>()
  const pilha: string[] = []
  const visitar = (id: string): string[] | null => {
    if (estado.get(id) === 'fechado') return null
    if (estado.get(id) === 'aberto') return pilha.slice(pilha.indexOf(id))
    estado.set(id, 'aberto'); pilha.push(id)
    for (const l of d.ligacoes) if (l.de === id) { const c = visitar(l.para); if (c) return c }
    pilha.pop(); estado.set(id, 'fechado')
    return null
  }
  for (const n of d.nos) { const c = visitar(n.id); if (c) return c }
  return null
}

const lista = (v: string[]) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} e ${v.at(-1)}`)

/** Erros impedem a publicação. Avisos apontam situações legítimas mas provavelmente esquecidas. */
export function validar(d: Desenho, org: Organizacao, agora = new Date()): Problema[] {
  const p: Problema[] = []
  const erro = (texto: string, no?: string) => p.push({ nivel: 'erro', texto, no })
  const aviso = (texto: string, no?: string) => p.push({ nivel: 'aviso', texto, no })
  const inicios = d.nos.filter((n) => n.tipo === 'inicio')
  if (inicios.length !== 1) erro(inicios.length ? 'Só pode haver um início.' : 'Falta o início do fluxo.', inicios[1]?.id)
  if (!d.nos.some((n) => n.tipo === 'fim')) erro('Falta um passo de fim.')

  for (const n of d.nos) {
    const nome = tituloNo(n)
    for (const s of saidasDe(n)) {
      const destino = seguinte(d, n.id, s)
      if (destino && d.nos.some((x) => x.id === destino)) continue
      if (n.tipo === 'condicao') erro(`A condição "${nome}" não diz o que acontece ${s === 'sim' ? 'quando se verifica' : 'quando não se verifica'}. Ligue a saída "${NOME_SAIDA[s]}".`, n.id)
      else erro(`Depois de "${nome}" não há mais nada. Ligue este passo ao seguinte ou ao fim.`, n.id)
    }
    if (n.tipo === 'condicao') {
      if (n.campo === 'valor' ? !(n.valor.trim() !== '' && Number(n.valor) >= 0) : !(n.campo === 'departamento' ? DEPARTAMENTOS : CATEGORIAS).some((x) => x === n.valor)) erro('Escolha o valor com que esta condição compara.', n.id)
    }
    if (n.tipo === 'aprovacao' || n.tipo === 'paralelo') {
      if (!(Number.isInteger(n.prazo) && n.prazo >= 1 && n.prazo <= 60)) erro(`O prazo de "${nome}" tem de estar entre 1 e 60 dias úteis.`, n.id)
      const funcoes = n.tipo === 'paralelo' ? n.funcoes : [n.funcao]
      if (n.tipo === 'paralelo' && new Set(funcoes).size < 2) erro('Uma aprovação em paralelo precisa de pelo menos duas funções diferentes.', n.id)
      for (const f of funcoes) if (f !== 'superior' && !org.pessoas.some((x) => x.funcao === f)) erro(`Ninguém tem a função ${FUNCOES[f] ?? 'indicada'}.`, n.id)
    }
  }

  const volta = ciclo(d)
  if (volta) erro(`O fluxo anda em círculo: ${lista(volta.map((id) => `"${tituloNo(d.nos.find((n) => n.id === id)!)}"`))} ${volta.length === 1 ? 'volta a si próprio' : 'repetem-se sem fim'}. Para pedir correções, use Devolver na decisão.`, volta.at(-1))

  const alcancados = new Set<string>()
  const fila = inicios[0] ? [inicios[0].id] : []
  for (let id = fila.pop(); id; id = fila.pop()) if (!alcancados.has(id)) { alcancados.add(id); fila.push(...d.ligacoes.filter((l) => l.de === id).map((l) => l.para)) }
  if (inicios.length) for (const n of d.nos) if (n.tipo !== 'inicio' && !alcancados.has(n.id)) erro(`Nenhum caminho chega a "${tituloNo(n)}". Ligue-o a um passo anterior ou elimine-o.`, n.id)
  if (p.some((x) => x.nivel === 'erro')) return p

  // Sem erros, percorre cada caminho com o que as condições anteriores já garantem.
  const usadas = new Set<string>()
  let semAprovacao: Restricao | null = null, caminhos = 0
  const andar = (id: string, r: Restricao, aprovado: boolean) => {
    if (caminhos > 5000) return
    const n = d.nos.find((x) => x.id === id)!
    if (n.tipo === 'fim') { caminhos++; if (!aprovado) semAprovacao ??= r; return }
    for (const s of saidasDe(n)) {
      const novo = n.tipo === 'condicao' ? apertar(r, n, s === 'sim') : r
      if (!possivel(novo)) continue
      usadas.add(`${id} ${s}`)
      andar(seguinte(d, id, s)!, novo, aprovado || n.tipo === 'aprovacao' || n.tipo === 'paralelo')
    }
  }
  andar(inicios[0]!.id, LIVRE, false)
  if (caminhos <= 5000) for (const n of d.nos) if (n.tipo === 'condicao') for (const s of saidasDe(n)) if (!usadas.has(`${n.id} ${s}`)) aviso(`A saída "${NOME_SAIDA[s]}" de "${tituloNo(n)}" nunca acontece: as condições anteriores já a excluem.`, n.id)
  if (semAprovacao) aviso('Há um caminho até ao fim sem nenhuma aprovação.', seguinte(d, inicios[0]!.id, 'seguinte'))

  const semAusencias = { ...org, ausencias: [] }
  for (const n of d.nos) if (n.tipo === 'aprovacao' || n.tipo === 'paralelo') {
    const presos = org.pessoas.filter((quem) => {
      const ja: string[] = []
      return (n.tipo === 'paralelo' ? n.funcoes : [n.funcao]).some((f) => { const e = escolher(semAusencias, f, n.substituto, quem.id, agora, ja); if (e) ja.push(e.pessoa); return !e })
    })
    if (presos.length) aviso(`Num pedido de ${lista(presos.map((x) => x.nome))}, "${tituloNo(n)}" fica sem quem decida. Indique outro substituto.`, n.id)
  }
  return p
}
