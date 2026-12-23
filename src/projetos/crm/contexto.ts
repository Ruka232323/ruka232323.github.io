import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { type Base, type Sessao, type Transacao } from './base'
import { frase } from './consultas'
import { diaISO, type Utilizador } from './modelo'

export interface Crm {
  db: Base
  eu: Utilizador
  sessao: Sessao
  hoje: string
  equipa: { id: number; nome: string }[]
  /** Muda sempre que alguma coisa é gravada: os ecrãs voltam a consultar a base. */
  revisao: number
  correr: <T>(fn: (tx: Transacao) => Promise<T>) => Promise<T>
  /** Grava, avisa e atualiza os ecrãs. Devolve false se a base recusou. */
  gravar: (fn: (tx: Transacao) => Promise<unknown>, sucesso: string, anular?: () => void) => Promise<boolean>
}
export const Contexto = createContext<Crm | null>(null)
export const useCrm = () => useContext(Contexto)!
export const hojeISO = () => diaISO(new Date())

/** Consulta como o utilizador atual e repete quando os dados mudam. Mantém o resultado anterior enquanto carrega. */
export function useConsulta<T>(fn: (tx: Transacao) => Promise<T>, chaves: unknown[]) {
  const { correr, revisao } = useCrm()
  const [dados, setDados] = useState<T>()
  const [erro, setErro] = useState('')
  const atual = useRef(fn)
  atual.current = fn
  const pedido = useRef(0)
  const consultar = useCallback(() => {
    const n = ++pedido.current
    correr((tx) => atual.current(tx)).then((r) => { if (n === pedido.current) { setDados(r); setErro('') } }, (e) => { if (n === pedido.current) setErro(frase(e)) })
  }, [correr])
  useEffect(() => { consultar(); return () => { pedido.current++ } }, [consultar, revisao, ...chaves])
  return { dados, erro }
}
