import { procurarDuplicados, sugerir, type Procura } from './nucleo/duplicados'
import { escreverExemplo, gerarExemplo } from './nucleo/exemplo'
import { escreverXlsx, verificarXlsx } from './nucleo/exportar'
import { abrirCsv, abrirXlsx, ErroFicheiro, type OpcoesLeitura } from './nucleo/ficheiro'
import { limpar, perfis, type Limpeza, type Plano } from './nucleo/limpar'
import { reconhecer } from './nucleo/reconhecer'
import { construir } from './nucleo/resultado'
import { eData, mostrar, type Tabela } from './nucleo/tipos'
import { POR_PAGINA, type Aberto, type Analise, type ItemAlteracao, type Pedido } from './protocolo'

let bytes: Uint8Array | null = null
let tabela: Tabela | null = null
let plano: Plano | null = null
let limpeza: Limpeza | null = null
let procura: Procura | null = null

const criador = async () => { const { default: ExcelJS } = await import('exceljs'); return () => new ExcelJS.Workbook() }
async function abrir(nome: string, b: Uint8Array, o: OpcoesLeitura): Promise<Aberto> {
  const zip = b[0] === 0x50 && b[1] === 0x4b, antigo = b[0] === 0xd0 && b[1] === 0xcf
  // Decide pelo conteúdo e não pela extensão, que pode estar trocada.
  const t = zip || antigo ? await abrirXlsx(nome, b, await criador(), o) : abrirCsv(nome, b, o)
  bytes = b; tabela = t; plano = limpeza = procura = null
  return { nome: t.nome, folha: t.folha, folhas: t.folhas, cabecalhos: t.cabecalhos, cabecalho: t.cabecalho, separador: t.separador, codificacao: t.codificacao, total: t.linhas.length, inicio: t.inicio, avisos: t.avisos, reconhecidos: t.cabecalhos.map((h, c) => reconhecer(h, t.linhas.map((l) => l[c]!))) }
}
function analisar(p: Plano): Analise {
  const t = tabela!
  plano = p
  const l = limpeza = limpar(t, p)
  const d = procura = procurarDuplicados(l.linhas, p.tipos)
  const maus = new Set(l.pendentes.map((x) => `${x.linha}:${x.coluna}`))
  const porRegra: Analise['porRegra'] = {}
  const celulas = new Set<number>()
  for (const a of l.alteracoes) { porRegra[a.regra] = (porRegra[a.regra] ?? 0) + 1; celulas.add(a.linha * 100 + a.coluna) }
  const nome = p.tipos.indexOf('nome')
  return {
    perfis: perfis(t, l), porRegra, corrigidas: celulas.size, totalPendentes: l.pendentes.length,
    pendentes: l.pendentes.slice(0, 300).map((x) => ({ ...x, numero: t.numeros[x.linha]!, nome: nome < 0 ? '' : mostrar(l.linhas[x.linha]![nome]!) })),
    comparacoes: d.comparacoes, possiveis: d.possiveis,
    grupos: d.grupos.map((g) => ({
      ...g, linhas: g.linhas.map((i) => ({ indice: i, numero: t.numeros[i]!, valores: l.linhas[i]! })),
      sugestao: Object.fromEntries(p.tipos.map((tipo, c) => [c, sugerir(l.linhas, g.linhas, c, tipo, t.cabecalhos[c]!, (i, k) => maus.has(`${i}:${k}`))])),
    })),
  }
}
function alteracoes(q: Extract<Pedido, { tipo: 'alteracoes' }>): { total: number; itens: ItemAlteracao[] } {
  const t = tabela!, doRegra = limpeza!.alteracoes.filter((a) => a.regra === q.regra && (q.coluna === null || a.coluna === q.coluna))
  const itens: ItemAlteracao[] = doRegra.map((a) => ({ linha: a.linha, numero: t.numeros[a.linha]!, coluna: a.coluna, antes: a.antes, depois: a.depois, desfeita: false }))
  for (const e of plano!.excecoes) {
    const [r, l, c] = e.split(':')
    const linha = Number(l), coluna = Number(c)
    if (r !== q.regra || (q.coluna !== null && coluna !== q.coluna)) continue
    itens.push({ linha, numero: t.numeros[linha]!, coluna, antes: t.linhas[linha]![coluna]!, depois: limpeza!.linhas[linha]![coluna]!, desfeita: true })
  }
  itens.sort((a, b) => a.linha - b.linha || a.coluna - b.coluna)
  return { total: itens.length, itens: itens.slice(q.pagina * POR_PAGINA, (q.pagina + 1) * POR_PAGINA) }
}

async function responder(q: Pedido): Promise<unknown> {
  switch (q.tipo) {
    case 'exemplo': return abrir('clientes-exemplo.xlsx', await escreverExemplo(gerarExemplo(), await criador()), {})
    case 'ficheiroExemplo': return escreverExemplo(gerarExemplo(), await criador())
    case 'abrir': return abrir(q.nome, q.bytes ?? bytes!, q.opcoes)
    case 'analisar': return analisar(q.plano)
    case 'alteracoes': return alteracoes(q)
    default: {
      const r = construir(tabela!, limpeza!, plano!.tipos, procura!.grupos, q.decisoes, q.opcoes)
      if (q.tipo === 'gerar') {
        const criar = await criador()
        const saida = await escreverXlsx(r, criar)
        return { bytes: saida, verificado: await verificarXlsx(saida, r, criar) }
      }
      const motivos = Map.groupBy(r.rejeitados, (x) => (x.motivo.startsWith('Duplicado') ? 'Duplicado' : x.motivo.split(':')[0]!))
      return {
        limpas: r.limpos.length, rejeitadas: r.rejeitados.length, registo: r.registo.length, juntos: r.gruposJuntos, tipos: r.tipos,
        amostra: r.limpos.slice(0, 30).map((x) => ({ linha: x.linha, valores: x.valores.map((v) => (eData(v) ? { iso: v.iso } : v)), porConfirmar: x.porConfirmar.map((p) => p.coluna) })),
        motivos: [...motivos].map(([motivo, v]) => ({ motivo, n: v.length })).sort((a, b) => b.n - a.n),
      }
    }
  }
}

// Um pedido de cada vez, pela ordem de chegada: cada um depende do estado deixado pelo anterior.
let fila: Promise<unknown> = Promise.resolve()
self.onmessage = (e: MessageEvent<{ id: number; pedido: Pedido }>) => {
  const { id, pedido } = e.data
  fila = fila.then(() => responder(pedido)).then(
    (resposta) => self.postMessage({ id, resposta }),
    (erro: unknown) => {
      if (!(erro instanceof ErroFicheiro)) console.error(erro)
      self.postMessage({ id, erro: erro instanceof ErroFicheiro ? erro.message : 'Ocorreu um erro inesperado ao tratar o ficheiro.' })
    },
  )
}
