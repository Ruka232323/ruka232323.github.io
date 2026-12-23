import { problema, REGRAS, serve, type IdRegra } from './regras'
import { iguais, mostrar, vazia, type Celula, type Tabela, type TipoColuna } from './tipos'

export interface Alteracao { linha: number; coluna: number; regra: IdRegra | 'manual'; antes: Celula; depois: Celula }
export interface Pendente { linha: number; coluna: number; valor: Celula; problema: string }
/** Tudo o que a pessoa decidiu. O resultado é sempre recalculado do original, por isso desfazer é só retirar. */
export interface Plano {
  tipos: TipoColuna[]
  desligadas: IdRegra[]
  /** `regra:linha:coluna` que não deve ser aplicada. */
  excecoes: string[]
  /** `linha:coluna` com o valor escrito à mão. */
  edicoes: Record<string, string>
}
export interface Limpeza { linhas: Celula[][]; alteracoes: Alteracao[]; pendentes: Pendente[] }
export const chaveExcecao = (regra: string, linha: number, coluna: number) => `${regra}:${linha}:${coluna}`

export function limpar(t: Tabela, plano: Plano): Limpeza {
  const excecoes = new Set(plano.excecoes)
  const porColuna = plano.tipos.map((tipo) => REGRAS.filter((r) => serve(r, tipo) && !plano.desligadas.includes(r.id)))
  const alteracoes: Alteracao[] = [], pendentes: Pendente[] = []
  const linhas = t.linhas.map((original, i) => original.map((bruto, c) => {
    const tipo = plano.tipos[c]!
    let v = bruto
    for (const r of porColuna[c]!) {
      if (v === null) break
      if (excecoes.size && excecoes.has(chaveExcecao(r.id, i, c))) continue
      const novo = r.aplicar(v)
      if (!iguais(novo, v)) { alteracoes.push({ linha: i, coluna: c, regra: r.id, antes: v, depois: novo }); v = novo }
    }
    const escrito = plano.edicoes[`${i}:${c}`]
    if (escrito !== undefined) {
      let novo: Celula = escrito.trim() === '' ? null : escrito.trim()
      for (const r of REGRAS) if (novo !== null && serve(r, tipo)) novo = r.aplicar(novo)
      if (!iguais(novo, v)) { alteracoes.push({ linha: i, coluna: c, regra: 'manual', antes: v, depois: novo }); v = novo }
    }
    const p = problema(v, tipo)
    if (p) pendentes.push({ linha: i, coluna: c, valor: v, problema: p })
    return v
  }))
  return { linhas, alteracoes, pendentes }
}

export interface PerfilColuna { preenchidas: number; distintas: number; alteradas: number; pendentes: number; problemas: { nome: string; n: number }[]; amostra: string[] }
export function perfis(t: Tabela, l: Limpeza): PerfilColuna[] {
  const nomes = new Map<string, string>(REGRAS.map((r) => [r.id, ({ vazios: 'marcas de vazio', espacos: 'espaços a mais', maiusculas: 'maiúsculas', nif: 'formato do NIF', telefone: 'formato do telefone', email: 'erros no e-mail', data: 'datas por converter', codigo_postal: 'formato do código postal', localidade: 'localidade mal escrita', valor: 'números em texto' } satisfies Record<IdRegra, string>)[r.id]]))
  return t.cabecalhos.map((_, c) => {
    const cheias = t.linhas.map((x) => x[c] ?? null).filter((v) => !vazia(v))
    const contagem = new Map<string, number>()
    const mexidas = new Set<number>()
    for (const a of l.alteracoes) if (a.coluna === c) { mexidas.add(a.linha); if (a.regra !== 'manual') { const n = nomes.get(a.regra)!; contagem.set(n, (contagem.get(n) ?? 0) + 1) } }
    const p = l.pendentes.filter((x) => x.coluna === c)
    return {
      preenchidas: cheias.length, distintas: new Set(cheias.map((v) => JSON.stringify(v))).size, alteradas: mexidas.size, pendentes: p.length,
      problemas: [...contagem].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
      amostra: cheias.slice(0, 3).map(mostrar),
    }
  })
}
