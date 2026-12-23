import { gerarExemplo } from './exemplo'
import { MAX_BYTES, descodificar, lerExtratoCsv, lerFaturasCsv } from './leitura'
import { conciliar, type Entrada, type Saida } from './motor'
import { lerOfx } from './ofx'
import type { EmTransito } from './saldos'
import { DEFINICOES, ErroImportacao, type Extrato, type Fatura } from './tipos'

export type Pedido =
  | { tipo: 'exemplo' }
  | { tipo: 'importar'; extrato: File; faturas: File; partida: number | null }
  | { tipo: 'recalcular'; entrada: Entrada }
export interface Lido extends Saida { extrato: Extrato; faturas: Fatura[]; partida: number; transito: EmTransito[]; avisosLeitura: string[] }
export type Resposta = { tipo: 'lido'; dados: Lido } | { tipo: 'recalculado'; saida: Saida } | { tipo: 'erro'; mensagem: string }

const enviar = (r: Resposta) => self.postMessage(r)
const lerFicheiro = async (f: File) => {
  if (f.size > MAX_BYTES) throw new ErroImportacao(`O ficheiro ${f.name} tem mais de 10 MB.`)
  if (!f.size) throw new ErroImportacao(`O ficheiro ${f.name} está vazio.`)
  return descodificar(new Uint8Array(await f.arrayBuffer())).texto
}

self.onmessage = async ({ data }: MessageEvent<Pedido>) => {
  try {
    if (data.tipo === 'recalcular') { enviar({ tipo: 'recalculado', saida: conciliar(data.entrada) }); return }
    let extrato: Extrato, faturas: Fatura[], avisos: string[], partida: number | null = null, transito: EmTransito[] = []
    if (data.tipo === 'exemplo') {
      const x = gerarExemplo()
      extrato = lerOfx(x.ofx);
      ({ faturas, avisos } = lerFaturasCsv(x.faturasCsv))
      partida = x.saldoContabilistico
      transito = x.transito
    } else {
      const texto = await lerFicheiro(data.extrato)
      extrato = /<OFX>/i.test(texto) ? lerOfx(texto) : lerExtratoCsv(texto);
      ({ faturas, avisos } = lerFaturasCsv(await lerFicheiro(data.faturas)))
      partida = data.partida
    }
    const soma = extrato.movimentos.reduce((s, m) => s + m.valor, 0)
    const saida = conciliar({ movimentos: extrato.movimentos, faturas, definicoes: DEFINICOES })
    // Sem saldo contabilístico indicado, parte-se do saldo inicial do extrato.
    enviar({ tipo: 'lido', dados: { ...saida, extrato, faturas, partida: partida ?? (extrato.saldoFinal === null ? 0 : extrato.saldoFinal - soma), transito, avisosLeitura: [...extrato.avisos, ...avisos] } })
  } catch (e) {
    enviar({ tipo: 'erro', mensagem: e instanceof ErroImportacao ? e.message : 'Não foi possível ler os ficheiros. Confirme que o extrato está em OFX ou CSV e as faturas em CSV.' })
  }
}
