import { semear } from './semear'

/** O que o núcleo precisa de uma ligação. PGlite no Node e no navegador cumprem ambos este contrato. */
export interface Resultado<T> { rows: T[]; affectedRows?: number; fields: { name: string }[] }
export interface Executor {
  query<T = Record<string, unknown>>(sql: string, parametros?: unknown[]): Promise<Resultado<T>>
  exec(sql: string): Promise<unknown>
}
export interface Transacao extends Executor { rollback(): Promise<void> }
export interface Base extends Executor { transaction<T>(fn: (tx: Transacao) => Promise<T>): Promise<T> }
export interface Sessao { empresaId: number; utilizadorId: number }
export interface Migracao { nome: string; sql: string }

/**
 * Única porta de entrada para os dados. O papel e a identidade valem só até ao fim da transação,
 * por isso uma ligação reutilizada nunca fica com a identidade do pedido anterior.
 */
export function comoUtilizador<T>(db: Base, sessao: Sessao, fn: (tx: Transacao) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec('set local role crm_app')
    await tx.query("select set_config('app.empresa_id', $1, true), set_config('app.utilizador_id', $2, true)", [String(sessao.empresaId), String(sessao.utilizadorId)])
    return fn(tx)
  })
}

export async function migrar(db: Base, migracoes: Migracao[]) {
  await db.exec('create table if not exists public.crm_migracoes (nome text primary key, aplicada_em timestamptz not null default now())')
  const feitas = new Set((await db.query<{ nome: string }>('select nome from public.crm_migracoes')).rows.map((r) => r.nome))
  for (const m of [...migracoes].sort((a, b) => a.nome.localeCompare(b.nome))) {
    if (feitas.has(m.nome)) continue
    await db.transaction(async (tx) => {
      await tx.exec(m.sql)
      await tx.query('insert into public.crm_migracoes (nome) values ($1)', [m.nome])
    })
  }
}

const SEMENTE = 'dados-de-exemplo'
/** Aplica o que falta e carrega os dados de exemplo. Se a carga foi interrompida a meio, recomeça do zero. */
export async function preparar(db: Base, migracoes: Migracao[], hoje: Date) {
  await db.exec('create table if not exists public.crm_migracoes (nome text primary key, aplicada_em timestamptz not null default now())')
  const { rows } = await db.query<{ nome: string }>('select nome from public.crm_migracoes')
  if (rows.length && !rows.some((r) => r.nome === SEMENTE)) await limpar(db)
  await migrar(db, migracoes)
  if (rows.some((r) => r.nome === SEMENTE)) return
  await semear(db, hoje)
  await db.query('insert into public.crm_migracoes (nome) values ($1)', [SEMENTE])
}
async function limpar(db: Base) {
  await db.exec('drop schema if exists crm cascade; delete from public.crm_migracoes;')
}
export async function repor(db: Base, migracoes: Migracao[], hoje: Date) {
  await limpar(db)
  await preparar(db, migracoes, hoje)
}
