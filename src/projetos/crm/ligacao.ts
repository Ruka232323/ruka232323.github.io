import type { Base } from './base'

export interface Ligacao { db: Base; temporaria: boolean }

export async function ligar(): Promise<Ligacao> {
  const { PGliteWorker } = await import('@electric-sql/pglite/worker')
  const trabalhador = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module', name: 'crm' })
  const falha = new Promise<never>((_, recusar) => {
    trabalhador.onerror = (e) => recusar(new Error(e.message || 'O navegador não conseguiu iniciar a base de dados.'))
    setTimeout(() => recusar(new Error('A base de dados demorou demasiado a iniciar.')), 90_000)
  })
  const db = new PGliteWorker(trabalhador, { dataDir: 'idb://crm-varias-empresas' })
  await Promise.race([db.waitReady, falha])
  const { rows } = await db.query<{ modo: string | null }>("select current_setting('crm.modo', true) as modo")
  return { db: db as unknown as Base, temporaria: rows[0]?.modo === 'memoria' }
}
