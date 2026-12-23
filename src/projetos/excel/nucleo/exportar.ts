import type { Workbook, Worksheet } from 'exceljs'
import type { Resultado } from './resultado'
import { eData, mostrar, type Celula, type TipoColuna } from './tipos'

export const FOLHAS = ['Dados limpos', 'Registo de alterações', 'Rejeitados'] as const
const COR = { cabeca: 'FF0D5C6E', aviso: 'FFFDF0D3', linha: 'FFD8DFE4' }

/** Tudo é escrito como valor, nunca como fórmula, mesmo que o texto comece por "=". */
const paraExcel = (v: Celula) => (eData(v) ? new Date(`${v.iso}T00:00:00Z`) : v)
const formato = (t: TipoColuna) => (t === 'data' ? 'dd/mm/yyyy' : t === 'valor' ? '#,##0.00' : t === 'nif' || t === 'telefone' || t === 'codigo_postal' ? '@' : undefined)

function preparar(f: Worksheet, larguras: number[]) {
  const cabeca = f.getRow(1)
  cabeca.height = 22
  cabeca.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR.cabeca } }
    c.alignment = { vertical: 'middle', horizontal: 'left' }
  })
  f.views = [{ state: 'frozen', ySplit: 1 }]
  f.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, f.rowCount), column: larguras.length } }
  f.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' }
  larguras.forEach((l, i) => { f.getColumn(i + 1).width = Math.min(48, Math.max(10, l + 3)) })
}
const maior = (cabecalho: string, valores: Celula[]) => valores.reduce<number>((m, v) => Math.max(m, mostrar(v).length), cabecalho.length)

export async function escreverXlsx(r: Resultado, criar: () => Workbook, agora = new Date()): Promise<Uint8Array> {
  const livro = criar()
  livro.created = agora

  const dados = livro.addWorksheet(FOLHAS[0])
  const cabecalhos = [...r.cabecalhos, 'Por confirmar']
  dados.addRow(cabecalhos)
  for (const l of r.limpos) {
    const linha = dados.addRow([...l.valores.map(paraExcel), l.porConfirmar.map((p) => `${r.cabecalhos[p.coluna]}: ${p.problema}`).join('; ') || null])
    for (const p of l.porConfirmar) linha.getCell(p.coluna + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COR.aviso } }
  }
  r.tipos.forEach((t, c) => {
    const f = formato(t)
    if (f) dados.getColumn(c + 1).numFmt = f
    if (t === 'valor' || t === 'data') dados.getColumn(c + 1).alignment = { horizontal: 'right' }
  })
  preparar(dados, [...r.cabecalhos.map((h, c) => maior(h, r.limpos.map((l) => l.valores[c]!))), Math.max(14, ...r.limpos.map((l) => (l.porConfirmar.length ? 38 : 0)))])

  const registo = livro.addWorksheet(FOLHAS[1])
  registo.addRow(['Célula', 'Linha', 'Coluna', 'Antes', 'Depois', 'Regra'])
  for (const x of r.registo) registo.addRow([x.celula, x.linha, x.coluna, paraExcel(x.antes), paraExcel(x.depois), x.regra])
  for (const c of [4, 5]) registo.getColumn(c).eachCell((x) => { if (x.value instanceof Date) x.numFmt = 'dd/mm/yyyy'; x.alignment = { horizontal: 'left' } })
  preparar(registo, [8, 7, maior('Coluna', r.registo.map((x) => x.coluna)), maior('Antes', r.registo.map((x) => x.antes)), maior('Depois', r.registo.map((x) => x.depois)), maior('Regra', r.registo.map((x) => x.regra))])

  const fora = livro.addWorksheet(FOLHAS[2])
  fora.addRow(['Linha', 'Motivo', ...r.cabecalhos])
  for (const x of r.rejeitados) fora.addRow([x.linha, x.motivo, ...x.valores.map(paraExcel)])
  r.cabecalhos.forEach((_, c) => fora.getColumn(c + 3).eachCell((x) => { if (x.value instanceof Date) x.numFmt = 'dd/mm/yyyy' }))
  preparar(fora, [7, maior('Motivo', r.rejeitados.map((x) => x.motivo)), ...r.cabecalhos.map((h, c) => maior(h, r.rejeitados.map((x) => x.valores[c]!)))])

  return new Uint8Array(await livro.xlsx.writeBuffer())
}

/** Volta a abrir o ficheiro acabado de criar e confirma as contagens. */
export async function verificarXlsx(bytes: Uint8Array, r: Resultado, criar: () => Workbook): Promise<boolean> {
  const livro = criar()
  await livro.xlsx.load(bytes.slice().buffer as never)
  const esperado = [r.limpos.length, r.registo.length, r.rejeitados.length]
  return FOLHAS.every((nome, i) => livro.getWorksheet(nome)?.actualRowCount === esperado[i]! + 1)
}
