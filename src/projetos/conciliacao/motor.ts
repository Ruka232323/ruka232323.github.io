import { atribuir, type Aresta } from './atribuicao'
import { IndiceNomes, normalizar } from './nomes'
import { combinacoes } from './subconjuntos'
import type { Centimos, Correspondencia, Definicoes, Destino, Etapa, Fatura, Movimento } from './tipos'

export interface Entrada {
  movimentos: Movimento[]
  faturas: Fatura[]
  definicoes: Definicoes
  /** Já confirmadas por uma pessoa: o motor não lhes toca. */
  fixas?: Correspondencia[]
  /** Assinaturas de sugestões recusadas, para não as repetir. */
  recusadas?: string[]
}
export interface Saida {
  sugestoes: Correspondencia[]
  /** Observações sobre movimentos que ficam por resolver. */
  avisos: Record<string, string>
}

export const assinatura = (c: Pick<Correspondencia, 'movimentos' | 'faturas'>) => `${[...c.movimentos].sort().join('+')}>${c.faturas.map((f) => f.fatura).sort().join('+')}`
export const euros = (c: Centimos) => `${c < 0 ? '-' : ''}${String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')},${String(Math.abs(c) % 100).padStart(2, '0')}\u00a0€`
const dia = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000
const dataPt = (d: string) => d.split('-').reverse().join('/')

const DESPESAS: [RegExp, string, number][] = [
  [/\b(COMISSAO|COMISSOES|COMIS|MANUTENCAO DE CONTA|DESP MANUT|ANUIDADE|CUSTO SERVICO|PORTES)\b/, 'Comissões bancárias', 95],
  [/\b(IMPOSTO DO? SELO|IMP SELO|I SELO)\b/, 'Imposto do selo', 95],
  [/\b(JUROS)\b/, 'Juros', 90],
  [/\b(ORDENADO|ORDENADOS|SALARIO|SALARIOS|VENCIMENTO|VENCIMENTOS)\b/, 'Ordenados', 88],
  [/\b(SEG SOCIAL|SEGURANCA SOCIAL|TSU)\b/, 'Segurança Social', 90],
  [/\b(PAG IVA|IRC|IRS|IMPOSTOS|PAGAMENTO AO ESTADO|DUC)\b/, 'Impostos', 88],
  [/\b(ENTRE CONTAS|CONTA PROPRIA)\b/, 'Transferência entre contas', 88],
]
const ESTORNO = /\b(EST|ESTORNO|ESTORNADO|DEVOLUCAO|DEVOL|ANULACAO|ANUL|REJEITADO|REJEITADA)\b/

export function conciliar({ movimentos, faturas, definicoes, fixas = [], recusadas = [] }: Entrada): Saida {
  const { tolerancia, comissaoMaxima } = definicoes
  const nao = new Set(recusadas)
  const livre = new Map(movimentos.map((m) => [m.id, m]))
  const porId = new Map(faturas.map((f) => [f.id, f]))
  /** O que falta pagar de cada fatura, com sinal. */
  const resto = new Map(faturas.map((f) => [f.id, f.aberto]))
  const sugestoes: Correspondencia[] = []
  const avisos: Record<string, string> = {}

  const ocupar = (c: Correspondencia) => {
    for (const m of c.movimentos) livre.delete(m)
    for (const f of c.faturas) if (resto.has(f.fatura)) resto.set(f.fatura, resto.get(f.fatura)! - f.valor)
  }
  fixas.forEach(ocupar)

  /** Regista a sugestão, a não ser que já tenha sido recusada. */
  const sugerir = (etapa: Etapa, ms: Movimento[], fs: { fatura: string; valor: Centimos }[], confianca: number, motivos: string[], extra: Partial<Correspondencia> = {}): boolean => {
    const diferenca = ms.reduce((s, m) => s + m.valor, 0) - fs.reduce((s, f) => s + f.valor, 0)
    const destino: Destino = extra.destino ?? (diferenca === 0 ? 'nenhum' : Math.abs(diferenca) <= tolerancia ? 'arredondamento' : diferenca < 0 ? 'comissao' : 'adiantamento')
    const c: Correspondencia = { id: `${etapa}:${ms.map((m) => m.id).join('+')}`, movimentos: ms.map((m) => m.id), faturas: fs, diferenca, destino, etapa, confianca: Math.max(0, Math.min(99, Math.round(confianca))), motivos, avisos: [], ...extra }
    if (nao.has(assinatura(c))) return false
    ocupar(c)
    sugestoes.push(c)
    return true
  }
  /** Quanto falta ao movimento para cobrir o alvo é aceitável como arredondamento ou comissão descontada pelo banco? */
  const aceita = (valor: Centimos, alvo: Centimos): Destino | null => {
    const d = valor - alvo
    if (d === 0) return 'nenhum'
    if (Math.abs(d) <= tolerancia) return 'arredondamento'
    // O banco só desconta comissões ao que entra. Num pagamento nosso, a comissão aparece num movimento à parte.
    return alvo > 0 && valor > 0 && d < 0 && -d <= comissaoMaxima ? 'comissao' : null
  }
  const explicaDiferenca = (d: Destino, valor: Centimos) => (d === 'nenhum' ? 'Valor igual ao cêntimo.' : d === 'arredondamento' ? `Valor com ${euros(Math.abs(valor))} de diferença, dentro da tolerância.` : `Faltam ${euros(Math.abs(valor))}: o banco pode ter descontado a comissão.`)

  // Reconhecimento de entidades no texto dos movimentos
  const nomes = new IndiceNomes(faturas.map((f) => f.entidade))
  const porEntidade = Map.groupBy(faturas, (f) => f.entidade)
  const porNif = new Map(faturas.filter((f) => f.nif.length === 9 && f.nif !== '999999990').map((f) => [f.nif, f.entidade]))
  const provas = new Map<string, Map<string, { nome: number; nif: boolean }>>()
  const provaDe = (m: Movimento) => {
    let p = provas.get(m.id)
    if (p) return p
    p = new Map([...nomes.procurar(m.descricao)].map(([n, v]) => [n, { nome: v, nif: false }]))
    for (const [x] of m.descricao.matchAll(/(?<!\d)\d{9}(?!\d)/g)) { const n = porNif.get(x); if (n) p.set(n, { nome: p.get(n)?.nome ?? 0, nif: true }) }
    provas.set(m.id, p)
    return p
  }
  const certeza = (p?: { nome: number; nif: boolean }) => (p ? (p.nif ? 1 : p.nome) : 0)
  const provaTexto = (p?: { nome: number; nif: boolean }) => (p?.nif ? 'NIF na descrição.' : p && p.nome >= 0.85 ? 'Nome na descrição.' : p && p.nome >= 0.4 ? 'Parte do nome na descrição.' : '')
  /** Entidade que o texto identifica sem ambiguidade. */
  const entidadeDe = (m: Movimento): { nome: string; certeza: number } | null => {
    const o = [...provaDe(m)].map(([nome, p]) => ({ nome, certeza: certeza(p) })).sort((a, b) => b.certeza - a.certeza)
    return o[0] && o[0].certeza >= 0.6 && (!o[1] || o[0].certeza - o[1].certeza >= 0.1) ? o[0] : null
  }

  // Referências: "FT A2026/123" pode vir escrita de muitas formas, por isso compara-se sem separadores.
  const porReferencia = new Map(faturas.map((f) => [normalizar(f.id).replaceAll(' ', ''), f]))
  const referencias = (m: Movimento): Fatura[] => {
    const t = normalizar(m.descricao).split(' ')
    const achadas = new Map<string, Fatura>()
    for (let i = 0; i < t.length; i++) {
      for (let n = Math.min(4, t.length - i); n >= 1; n--) {
        const f = porReferencia.get(t.slice(i, i + n).join(''))
        if (!f) continue
        achadas.set(f.id, f)
        // "FT A2026/101 102 103": os números soltos a seguir são da mesma série.
        const serie = f.id.slice(0, f.id.lastIndexOf('/') + 1)
        let k = i + n
        for (; k < t.length && (/^\d{1,6}$/.test(t[k]!) || t[k] === 'E'); k++) { const g = porId.get(serie + t[k]); if (g) achadas.set(g.id, g) }
        i = k - 1
        break
      }
    }
    return [...achadas.values()]
  }
  const refs = new Map(movimentos.map((m) => [m.id, referencias(m)]))

  // 1. Um movimento e o seu estorno anulam-se e não pagam nada
  const porValor = Map.groupBy(livre.values(), (m) => Math.abs(m.valor))
  for (const m of [...livre.values()]) {
    if (!livre.has(m.id) || !ESTORNO.test(normalizar(m.descricao))) continue
    const par = porValor.get(Math.abs(m.valor))!.filter((o) => livre.has(o.id) && o.valor === -m.valor && dia(o.data) <= dia(m.data) && dia(m.data) - dia(o.data) <= 15)
      .sort((a, b) => b.data.localeCompare(a.data))
    const comuns = (o: Movimento) => { const a = new Set(normalizar(m.descricao).split(' ').filter((p) => p.length > 3)); return normalizar(o.descricao).split(' ').filter((p) => a.has(p)).length }
    const o = par.sort((a, b) => comuns(b) - comuns(a))[0]
    if (!o) { avisos[m.id] = 'Parece um estorno, mas o movimento original não está neste extrato.'; continue }
    sugerir('estorno', [o, m], [], comuns(o) ? 94 : 70, [`${euros(o.valor)} em ${dataPt(o.data)} e ${euros(m.valor)} em ${dataPt(m.data)} anulam-se.`, 'A descrição do segundo indica uma devolução ou estorno.'])
  }

  // 2. Comissões, impostos e ordenados: não têm fatura
  for (const m of [...livre.values()]) {
    if (refs.get(m.id)!.length) continue
    const t = normalizar(m.descricao)
    const regra = DESPESAS.find(([r]) => r.test(t)) ?? (m.tipo === 'FEE' || m.tipo === 'SRVCHG' ? [/./, 'Comissões bancárias', 90] as const : undefined)
    if (regra) sugerir('despesa', [m], [], regra[2], [`A descrição indica ${regra[1].toLowerCase()}. Não precisa de fatura.`], { destino: 'despesa', categoria: regra[1] })
  }

  // 3. Referência da fatura no texto. As que batem ao cêntimo primeiro, para um parcial nunca ocupar o lugar de um pagamento exato.
  const comReferencia = () => [...livre.values()].filter((m) => refs.get(m.id)!.length)
  const abertas = (m: Movimento) => refs.get(m.id)!.filter((f) => Math.sign(resto.get(f.id)!) !== 0)
  const contradiz = (m: Movimento, fs: Fatura[]) => { const e = entidadeDe(m); return !!e && e.certeza >= 0.8 && fs.every((f) => certeza(provaDe(m).get(f.entidade)) < 0.4) }
  for (const passagem of ['exata', 'resto'] as const) for (const m of comReferencia()) {
    const fs = abertas(m)
    if (!fs.length) {
      if (passagem === 'resto') avisos[m.id] = `A fatura ${refs.get(m.id)!.map((f) => f.id).join(', ')} já ficou paga por outro movimento. Pode ser um pagamento em duplicado.`
      continue
    }
    const soma = fs.reduce((s, f) => s + resto.get(f.id)!, 0)
    const lista = fs.map((f) => f.id).join(', ')
    const prova = provaTexto(provaDe(m).get(fs[0]!.entidade))
    const base = [`${fs.length === 1 ? 'Referência' : `${fs.length} referências`}${prova ? ` e ${prova[0] === 'P' ? 'parte do nome' : prova.split(' ')[0] === 'NIF' ? 'NIF' : 'nome'}` : ''} na descrição.`]
    const d = aceita(m.valor, soma)
    if (passagem === 'exata') {
      if (d === null || contradiz(m, fs)) continue
      sugerir('referencia', [m], fs.map((f) => ({ fatura: f.id, valor: resto.get(f.id)! })), d === 'nenhum' ? 99 : d === 'arredondamento' ? 97 : 90, [...base, explicaDiferenca(d, m.valor - soma)])
      continue
    }
    if (Math.sign(m.valor) !== Math.sign(soma) || contradiz(m, fs)) { avisos[m.id] = `A descrição refere ${lista}, mas o valor ou o nome não correspondem. A referência pode estar cortada.`; continue }
    if (Math.abs(m.valor) < Math.abs(soma)) {
      if (fs.length === 1) {
        const parcial = /\b(PARCIAL|POR CONTA|PREST|PRESTACAO|1 2|2 2)\b/.test(normalizar(m.descricao))
        sugerir('parcial', [m], [{ fatura: fs[0]!.id, valor: m.valor }], parcial ? 92 : 80, [...base, `Paga ${euros(Math.abs(m.valor))} de ${euros(Math.abs(soma))}. Ficam ${euros(Math.abs(soma - m.valor))} em aberto.`, ...(parcial ? ['A descrição diz que é um pagamento parcial.'] : [])])
      } else avisos[m.id] = `Refere ${lista}, mas não chega para as pagar todas.`
      continue
    }
    // Sobra dinheiro: talvez pague outras faturas da mesma entidade que o texto não refere.
    const mesmas = porEntidade.get(fs[0]!.entidade)!.filter((f) => !fs.includes(f) && resto.get(f.id) !== 0 && dia(f.data) <= dia(m.data) + 3)
    const falta = m.valor - soma
    const uma = mesmas.find((f) => aceita(falta, resto.get(f.id)!) === 'nenhum')
    const varias = uma ? [uma] : combinacoes(mesmas.map((f) => resto.get(f.id)!), falta, falta).solucoes[0]?.indices.map((i) => mesmas[i]!)
    if (varias) sugerir('grupo', [m], [...fs, ...varias].map((f) => ({ fatura: f.id, valor: resto.get(f.id)! })), 86, [...base, `O que sobra é igual a ${varias.map((f) => f.id).join(', ')}, da mesma entidade.`])
    else sugerir('referencia', [m], fs.map((f) => ({ fatura: f.id, valor: resto.get(f.id)! })), 58, [...base, `Sobram ${euros(Math.abs(falta))} que não correspondem a nenhuma fatura em aberto.`], { destino: 'adiantamento' })
  }

  // 4. Valor, nome e data, com a atribuição que dá mais pontos no conjunto
  const ms = [...livre.values()]
  const disponiveis = faturas.filter((f) => resto.get(f.id) !== 0).sort((a, b) => resto.get(a.id)! - resto.get(b.id)!)
  const valores = disponiveis.map((f) => resto.get(f.id)!)
  const aPartirDe = (v: number) => { let a = 0, b = valores.length; while (a < b) { const k = (a + b) >> 1; if (valores[k]! < v) a = k + 1; else b = k } return a }
  const detalhe = new Map<string, { motivos: string[]; soValor: boolean }>()
  const arestas: Aresta[] = []
  ms.forEach((m, linha) => {
    const prova = provaDe(m)
    const texto = ` ${normalizar(m.descricao)} `
    let desta: Aresta[] = []
    for (let k = aPartirDe(m.valor - tolerancia); k < valores.length && valores[k]! <= m.valor + Math.max(tolerancia, m.valor > 0 ? comissaoMaxima : 0); k++) {
      const f = disponiveis[k]!
      const destino = aceita(m.valor, valores[k]!)
      if (destino === null) continue
      const atraso = dia(m.data) - dia(f.vencimento)
      if (dia(m.data) < dia(f.data) - 3) continue
      if (nao.has(assinatura({ movimentos: [m.id], faturas: [{ fatura: f.id, valor: 0 }] }))) continue
      const p = prova.get(f.entidade)
      const numeroSolto = f.id.slice(f.id.lastIndexOf('/') + 1)
      const temNumero = numeroSolto.length >= 3 && texto.includes(` ${numeroSolto} `)
      const distancia = Math.abs(atraso)
      const pontosData = distancia <= 5 ? 14 : distancia <= 15 ? 10 : distancia <= 30 ? 6 : distancia <= 60 ? 2 : 0
      const pontosNome = p?.nif ? 36 : p && p.nome >= 0.4 ? p.nome * 34 : 0
      const pontos = (destino === 'nenhum' ? 48 : destino === 'arredondamento' ? 42 : 30) + pontosNome + pontosData + (temNumero ? 14 : 0)
      const motivos = [explicaDiferenca(destino, m.valor - valores[k]!), provaTexto(p), temNumero ? `Número ${numeroSolto} na descrição.` : '', distancia === 0 ? 'Pago no dia do vencimento.' : distancia <= 30 ? `Pago ${distancia} ${distancia === 1 ? 'dia' : 'dias'} ${atraso > 0 ? 'depois' : 'antes'} do vencimento.` : '']
      detalhe.set(`${linha}|${k}`, { motivos: motivos.filter(Boolean), soValor: pontosNome === 0 && !temNumero })
      desta.push({ linha, coluna: k, pontos })
    }
    // Com muitas faturas do mesmo valor basta guardar as melhores: evita componentes enormes.
    if (desta.length > 12) desta = desta.sort((a, b) => b.pontos - a.pontos).slice(0, 12)
    arestas.push(...desta)
  })
  const porLinha = Map.groupBy(arestas, (a) => a.linha), porColuna = Map.groupBy(arestas, (a) => a.coluna)
  for (const a of atribuir(arestas).sort((x, y) => y.pontos - x.pontos)) {
    if (a.pontos < 55) continue
    const m = ms[a.linha]!, f = disponiveis[a.coluna]!, d = detalhe.get(`${a.linha}|${a.coluna}`)!
    const rivais = [...porLinha.get(a.linha)!, ...porColuna.get(a.coluna)!].filter((x) => x !== a && x.pontos > a.pontos - 15)
    let confianca = Math.min(97, a.pontos)
    const notas: string[] = []
    if (rivais.length) {
      confianca = Math.min(confianca, Math.max(...rivais.map((x) => x.pontos)) > a.pontos - 6 ? 68 : 80)
      const faturasIguais = porLinha.get(a.linha)!.filter((x) => rivais.includes(x)).length
      notas.push(faturasIguais ? `Há mais ${faturasIguais === 1 ? 'uma fatura possível' : `${faturasIguais} faturas possíveis`}. Esta serve melhor o conjunto dos movimentos.` : 'Outro movimento também podia pagar esta fatura.')
    }
    // Só o valor e a data: pode ser uma coincidência, por muito que batam certo.
    if (d.soValor) { confianca = Math.min(confianca, 58); notas.push('Nada na descrição confirma quem pagou.') }
    sugerir('pontuacao', [m], [{ fatura: f.id, valor: resto.get(f.id)! }], confianca, d.motivos, { avisos: notas })
  }

  // 5. Um movimento que paga várias faturas da mesma entidade, com notas de crédito pelo meio
  for (const m of [...livre.values()]) {
    if (refs.get(m.id)!.length) continue
    const e = entidadeDe(m)
    if (!e) continue
    const candidatas = porEntidade.get(e.nome)!.filter((f) => resto.get(f.id) !== 0 && dia(f.data) <= dia(m.data) + 3).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id))
    if (candidatas.length < 2) continue
    const r = combinacoes(candidatas.map((f) => resto.get(f.id)!), m.valor - tolerancia, m.valor + (m.valor > 0 ? Math.max(tolerancia, comissaoMaxima) : tolerancia))
    const validas = r.solucoes.filter((s) => aceita(m.valor, s.soma) !== null)
      // Prefere a soma exata; depois, a que salta menos faturas antigas; depois, a mais curta.
      .map((s) => ({ ...s, desvio: Math.abs(m.valor - s.soma), saltadas: s.indices[s.indices.length - 1]! + 1 - s.indices.length }))
      .sort((a, b) => a.desvio - b.desvio || a.saltadas - b.saltadas || a.indices.length - b.indices.length)
    for (const s of validas) {
      const fs = s.indices.map((i) => candidatas[i]!)
      const iguais = validas.filter((x) => x.desvio === s.desvio).length - 1
      const destino = aceita(m.valor, s.soma)!
      const nc = fs.filter((f) => Math.sign(resto.get(f.id)!) !== Math.sign(m.valor))
      const confianca = Math.min((destino === 'nenhum' ? 78 : 66) + e.certeza * 14, iguais ? 64 : r.completa ? 99 : 78)
      if (sugerir('grupo', [m], fs.map((f) => ({ fatura: f.id, valor: resto.get(f.id)! })), confianca, [
        provaTexto(provaDe(m).get(e.nome)), `${fs.length} documentos em aberto somam ${euros(Math.abs(s.soma))}.`, nc.length ? `Desconta ${nc.map((f) => f.id).join(', ')}.` : '', explicaDiferenca(destino, m.valor - s.soma),
      ].filter(Boolean), { avisos: iguais ? [`Há ${iguais === 1 ? 'outra combinação' : `outras ${iguais} combinações`} com a mesma soma. Foi escolhida a que paga primeiro as mais antigas.`] : r.completa ? [] : ['Há demasiados documentos em aberto para testar todas as combinações.'] })) break
    }
  }

  // 6. Uma fatura paga por vários movimentos
  const dela = new Map<string, Movimento[]>()
  for (const m of livre.values()) { const e = refs.get(m.id)!.length ? null : entidadeDe(m); if (e) dela.set(e.nome, [...(dela.get(e.nome) ?? []), m]) }
  for (const [entidade, lista] of dela) {
    if (lista.length < 2) continue
    for (const f of porEntidade.get(entidade)!.filter((x) => resto.get(x.id) !== 0)) {
      const v = resto.get(f.id)!
      const candidatos = lista.filter((m) => livre.has(m.id) && Math.sign(m.valor) === Math.sign(v) && dia(m.data) >= dia(f.data) - 3)
      const s = combinacoes(candidatos.map((m) => m.valor), v - tolerancia, v + tolerancia, { maxTamanho: 6 })
      if (s.solucoes.length) sugerir('prestacoes', s.solucoes[0]!.indices.map((i) => candidatos[i]!), [{ fatura: f.id, valor: v }], s.solucoes.length > 1 ? 62 : 87, [`${s.solucoes[0]!.indices.length} movimentos de ${entidade} somam o valor de ${f.id}.`])
    }
  }

  // 7. Pagamento por conta de uma fatura maior, sem referência
  for (const m of [...livre.values()]) {
    if (refs.get(m.id)!.length) continue
    const e = entidadeDe(m)
    if (!e) continue
    const maiores = porEntidade.get(e.nome)!.filter((f) => { const r = resto.get(f.id)!; return Math.sign(r) === Math.sign(m.valor) && Math.abs(r) > Math.abs(m.valor) && dia(f.data) <= dia(m.data) + 3 }).sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    const f = maiores[0]
    if (!f) { avisos[m.id] ??= `A descrição aponta para ${e.nome}, mas nenhum conjunto de faturas em aberto dá este valor.`; continue }
    const r = resto.get(f.id)!
    sugerir('parcial', [m], [{ fatura: f.id, valor: m.valor }], maiores.length === 1 ? 66 : 45, [provaTexto(provaDe(m).get(e.nome)), `Paga ${euros(Math.abs(m.valor))} de ${euros(Math.abs(r))}. Ficam ${euros(Math.abs(r - m.valor))} em aberto.`], { avisos: maiores.length > 1 ? [`Há ${maiores.length} faturas maiores desta entidade. Foi escolhida a mais antiga.`] : [] })
  }

  // Movimentos iguais no mesmo dia que ficaram por resolver
  for (const m of livre.values()) {
    const gemeo = porValor.get(Math.abs(m.valor))?.find((o) => o.id !== m.id && o.valor === m.valor && o.data === m.data && normalizar(o.descricao) === normalizar(m.descricao))
    if (gemeo) avisos[m.id] = 'Há outro movimento igual no mesmo dia. Pode ser um pagamento em duplicado.'
  }
  for (const id of Object.keys(avisos)) if (!livre.has(id)) delete avisos[id]
  return { sugestoes: sugestoes.sort((a, b) => b.confianca - a.confianca), avisos }
}
