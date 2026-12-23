import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm'
import urlMotor from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'
import urlTrabalhador from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url'
import { FECHAR, passos } from './nucleo/modelo'
import { limitar, MAXIMO, mensagemDoMotor } from './nucleo/leitura'
import { colunas, linhas, type Linha, type TabelaArrow } from './nucleo/resultado'
import { TAMANHO_MOTOR } from './nucleo/tamanho'

export interface Progresso { fase: string; feito: number }
export interface Resposta { linhas: Linha[]; ms: number }
export interface RespostaLivre { colunas: string[]; linhas: Linha[]; ms: number; cortado: boolean }
export interface Motor {
  consultar(sql: string): Promise<Resposta>
  /** Consulta escrita à mão: transação só de leitura, limite de linhas e possibilidade de parar. */
  livre(sql: string): Promise<RespostaLivre>
  parar(): Promise<void>
}

/** Descarrega o motor contando os bytes recebidos, porque o tamanho anunciado é o do ficheiro comprimido. */
async function descarregar(avisar: (p: Progresso) => void): Promise<Blob> {
  const r = await fetch(urlMotor)
  if (!r.ok || !r.body) throw new Error(`O servidor respondeu ${r.status}.`)
  const partes: BlobPart[] = []
  let lidos = 0
  const leitor = r.body.getReader()
  for (;;) {
    const { done, value } = await leitor.read()
    if (done) break
    partes.push(value as Uint8Array<ArrayBuffer>)
    lidos += value.length
    avisar({ fase: `A carregar o motor de análise: ${(lidos / 1048576).toFixed(0)} de ${(TAMANHO_MOTOR / 1048576).toFixed(0)} MB`, feito: Math.min(1, lidos / TAMANHO_MOTOR) * 0.7 })
  }
  return new Blob(partes, { type: 'application/wasm' })
}

async function arrancar(avisar: (p: Progresso) => void): Promise<Motor> {
  avisar({ fase: 'A carregar o motor de análise', feito: 0 })
  const [duckdb, blob] = await Promise.all([import('@duckdb/duckdb-wasm'), descarregar(avisar)])
  avisar({ fase: 'A iniciar a base de dados', feito: 0.72 })
  const endereco = URL.createObjectURL(blob)
  const db: AsyncDuckDB = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(urlTrabalhador))
  try { await db.instantiate(endereco) } finally { URL.revokeObjectURL(endereco) }
  await db.open({ query: { castBigIntToDouble: true, castDecimalToDouble: true, queryPollingInterval: 50 } })
  const con: AsyncDuckDBConnection = await db.connect()
  for (const [i, p] of passos.entries()) {
    avisar({ fase: `A gerar as vendas: ${p.nome.toLowerCase()}`, feito: 0.76 + (i / passos.length) * 0.24 })
    await con.query(p.sql)
  }
  await con.query(FECHAR)

  const guardadas = new Map<string, Promise<Resposta>>()
  let emCurso: AsyncDuckDBConnection | null = null
  return {
    consultar(sql) {
      const antes = guardadas.get(sql)
      if (antes) return antes
      const t = performance.now()
      const p = con.query(sql).then((r) => ({ linhas: linhas(r as unknown as TabelaArrow), ms: performance.now() - t }))
      guardadas.set(sql, p)
      if (guardadas.size > 80) guardadas.delete(guardadas.keys().next().value!)
      p.catch(() => guardadas.delete(sql))
      return p
    },
    async livre(sql) {
      const c = await db.connect()
      emCurso = c
      const limite = setTimeout(() => void c.cancelSent(), 20_000)
      try {
        await c.query('BEGIN TRANSACTION READ ONLY')
        const t = performance.now()
        const leitor = await c.send(limitar(sql))
        await leitor.open()
        // O esquema deixa de estar disponível depois de o leitor chegar ao fim.
        const nomes = colunas(leitor)
        const lotes: TabelaArrow[] = []
        for await (const lote of leitor) lotes.push(lote as unknown as TabelaArrow)
        const ms = performance.now() - t
        const todas = lotes.flatMap(linhas)
        return { colunas: nomes, linhas: todas.slice(0, MAXIMO), ms, cortado: todas.length > MAXIMO }
      } catch (e) {
        throw new Error(mensagemDoMotor(e))
      } finally {
        clearTimeout(limite)
        emCurso = null
        await c.query('ROLLBACK').catch(() => {})
        await c.close().catch(() => {})
      }
    },
    async parar() { await emCurso?.cancelSent() },
  }
}

let unico: Promise<Motor> | null = null
let ouvinte: (p: Progresso) => void = () => {}
/** Um só motor por página, mesmo que o componente monte duas vezes. */
export function iniciar(avisar: (p: Progresso) => void): Promise<Motor> {
  ouvinte = avisar
  unico ??= arrancar((p) => ouvinte(p)).catch((e) => { unico = null; throw e })
  return unico
}
