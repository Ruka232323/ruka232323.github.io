import { nifValido } from '../../../comum/nif'
import { fonetica, jaroWinkler, palavras, umaGralha } from './semelhanca'
import { eData, mostrar, semAcentos, vazia, type Celula, type TipoColuna } from './tipos'

export interface CampoComparado { campo: string; semelhanca: number; peso: number; motivo: string }
export interface Par { a: number; b: number; pontos: number; campos: CampoComparado[] }
export interface Grupo { id: string; linhas: number[]; pontos: number; certeza: 'alta' | 'media'; pares: Par[] }
export interface Procura { grupos: Grupo[]; comparacoes: number; possiveis: number }

export const LIMIAR = 0.7
export const LIMIAR_ALTO = 0.88
/** Blocos maiores do que isto não distinguem ninguém e seriam caros. */
const BLOCO_MAXIMO = 80

interface Ficha { linha: number; nome: string[]; som: string[]; nif: string; nifOk: boolean; telefone: string; email: string; morada: string; cp: string; localidade: string }
const texto = (v: Celula | undefined) => (v === undefined ? '' : mostrar(v))
function fichas(linhas: Celula[][], tipos: TipoColuna[]): Ficha[] {
  const col = (t: TipoColuna) => tipos.indexOf(t)
  const [n, nf, tl, em, mo, cp, lo] = (['nome', 'nif', 'telefone', 'email', 'morada', 'codigo_postal', 'localidade'] as const).map(col)
  return linhas.map((l, linha) => {
    const nome = palavras(texto(l[n!])), nif = texto(l[nf!]).replace(/\D/g, '')
    return {
      linha, nome, som: nome.map(fonetica), nif, nifOk: nifValido(nif), telefone: texto(l[tl!]).replace(/\D/g, '').slice(-9), email: texto(l[em!]).toLowerCase(),
      morada: semAcentos(texto(l[mo!])).toLowerCase().replace(/^(rua|r|avenida|av|travessa|largo)\b\.?/, '').replace(/[^a-z0-9]+/g, ' ').trim(), cp: texto(l[cp!]), localidade: semAcentos(texto(l[lo!])).toLowerCase(),
    }
  })
}

/** Só se comparam fichas que partilhem pelo menos uma destas chaves. */
function chaves(f: Ficha): string[] {
  const k: string[] = []
  if (f.nif.length === 9) k.push(`n${f.nif}`)
  if (f.telefone.length === 9) k.push(`t${f.telefone}`)
  if (f.email.includes('@')) k.push(`e${f.email}`)
  if (f.som.length) {
    const p = f.som[0]!, u = f.som.at(-1)!
    k.push(`s${[p, u].sort().join('+')}`)
    if (f.cp.length === 8) { k.push(`c${f.cp}${p.slice(0, 2)}`); k.push(`c${f.cp}${u.slice(0, 2)}`) }
  }
  return [...new Set(k)]
}

export function compararNomes(a: string[], b: string[]): { semelhanca: number; motivo: string } {
  if (!a.length || !b.length) return { semelhanca: 0, motivo: 'Falta o nome' }
  const ta = a.join(' '), tb = b.join(' ')
  if (ta === tb) return { semelhanca: 1, motivo: 'Nome igual' }
  const sa = a.map(fonetica), sb = b.map(fonetica)
  if (sa.join(' ') === sb.join(' ')) return { semelhanca: 0.97, motivo: 'Soa igual, escrito de outra forma' }
  if ([...sa].sort().join(' ') === [...sb].sort().join(' ')) return { semelhanca: 0.95, motivo: 'Mesmas palavras por outra ordem' }
  const junto = (ps: string[], sons: string[]) => ps.map((palavra, i) => ({ palavra, som: sons[i]! }))
  const fa = junto(a, sa), fb = junto(b, sb)
  const [menos, mais] = fa.length <= fb.length ? [fa, fb] : [fb, fa]
  // Compara palavra a palavra; uma inicial conta como a palavra que abrevia.
  type Parte = (typeof fa)[number]
  const nota = (x: Parte, y: Parte) => (x.palavra.length === 1 || y.palavra.length === 1 ? (x.palavra[0] === y.palavra[0] ? 0.9 : 0) : jaroWinkler(x.som, y.som))
  const livres = [...mais]
  let soma = 0
  for (const x of menos) {
    let k = 0
    for (let i = 1; i < livres.length; i++) if (nota(x, livres[i]!) > nota(x, livres[k]!)) k = i
    soma += nota(x, livres[k]!)
    livres.splice(k, 1)
  }
  const media = soma / menos.length
  if (menos.length >= 2 && media >= 0.97 && menos.length < mais.length) return { semelhanca: 0.92, motivo: 'Um dos nomes está abreviado' }
  // O primeiro nome distingue pessoas da mesma família.
  const primeiro = Math.max(nota(fa[0]!, fb[0]!), nota(fa[0]!, fb.at(-1)!), nota(fa.at(-1)!, fb[0]!))
  const s = Math.min(media, menos.length === mais.length ? 1 : 0.92, primeiro < 0.8 ? 0.6 : 1)
  return { semelhanca: s, motivo: s >= 0.9 ? 'Nome quase igual' : s >= 0.75 ? 'Nome parecido' : 'Nome diferente' }
}

export function comparar(a: Ficha, b: Ficha): Par {
  const campos: CampoComparado[] = []
  const comNome = a.nome.length > 0 && b.nome.length > 0
  const nome = compararNomes(a.nome, b.nome)
  if (comNome) campos.push({ campo: 'Nome', peso: 32, ...nome })
  let teto = !comNome ? 0.8 : nome.semelhanca < 0.75 ? 0.62 : 1
  if (a.nif && b.nif) {
    if (a.nif === b.nif) campos.push({ campo: 'NIF', semelhanca: 1, peso: 36, motivo: 'NIF igual' })
    else if (umaGralha(a.nif, b.nif) && !(a.nifOk && b.nifOk)) campos.push({ campo: 'NIF', semelhanca: 0.85, peso: 24, motivo: 'Um algarismo de diferença, e um dos NIF não é válido' })
    else if (a.nifOk && b.nifOk) { campos.push({ campo: 'NIF', semelhanca: 0, peso: 36, motivo: 'Dois NIF válidos e diferentes' }); teto = Math.min(teto, 0.5) }
    // Um NIF inválido está errado de certeza, por isso não prova que sejam pessoas diferentes.
    else campos.push({ campo: 'NIF', semelhanca: 0, peso: 12, motivo: 'NIF diferente, mas um deles não é válido' })
  }
  // Um contacto que mudou diz menos do que um contacto que se manteve.
  if (a.telefone && b.telefone) { const s = a.telefone === b.telefone; campos.push({ campo: 'Telefone', semelhanca: s ? 1 : 0, peso: s ? 18 : 7, motivo: s ? 'Telefone igual' : 'Telefone diferente' }) }
  if (a.email && b.email) {
    const s = a.email === b.email, g = !s && umaGralha(a.email, b.email)
    campos.push({ campo: 'E-mail', semelhanca: s ? 1 : g ? 0.9 : 0, peso: s || g ? 18 : 7, motivo: s ? 'E-mail igual' : g ? 'E-mail com uma letra de diferença' : 'E-mail diferente' })
  }
  if (a.morada && b.morada) { const s = jaroWinkler(a.morada, b.morada); const m = s >= 0.88; campos.push({ campo: 'Morada', semelhanca: m ? s : 0, peso: m ? 10 : 6, motivo: s === 1 ? 'Morada igual' : m ? 'Morada parecida' : 'Morada diferente' }) }
  if (a.cp && b.cp) { const s = a.cp === b.cp; campos.push({ campo: 'Código postal', semelhanca: s ? 1 : 0, peso: 5, motivo: s ? 'Código postal igual' : 'Código postal diferente' }) }
  else if (a.localidade && b.localidade) { const s = a.localidade === b.localidade; campos.push({ campo: 'Localidade', semelhanca: s ? 1 : 0, peso: 4, motivo: s ? 'Localidade igual' : 'Localidade diferente' }) }
  // Só o nome não chega: tem de haver outro dado a confirmar.
  if (!campos.some((c) => c.campo !== 'Nome' && c.campo !== 'Localidade' && c.semelhanca >= 0.85)) teto = Math.min(teto, 0.65)
  const total = campos.reduce((s, c) => s + c.peso, 0)
  // O mesmo nome com o mesmo telefone ou e-mail merece sempre ser visto por alguém, mesmo que a morada tenha mudado.
  const contacto = campos.some((c) => (c.campo === 'Telefone' || c.campo === 'E-mail') && c.semelhanca === 1)
  const chao = nome.semelhanca >= 0.9 && contacto ? 0.72 : 0
  const pontos = Math.min(teto, Math.max(chao, campos.reduce((s, c) => s + c.peso * c.semelhanca, 0) / total))
  return { a: a.linha, b: b.linha, pontos, campos }
}

export function procurarDuplicados(linhas: Celula[][], tipos: TipoColuna[]): Procura {
  const fs = fichas(linhas, tipos)
  const blocos = new Map<string, number[]>()
  fs.forEach((f, i) => { for (const k of chaves(f)) { const b = blocos.get(k); if (b) b.push(i); else blocos.set(k, [i]) } })
  const vistos = new Set<number>(), pares: Par[] = []
  for (const b of blocos.values()) {
    if (b.length < 2 || b.length > BLOCO_MAXIMO) continue
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const id = b[i]! * fs.length + b[j]!
      if (vistos.has(id)) continue
      vistos.add(id)
      const p = comparar(fs[b[i]!]!, fs[b[j]!]!)
      if (p.pontos >= LIMIAR) pares.push(p)
    }
  }
  pares.sort((x, y) => y.pontos - x.pontos || x.a - y.a || x.b - y.b)

  // União de conjuntos, dos pares mais fortes para os mais fracos. Dois NIF válidos diferentes nunca ficam no mesmo grupo.
  const pai = fs.map((_, i) => i)
  const nifs = fs.map((f) => (f.nifOk ? f.nif : ''))
  const raiz = (i: number): number => { while (pai[i] !== i) { pai[i] = pai[pai[i]!]!; i = pai[i]! } return i }
  const usados: Par[] = []
  for (const p of pares) {
    const ra = raiz(p.a), rb = raiz(p.b)
    if (ra !== rb) {
      if (nifs[ra] && nifs[rb] && nifs[ra] !== nifs[rb]) continue
      const [fica, sai] = ra < rb ? [ra, rb] : [rb, ra]
      pai[sai] = fica
      nifs[fica] ||= nifs[sai]!
    }
    usados.push(p)
  }
  const grupos = new Map<number, Par[]>()
  for (const p of usados) { const r = raiz(p.a); const g = grupos.get(r); if (g) g.push(p); else grupos.set(r, [p]) }
  const lista = [...grupos.values()].map((ps): Grupo => {
    const membros = [...new Set(ps.flatMap((p) => [p.a, p.b]))].sort((a, b) => a - b)
    // O grupo vale tanto como o membro com a ligação mais fraca.
    const pontos = Math.min(...membros.map((m) => Math.max(...ps.filter((p) => p.a === m || p.b === m).map((p) => p.pontos))))
    return { id: membros.join('-'), linhas: membros, pontos, certeza: pontos >= LIMIAR_ALTO ? 'alta' : 'media', pares: ps }
  }).sort((a, b) => b.pontos - a.pontos || a.linhas[0]! - b.linhas[0]!)
  return { grupos: lista, comparacoes: vistos.size, possiveis: (fs.length * (fs.length - 1)) / 2 }
}

/** Linha de onde vem o valor que fica, ou a soma das linhas (só em valores). */
export type Escolha = number | 'soma'
/** Proposta por campo: válido primeiro, depois o mais repetido, o mais completo e o mais recente na lista. */
export function sugerir(linhas: Celula[][], membros: number[], coluna: number, tipo: TipoColuna, cabecalho: string, comProblema: (linha: number, coluna: number) => boolean): Escolha {
  const cheios = membros.filter((m) => !vazia(linhas[m]![coluna]!))
  if (!cheios.length) return membros[0]!
  if (tipo === 'valor' && cheios.length > 1 && /total|compra|fatur|venda/i.test(cabecalho) && cheios.every((m) => typeof linhas[m]![coluna] === 'number')) return 'soma'
  const v = (m: number) => linhas[m]![coluna]!
  // Numa data como "cliente desde", interessa a mais antiga; no código, o primeiro que foi dado.
  if (tipo === 'data') { const datas = cheios.filter((m) => eData(v(m))); if (datas.length) return datas.reduce((a, b) => ((v(a) as { iso: string }).iso <= (v(b) as { iso: string }).iso ? a : b)) }
  if (tipo === 'codigo') return cheios[0]!
  const invertido = (m: number) => tipo === 'nome' && /^[^,]+,(?!\s*(lda|s\.?a))/i.test(mostrar(v(m)))
  const nota = (m: number) => (comProblema(m, coluna) || invertido(m) ? 0 : 1e6) + cheios.filter((x) => mostrar(v(x)) === mostrar(v(m))).length * 1e3 + (tipo === 'nome' || tipo === 'morada' || tipo === 'localidade' ? mostrar(v(m)).length + (semAcentos(mostrar(v(m))) !== mostrar(v(m)) ? 2 : 0) : 0)
  return cheios.reduce((a, b) => (nota(b) >= nota(a) ? b : a))
}
