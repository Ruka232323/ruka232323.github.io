import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import { euros, numero } from '../../comum/ui'
import { MARCA, nomeModelo, oficina } from './catalogo'
import type { Avaliacao } from './motor'
import { estados, nomePeca, type Pedido } from './pedido'

export interface Imagem { legenda: string; tipo: 'jpg' | 'png'; bytes: Uint8Array }
const A4 = [595.28, 841.89] as const
const MARGEM = 48, LARGURA = A4[0] - 2 * MARGEM, FUNDO = 60
const TINTA = rgb(0.086, 0.133, 0.173), CINZA = rgb(0.31, 0.38, 0.43), LINHA = rgb(0.85, 0.87, 0.89), ACAO = rgb(0.051, 0.361, 0.431), CLARO = rgb(0.957, 0.965, 0.973)
const dia = (d: string) => d.split('-').reverse().join('/')

/** A Helvetica incorporada no formato PDF cobre todo o português e o euro. O que não cobrir passa a "?", para um texto colado nunca impedir o processo. */
export function limpar(texto: string, fonte: PDFFont): string {
  const aceites = new Set(fonte.getCharacterSet())
  return [...texto.normalize('NFC').replace(/[\s\u202f\u00a0]+/g, ' ')].map((c) => aceites.has(c.codePointAt(0)!) ? c : '?').join('')
}
function partir(texto: string, fonte: PDFFont, corpo: number, largura: number): string[] {
  const linhas: string[] = []
  let atual = ''
  for (let palavra of limpar(texto, fonte).split(' ')) {
    const tenta = atual ? `${atual} ${palavra}` : palavra
    if (fonte.widthOfTextAtSize(tenta, corpo) <= largura) { atual = tenta; continue }
    if (atual) linhas.push(atual)
    while (fonte.widthOfTextAtSize(palavra, corpo) > largura) {
      let n = palavra.length - 1
      while (n > 1 && fonte.widthOfTextAtSize(palavra.slice(0, n), corpo) > largura) n--
      linhas.push(palavra.slice(0, n))
      palavra = palavra.slice(n)
    }
    atual = palavra
  }
  if (atual) linhas.push(atual)
  return linhas.length ? linhas : ['']
}

export async function gerarPdf(p: Pedido, a: Avaliacao, imagens: Imagem[], hoje: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Processo de garantia ${p.numero}`, { showInWindowTitleBar: true })
  doc.setSubject(`${MARCA} ${nomeModelo(p.modelo)}, ${p.vin}`)
  doc.setLanguage('pt-PT')
  const normal = await doc.embedFont(StandardFonts.Helvetica), forte = await doc.embedFont(StandardFonts.HelveticaBold)
  let pagina: PDFPage = doc.addPage([...A4]), y = A4[1] - MARGEM
  const escrever = (t: string, x: number, yy: number, corpo = 9.5, fonte = normal, cor = TINTA) => pagina.drawText(limpar(t, fonte), { x, y: yy, size: corpo, font: fonte, color: cor })
  const direita = (t: string, x: number, yy: number, corpo = 9.5, fonte = normal, cor = TINTA) => { const l = limpar(t, fonte); pagina.drawText(l, { x: x - fonte.widthOfTextAtSize(l, corpo), y: yy, size: corpo, font: fonte, color: cor }) }
  const nova = () => { pagina = doc.addPage([...A4]); y = A4[1] - MARGEM }
  const espaco = (h: number) => { if (y - h < FUNDO) { nova(); return true } return false }
  const titulo = (t: string, junto = 40) => { espaco(26 + junto); y -= 22; escrever(t, MARGEM, y, 12, forte, ACAO); y -= 6; pagina.drawLine({ start: { x: MARGEM, y }, end: { x: MARGEM + LARGURA, y }, thickness: 0.7, color: LINHA }); y -= 4 }
  const paragrafo = (t: string, corpo = 9.5, cor = TINTA, recuo = 0) => { for (const l of partir(t, normal, corpo, LARGURA - recuo)) { espaco(corpo * 1.4); y -= corpo * 1.4; escrever(l, MARGEM + recuo, y, corpo, normal, cor) } }

  y -= 16
  escrever('Processo de garantia', MARGEM, y, 18, forte)
  direita(p.numero, MARGEM + LARGURA, y, 14, forte, ACAO)
  y -= 17
  const of = oficina(p.oficina)
  escrever(`${of.nome}, ${of.local}`, MARGEM, y, 9.5, normal, CINZA)
  direita(`Estado: ${estados[p.estado].nome}. Emitido em ${dia(hoje)}`, MARGEM + LARGURA, y, 9.5, normal, CINZA)
  y -= 8

  titulo('Veículo e avaria')
  const dados: [string, string][] = [
    ['Modelo', `${MARCA} ${nomeModelo(p.modelo)}`], ['Matrícula', p.matricula || 'Não indicada'],
    ['Número de quadro', p.vin], ['Data de venda', dia(p.dataVenda)],
    ['Entrada na oficina', dia(p.dataAvaria)], ['Quilómetros', `${numero(p.km)} km`],
    ['Peça causadora', `${p.ref} ${nomePeca(p.ref)}`], ['Responsável', of.responsavel],
  ]
  for (let i = 0; i < dados.length; i += 2) {
    y -= 15
    for (const k of [0, 1]) {
      const [r, v] = dados[i + k]!, x = MARGEM + k * 300
      escrever(r, x, y, 9, normal, CINZA)
      escrever(v, x + 92, y, 9.5, forte)
    }
  }
  y -= 6
  paragrafo(`Descrição: ${p.descricao}`)
  if (p.relatorio.trim()) paragrafo(`Relatório técnico: ${p.relatorio}`)
  paragrafo(p.revisoes.length ? `Revisões: ${p.revisoes.map((r) => `${dia(r.data)} aos ${numero(r.km)} km`).join('; ')}.` : 'Revisões: nenhuma registada.')

  titulo('Linhas e cobertura', 60)
  const X = { desc: MARGEM + 6, qtd: MARGEM + 300, preco: MARGEM + 362, pedido: MARGEM + 430, coberto: MARGEM + LARGURA - 6 }
  const cabecalho = () => {
    y -= 18
    pagina.drawRectangle({ x: MARGEM, y: y - 5, width: LARGURA, height: 17, color: CLARO })
    escrever('Descrição', X.desc, y, 8.5, forte); direita('Quantidade', X.qtd, y, 8.5, forte); direita('Preço', X.preco, y, 8.5, forte); direita('Pedido', X.pedido, y, 8.5, forte); direita('Coberto', X.coberto, y, 8.5, forte)
    y -= 5
  }
  cabecalho()
  const coberto = (id: string, estimado: number) => p.decisao ? p.decisao.linhas[id] ?? 0 : estimado
  for (const l of a.linhas) {
    const desc = partir(l.linha.tipo === 'peca' ? `${l.linha.ref} ${l.linha.descricao}` : l.linha.descricao, normal, 9.5, 230)
    if (espaco(desc.length * 12.5 + 8)) cabecalho()
    y -= 14
    direita(l.linha.tipo === 'mao_de_obra' ? `${numero(l.linha.quantidade, 1)} h` : numero(l.linha.quantidade), X.qtd, y); direita(euros(l.linha.preco), X.preco, y); direita(euros(l.pedido), X.pedido, y); direita(euros(coberto(l.linha.id, l.coberto)), X.coberto, y, 9.5, forte)
    desc.forEach((t, i) => { if (i) y -= 12.5; escrever(t, X.desc, y) })
    y -= 5
    pagina.drawLine({ start: { x: MARGEM, y }, end: { x: MARGEM + LARGURA, y }, thickness: 0.5, color: LINHA })
  }
  espaco(20); y -= 15
  escrever(p.decisao ? 'Total decidido' : 'Total estimado pelas regras', X.desc, y, 10, forte); direita(euros(a.pedido), X.pedido, y, 10, forte); direita(euros(p.decisao?.total ?? a.coberto), X.coberto, y, 10, forte, ACAO)
  y -= 4

  titulo(`Regras verificadas (condições ${a.versao})`, 50)
  const regra = (nome: string, estado: string, t: string) => {
    const linhas = partir(t, normal, 8.5, LARGURA - 190)
    espaco(linhas.length * 11.5 + 5); y -= 13
    escrever(nome, MARGEM, y, 8.5, forte); escrever(estado, MARGEM + 125, y, 8.5, normal, CINZA)
    linhas.forEach((l, i) => { if (i) y -= 11.5; escrever(l, MARGEM + 190, y, 8.5) })
  }
  const nomes = { cumpre: 'Cumpre', falha: 'Não cumpre', limita: 'Limita', dispensada: 'Dispensada', dispensa: 'Abrange' }
  for (const r of a.geral) regra(r.titulo, nomes[r.estado], r.texto)
  for (const l of a.linhas) {
    espaco(34); y -= 17
    escrever(l.linha.descricao, MARGEM, y, 9, forte, ACAO)
    for (const r of l.resultados) regra(r.titulo, nomes[r.estado], r.texto)
  }

  titulo('Histórico', 30)
  for (const h of p.historico) {
    const linhas = h.nota ? partir(h.nota, normal, 9, LARGURA - 90) : []
    espaco(15 + linhas.length * 12); y -= 14
    escrever(dia(h.data), MARGEM, y, 9, normal, CINZA); escrever(`${estados[h.para].nome}, por ${h.autor} (${h.quem})`, MARGEM + 90, y, 9, forte)
    for (const l of linhas) { y -= 12; escrever(l, MARGEM + 90, y, 9) }
  }

  if (imagens.length) {
    const L = (LARGURA - 16) / 2, H = 180
    titulo('Fotografias', H + 20)
    for (let i = 0; i < imagens.length; i += 2) {
      espaco(H + 26); y -= H + 8
      for (const k of [0, 1]) {
        const im = imagens[i + k]
        if (!im) continue
        const pdfIm: PDFImage = im.tipo === 'jpg' ? await doc.embedJpg(im.bytes) : await doc.embedPng(im.bytes)
        const t = pdfIm.scaleToFit(L, H), x = MARGEM + k * (L + 16)
        pagina.drawImage(pdfIm, { x, y: y + (H - t.height), width: t.width, height: t.height })
        escrever(partir(im.legenda, normal, 8.5, L)[0]!, x, y - 11, 8.5, normal, CINZA)
      }
      y -= 14
    }
  }

  const paginas = doc.getPages()
  paginas.forEach((pg, i) => {
    pagina = pg
    pg.drawLine({ start: { x: MARGEM, y: 42 }, end: { x: MARGEM + LARGURA, y: 42 }, thickness: 0.5, color: LINHA })
    escrever(`Processo ${p.numero}. Documento fictício de demonstração.`, MARGEM, 29, 8, normal, CINZA)
    direita(`Página ${i + 1} de ${paginas.length}`, MARGEM + LARGURA, 29, 8, normal, CINZA)
  })
  return doc.save()
}
