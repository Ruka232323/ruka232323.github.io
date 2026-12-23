import { comControlo } from '../../comum/nif'
import type { EmTransito } from './saldos'
import type { Centimos } from './tipos'

/** Mesmo algoritmo de comum/ui.tsx, repetido aqui porque aquele módulo importa o React e isto também corre num Web Worker. */
function semente(n: number): () => number {
  let a = n
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface FaturaG { id: string; lado: 'Cliente' | 'Fornecedor'; entidade: string; nif: string; data: string; vencimento: string; aberto: Centimos; total: Centimos }
interface MovimentoG { data: string; valor: Centimos; descricao: string; tipo: string; /** Resposta certa: faturas pagas, "despesa", "estorno" ou nada. */ certo: string }

export interface Exemplo { ofx: string; faturasCsv: string; saldoContabilistico: Centimos; transito: EmTransito[]; certos: Record<string, string> }

const LUGARES = ['Montalvor', 'Ribassol', 'Valmourisco', 'Pedrescuras', 'Lameiral Novo', 'Castroverde', 'Olivedro', 'Brejoeira', 'Azinhanova', 'Marçalves', 'Fontainhal', 'Serradinha', 'Corticeira', 'Vilarmor', 'Quintanal']
const CLIENTES = ['Padaria', 'Oficina', 'Clínica', 'Residencial', 'Farmácia', 'Colégio', 'Lavandaria', 'Restaurante', 'Ginásio', 'Atelier']
const FORNECEDORES = ['Embalagens', 'Moagem', 'Gráfica', 'Frio Industrial', 'Limpezas', 'Combustíveis', 'Informática', 'Papelaria']

export function gerarExemplo(): Exemplo {
  const al = semente(20261101)
  const inteiro = (a: number, b: number) => a + Math.floor(al() * (b - a + 1))
  const escolher = <T,>(l: readonly T[]) => l[Math.floor(al() * l.length)]!
  const dia = (n: number) => new Date(Date.UTC(2026, 10, n)).toISOString().slice(0, 10)
  const faturas: FaturaG[] = [], movimentos: MovimentoG[] = []

  const clientes = Array.from({ length: 40 }, (_, i) => ({ nome: `${CLIENTES[i % CLIENTES.length]} ${LUGARES[(i * 4 + Math.floor(i / 10)) % LUGARES.length]}, Lda`, nif: comControlo(String(51_700_000 + i * 6173)) }))
  const fornecedores = Array.from({ length: 16 }, (_, i) => ({ nome: `${FORNECEDORES[i % FORNECEDORES.length]} ${LUGARES[(i * 7 + 3) % LUGARES.length]}, Lda`, nif: comControlo(String(50_300_000 + i * 7919)) }))
  let numero = 1840, credito = 96
  const nova = (c: { nome: string; nif: string }, valor: Centimos, venc: number, prazo = 30): FaturaG => {
    const f: FaturaG = { id: `FT A2026/${(numero += inteiro(1, 3))}`, lado: 'Cliente', entidade: c.nome, nif: c.nif, data: dia(venc - prazo), vencimento: dia(venc), aberto: valor, total: valor }
    faturas.push(f)
    return f
  }
  const doFornecedor = (f: { nome: string; nif: string }, valor: Centimos, venc: number): FaturaG => {
    const x: FaturaG = { id: `${escolher(['FT', 'FAC'])} ${escolher(['2026', 'S26', 'B'])}/${inteiro(120, 9800)}`, lado: 'Fornecedor', entidade: f.nome, nif: f.nif, data: dia(venc - 30), vencimento: dia(venc), aberto: valor, total: valor }
    faturas.push(x)
    return x
  }
  const notaCredito = (c: { nome: string; nif: string }, valor: Centimos, venc: number): FaturaG => {
    const f: FaturaG = { id: `NC A2026/${++credito}`, lado: 'Cliente', entidade: c.nome, nif: c.nif, data: dia(venc - 12), vencimento: dia(venc), aberto: -valor, total: valor }
    faturas.push(f)
    return f
  }
  const mov = (d: number, valor: Centimos, descricao: string, certo: string | FaturaG[], tipo = valor > 0 ? 'XFER' : 'DEBIT') =>
    movimentos.push({ data: dia(Math.max(1, Math.min(30, d))), valor, descricao, tipo, certo: typeof certo === 'string' ? certo : certo.map((f) => f.id).sort().join('+') })
  const maiusculas = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(',', '').toUpperCase()
  const valor = () => inteiro(45, 1900) * 100 + escolher([0, 0, 50, 90, 25, inteiro(1, 99)])

  // Recebimentos com a referência escrita de várias maneiras
  for (let i = 0; i < 30; i++) {
    const c = clientes[i]!, v = inteiro(2, 28), f = nova(c, valor(), v)
    const n = f.id.split('/')[1]!, nome = maiusculas(c.nome)
    mov(v + inteiro(-4, 9), f.aberto, escolher([`TRF CRED SEPA ${f.id} ${nome}`, `TRF DE ${nome} FTA2026/${n}`, `TRANSF SEPA ${nome} FT A2026 ${n}`, `TRF IMEDIATA FT-A2026-${n}`]), [f])
  }
  // Só o nome, muitas vezes cortado a 32 caracteres
  for (let i = 0; i < 16; i++) {
    const c = clientes[(i * 5 + 3) % 40]!, v = inteiro(2, 27), f = nova(c, valor(), v)
    mov(v + inteiro(-3, 10), f.aberto, escolher([`TRF CRED SEPA+ DE ${maiusculas(c.nome)}`.slice(0, 32), `TRF DE ${maiusculas(c.nome)}`, `TRANSF ${c.nif} PAGAMENTO FATURA`]), [f])
  }
  // Mensalidades iguais do mesmo cliente
  for (const [i, v] of [[31, 24600], [34, 18450]] as const) {
    const c = clientes[i]!, a = nova(c, v, 3), b = nova(c, v, 27)
    mov(4, v, `TRF DE ${maiusculas(c.nome)}`, [a]); mov(28, v, `TRF DE ${maiusculas(c.nome)}`, [b])
  }
  // O primeiro pagamento é anterior à segunda fatura. Dar a cada movimento o melhor par isolado deixaria um deles sem fatura.
  {
    const c = clientes[37]!, a = nova(c, 73800, 19), b = nova(c, 73800, 43)
    mov(9, 73800, `TRF CRED DE ${maiusculas(c.nome)}`, [a]); mov(18, 73800, `TRF CRED DE ${maiusculas(c.nome)}`, [b])
  }
  // Um pagamento para várias faturas, dois deles com nota de crédito descontada
  for (const [i, quantas, comNc, fixo] of [[35, 3, false], [36, 4, false], [38, 2, true, 1], [39, 5, false], [32, 3, true], [33, 2, false], [30, 3, false]] as [number, number, boolean, number?][]) {
    const c = clientes[i]!, v = fixo ?? inteiro(8, 22)
    const fs = Array.from({ length: quantas }, (_, k) => nova(c, valor(), v - k * 3))
    if (comNc) fs.push(notaCredito(c, inteiro(20, 44) * 100 + 35, v))
    mov(fixo ?? v + inteiro(0, 6), fs.reduce((s, f) => s + f.aberto, 0), `TRF CRED SEPA+ DE ${maiusculas(c.nome)}`, fs)
  }
  // Parciais e prestações
  for (const [i, texto] of [[1, true], [12, true], [21, false]] as const) {
    const c = clientes[i]!, f = nova(c, inteiro(2100, 3900) * 100, 14), v = Math.round(f.aberto * 0.4 / 5000) * 5000
    mov(inteiro(12, 20), v, texto ? `TRF ${maiusculas(c.nome)} PAG PARCIAL ${f.id}` : `TRF DE ${maiusculas(c.nome)} ${f.id}`, [f])
  }
  for (const i of [6, 17]) {
    const c = clientes[i]!, f = nova(c, inteiro(1500, 2800) * 100 + 60, 10), v = Math.round(f.aberto * 0.6 / 100) * 100
    mov(9, v, `TRF DE ${maiusculas(c.nome)}`, [f]); mov(24, f.aberto - v, `TRF DE ${maiusculas(c.nome)}`, [f])
  }
  // O banco descontou a comissão ao que entrou
  for (const [i, taxa] of [[8, 120], [14, 208], [25, 95], [28, 156]] as const) {
    const c = clientes[i]!, f = nova(c, valor(), 16)
    mov(i === 8 ? 2 : inteiro(14, 22), f.aberto - taxa, i === 14 ? `TRF INTERNACIONAL ${f.id} ${maiusculas(c.nome)}` : `TRF CRED DE ${maiusculas(c.nome)}`, [f])
  }
  // Pagamentos a fornecedores
  for (let i = 0; i < 12; i++) { const s = fornecedores[i]!, v = inteiro(3, 27), f = doFornecedor(s, valor(), v); mov(v + inteiro(-1, 2), -f.aberto, `TRF P/ ${maiusculas(s.nome)} ${f.id}`, [f]) }
  for (let i = 0; i < 8; i++) { const s = fornecedores[(i * 3 + 1) % 16]!, v = inteiro(3, 27), f = doFornecedor(s, valor(), v); mov(v + inteiro(0, 3), -f.aberto, `${escolher(['DEBITO DIRETO', 'TRF PARA'])} ${maiusculas(s.nome)}`, [f], 'DIRECTDEBIT') }
  for (const i of [13, 15]) { const s = fornecedores[i]!, fs = [doFornecedor(s, valor(), 12), doFornecedor(s, valor(), 18), doFornecedor(s, valor(), 20)]; mov(20, -fs.reduce((a, f) => a + f.aberto, 0), `TRF P/ ${maiusculas(s.nome)}`, fs) }
  // Banco, pessoal e Estado
  for (const d of [2, 9, 16, 23, 30]) { const c = inteiro(90, 780); mov(d, -c, 'COMISSAO TRANSFERENCIAS', 'despesa', 'FEE'); mov(d, -Math.round(c * 0.04), 'IMPOSTO DO SELO', 'despesa', 'SRVCHG') }
  for (const n of ['01', '02', '03', '04']) mov(27, -(inteiro(1010, 1480) * 100 + inteiro(0, 99)), `ORDENADO NOVEMBRO COLABORADOR ${n}`, 'despesa')
  mov(20, -184237, 'PAGAMENTO SEG SOCIAL OUTUBRO', 'despesa'); mov(25, -312690, 'PAG IVA 3 TRIMESTRE', 'despesa'); mov(12, -500000, 'TRF ENTRE CONTAS', 'despesa')
  // Débito devolvido e transferência rejeitada. A fatura do primeiro volta a ficar em aberto.
  { const c = clientes[2]!, f = nova(c, 41250, 6); mov(6, 41250, `DEB DIRETO ${maiusculas(c.nome)} COBRANCA`, 'estorno'); mov(11, -41250, `DEVOLUCAO DEB DIRETO ${maiusculas(c.nome)}`, 'estorno'); void f }
  mov(17, -86100, 'TRF P/ TRANSPORTES SEM NOME', 'estorno'); mov(18, 86100, 'EST TRF P/ TRANSPORTES SEM NOME', 'estorno')
  // Cliente que pagou duas vezes a mesma fatura
  { const m = movimentos[4]!; mov(Number(m.data.slice(8)) + 2, m.valor, m.descricao, '') }
  // Sem pista suficiente
  mov(5, 32000, 'DEPOSITO EM NUMERARIO', '', 'DEP'); mov(21, 9900, 'TRF SEPA REF CLIENTE 0071', ''); mov(26, -15675, 'PAGAMENTO SERVICOS 21312 004 118 223', '', 'PAYMENT')

  // O valor do cheque é igual ao de uma fatura que não paga: uma coincidência que não pode ter confiança alta
  { nova(clientes[23]!, 118745, 22); mov(13, 118745, 'CHEQUE 4410982', '', 'CHECK') }
  // Pago pelo sócio, em nome próprio: só o valor e a data ajudam
  { const f = nova(clientes[29]!, 64317, 24); mov(23, f.aberto, 'TRF DE CONTA PARTICULAR SOCIO', [f]) }
  // O banco cortou a referência, que assim parece ser a de uma fatura antiga de outro cliente
  { faturas.push({ id: 'FT A2026/20', lado: 'Cliente', entidade: clientes[5]!.nome, nif: clientes[5]!.nif, data: '2026-01-14', vencimento: '2026-02-13', aberto: 53210, total: 53210 }); const f = nova(clientes[0]!, 27640, 25); mov(25, f.aberto, `TRF ${maiusculas(clientes[0]!.nome)} FT A2026/20`, [f]) }

  // Faturas ainda por pagar: servem de distração ao motor
  while (faturas.length < 150) { if (al() < 0.8) nova(escolher(clientes), valor(), inteiro(8, 58)); else doFornecedor(escolher(fornecedores), valor(), inteiro(12, 55)) }

  movimentos.sort((a, b) => a.data.localeCompare(b.data))
  const certos: Record<string, string> = {}
  const quantia = (c: Centimos) => (c / 100).toFixed(2)
  const inicial = 1_864_212
  const final = inicial + movimentos.reduce((s, m) => s + m.valor, 0)
  const transacoes = movimentos.map((m, i) => {
    const fitid = `${m.data.replaceAll('-', '')}${String(i + 1).padStart(4, '0')}`
    certos[fitid] = m.certo
    const nome = m.descricao.slice(0, 32)
    return `<STMTTRN>\r\n<TRNTYPE>${m.tipo}\r\n<DTPOSTED>${m.data.replaceAll('-', '')}120000[0:WET]\r\n<TRNAMT>${quantia(m.valor)}\r\n<FITID>${fitid}\r\n<NAME>${nome.replaceAll('&', '&amp;')}${m.descricao.length > 32 ? `\r\n<MEMO>${m.descricao.replaceAll('&', '&amp;')}` : ''}\r\n</STMTTRN>\r\n`
  })
  // Alguns bancos repetem o último movimento do ficheiro anterior: o leitor tem de o ignorar.
  transacoes.push(transacoes[transacoes.length - 1]!)
  const ofx = `OFXHEADER:100\r\nDATA:OFXSGML\r\nVERSION:102\r\nSECURITY:NONE\r\nENCODING:USASCII\r\nCHARSET:1252\r\nCOMPRESSION:NONE\r\nOLDFILEUID:NONE\r\nNEWFILEUID:NONE\r\n\r\n<OFX>\r\n<SIGNONMSGSRSV1>\r\n<SONRS>\r\n<STATUS>\r\n<CODE>0\r\n<SEVERITY>INFO\r\n</STATUS>\r\n<DTSERVER>20261201090000\r\n<LANGUAGE>POR\r\n<FI>\r\n<ORG>Banco de exemplo\r\n<FID>0000\r\n</FI>\r\n</SONRS>\r\n</SIGNONMSGSRSV1>\r\n<BANKMSGSRSV1>\r\n<STMTTRNRS>\r\n<TRNUID>1\r\n<STATUS>\r\n<CODE>0\r\n<SEVERITY>INFO\r\n</STATUS>\r\n<STMTRS>\r\n<CURDEF>EUR\r\n<BANKACCTFROM>\r\n<BANKID>0000\r\n<ACCTID>000012345678901\r\n<ACCTTYPE>CHECKING\r\n</BANKACCTFROM>\r\n<BANKTRANLIST>\r\n<DTSTART>20261101\r\n<DTEND>20261130\r\n${transacoes.join('')}</BANKTRANLIST>\r\n<LEDGERBAL>\r\n<BALAMT>${quantia(final)}\r\n<DTASOF>20261130\r\n</LEDGERBAL>\r\n</STMTRS>\r\n</STMTTRNRS>\r\n</BANKMSGSRSV1>\r\n</OFX>\r\n`
  const pt = (c: Centimos) => (c / 100).toFixed(2).replace('.', ',')
  const dataPt = (d: string) => d.split('-').reverse().join('-')
  const faturasCsv = ['Documento;Tipo;Entidade;NIF;Data;Vencimento;Total;Em aberto', ...faturas.map((f) => [f.id, f.lado, f.entidade, f.nif, dataPt(f.data), dataPt(f.vencimento), pt(f.total), pt(f.aberto)].join(';'))].join('\r\n') + '\r\n'
  const transito: EmTransito[] = [{ id: 'T1', descricao: 'Cheque 4410990 entregue a fornecedor', valor: -48000 }, { id: 'T2', descricao: 'Depósito de 30/11 ainda por creditar', valor: 21560 }]
  return { ofx, faturasCsv, saldoContabilistico: inicial + transito.reduce((s, t) => s + t.valor, 0), transito, certos }
}
