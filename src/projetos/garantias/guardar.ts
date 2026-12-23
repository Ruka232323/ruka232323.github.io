import { criarExemplo } from './exemplo'
import { diaValido, type Dia } from './datas'
import { modelos } from './catalogo'
import { estados, type Pedido } from './pedido'

const CHAVE = 'garantias:1'
const ehPedido = (p: unknown): p is Pedido => {
  const x = p as Pedido
  return !!x && typeof x.numero === 'string' && typeof x.vin === 'string' && x.estado in estados && modelos.some((m) => m.id === x.modelo) && diaValido(x.dataAvaria) && diaValido(x.dataVenda)
    && [x.linhas, x.fotos, x.revisoes, x.historico].every(Array.isArray) && x.historico.length > 0
}
/** Enquanto nada for alterado, o exemplo é gerado de novo em cada visita e os prazos ficam sempre atuais. */
export function carregar(hoje: Dia): { pedidos: Pedido[]; alterado: boolean } {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? 'null')
    if (Array.isArray(l) && l.length && l.every(ehPedido)) return { pedidos: l, alterado: true }
  } catch { /* dados ilegíveis: volta ao exemplo */ }
  return { pedidos: criarExemplo(hoje), alterado: false }
}
export function guardar(l: Pedido[]): boolean {
  try { localStorage.setItem(CHAVE, JSON.stringify(l)); return true } catch { return false }
}
export function repor() { try { localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ } }
