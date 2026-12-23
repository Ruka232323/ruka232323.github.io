/**
 * Aceita uma única consulta de leitura. É a primeira de três barreiras: depois a consulta é metida
 * dentro de um SELECT, onde uma instrução de escrita é erro de sintaxe, e corre numa transação só de leitura.
 */
export const MAXIMO = 1000
const COMECOS = ['SELECT', 'WITH', 'FROM', 'VALUES', 'DESCRIBE', 'SHOW', 'SUMMARIZE']

export type Leitura = { ok: true; sql: string } | { ok: false; erro: string }

export function validarLeitura(texto: string): Leitura {
  if (texto.length > 20_000) return { ok: false, erro: 'A consulta é demasiado longa (limite de 20 000 caracteres).' }
  let limpo = '', i = 0, abertos = 0, fim = -1
  const erro = (e: string): Leitura => ({ ok: false, erro: e })
  while (i < texto.length) {
    const c = texto[i]!, par = texto.slice(i, i + 2)
    if (par === '--') { const f = texto.indexOf('\n', i); i = f < 0 ? texto.length : f; continue }
    if (par === '/*') {
      const f = texto.indexOf('*/', i + 2)
      if (f < 0) return erro('Há um comentário por fechar.')
      i = f + 2; limpo += ' '; continue
    }
    if (c === "'" || c === '"') {
      let j = i + 1
      for (;;) {
        j = texto.indexOf(c, j)
        if (j < 0) return erro(c === "'" ? 'Há um texto entre plicas por fechar.' : 'Há um nome entre aspas por fechar.')
        if (texto[j + 1] === c) { j += 2; continue }
        break
      }
      limpo += ' x '; i = j + 1; continue
    }
    if (c === '$' && /^\$\w*\$/.test(texto.slice(i))) return erro('Textos delimitados por cifrões não são aceites. Use plicas.')
    if (c === ';') { if (fim < 0) fim = i; i++; limpo += ';'; continue }
    if (c === '(') abertos++
    if (c === ')' && --abertos < 0) return erro('Há um parêntese fechado a mais.')
    limpo += c; i++
  }
  if (abertos) return erro('Há um parêntese por fechar.')
  const semFim = limpo.trim().replace(/[;\s]+$/, '')
  if (!semFim) return erro('Escreva uma consulta.')
  if (semFim.includes(';')) return erro('Só é possível correr uma consulta de cada vez.')
  const comeco = /^\(*\s*([a-z]+)/i.exec(semFim)?.[1]?.toUpperCase() ?? ''
  if (!COMECOS.includes(comeco)) return erro(`Só são aceites consultas de leitura. "${comeco || semFim.slice(0, 12)}" não pode iniciar a consulta.`)
  return { ok: true, sql: (fim < 0 ? texto : texto.slice(0, fim)).trim() }
}
/** A mudança de linha protege de um comentário no fim da consulta. */
export const limitar = (sql: string, maximo = MAXIMO) => `SELECT * FROM (${sql}\n) LIMIT ${maximo + 1}`

/** Fica com a parte útil da mensagem do motor. */
export function mensagemDoMotor(e: unknown): string {
  const m = (e instanceof Error ? e.message : String(e)).split(/\n\s*LINE \d+/)[0]!.trim()
  if (/interrupt|cancel/i.test(m)) return 'A consulta foi interrompida.'
  if (/read-only mode|read only/i.test(m)) return 'Só são aceites consultas de leitura.'
  if (/file system operations are disabled|disabled by configuration|external access/i.test(m)) return 'O acesso a ficheiros e à rede está desligado.'
  return m.replace(/^Error: /, '')
}
