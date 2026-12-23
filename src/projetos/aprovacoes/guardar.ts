import { desenhoDe, type Arquivo } from './arquivo'
import { criarExemplo } from './exemplo'
import { reconstruir } from './motor'

const CHAVE = 'aprovacoes.v1'
/** O que está guardado pode estar truncado ou ter sido alterado à mão: só se aceita se tudo se reconstruir. */
export function abrir(): Arquivo {
  try {
    const a = JSON.parse(localStorage.getItem(CHAVE) ?? '') as Arquivo
    if (a.formato !== 1 || Number.isNaN(Date.parse(a.relogio)) || !a.org.pessoas.length || !a.fluxos.length) throw new Error('formato')
    for (const e of a.pedidos) { const p = reconstruir(e); desenhoDe(a, p.fluxo, p.versao) }
    return a
  } catch { return criarExemplo(new Date()) }
}
export function guardar(a: Arquivo): boolean {
  try { localStorage.setItem(CHAVE, JSON.stringify(a)); return true } catch { return false }
}
