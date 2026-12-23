import { createContext, use, useEffect, useState } from 'react'
import type { Motor } from './motor'
import type { Dimensao, Estado } from './nucleo/estado'
import type { Linha } from './nucleo/resultado'

export interface Contexto {
  motor: Motor
  estado: Estado
  mudar: (e: Estado) => void
  alternar: (d: Dimensao, id: number) => void
  verSql: (sql: string) => void
}
export const ContextoVendas = createContext<Contexto | null>(null)
export const useVendas = () => use(ContextoVendas)!

export interface Resultado<T> { linhas: T[]; ms: number; aCarregar: boolean; erro: string }
/** Enquanto a nova consulta corre, mantém o resultado anterior no ecrã. */
export function useConsulta<T = Linha>(sql: string): Resultado<T> {
  const { motor } = useVendas()
  const [r, setR] = useState<{ sql: string; linhas: T[]; ms: number; erro: string }>({ sql: '', linhas: [], ms: 0, erro: '' })
  useEffect(() => {
    let vivo = true
    motor.consultar(sql).then(
      (x) => { if (vivo) setR({ sql, linhas: x.linhas as T[], ms: x.ms, erro: '' }) },
      (e: unknown) => { if (vivo) setR({ sql, linhas: [], ms: 0, erro: e instanceof Error ? e.message : String(e) }) },
    )
    return () => { vivo = false }
  }, [motor, sql])
  return { linhas: r.linhas, ms: r.ms, erro: r.erro, aCarregar: r.sql !== sql }
}
