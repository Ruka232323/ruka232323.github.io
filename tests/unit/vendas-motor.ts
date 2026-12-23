import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createDuckDB, NODE_RUNTIME, VoidLogger } from '@duckdb/duckdb-wasm/blocking'
import { FECHAR, passos } from '../../src/projetos/vendas/nucleo/modelo'
import { linhas, type Linha } from '../../src/projetos/vendas/nucleo/resultado'

/** O mesmo DuckDB do navegador, em Node, com os mesmos dados. */
export async function abrir() {
  const dist = resolve(createRequire(import.meta.url).resolve('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm'), '..')
  const db = await createDuckDB({ mvp: { mainModule: `${dist}/duckdb-mvp.wasm`, mainWorker: '' }, eh: { mainModule: `${dist}/duckdb-eh.wasm`, mainWorker: '' } }, new VoidLogger(), NODE_RUNTIME)
  await db.instantiate(() => {})
  db.open({ query: { castBigIntToDouble: true, castDecimalToDouble: true } })
  const con = db.connect()
  for (const p of passos) con.query(p.sql)
  con.query(FECHAR)
  const consulta = <T extends Linha = Linha>(sql: string) => linhas(con.query(sql)) as T[]
  return { db, con, consulta }
}
