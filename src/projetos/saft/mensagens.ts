import type { Resultado } from './auditoria'

export type Pedido = { tipo: 'auditar'; ficheiro: File } | { tipo: 'exemplo'; comErros: boolean } | { tipo: 'descarregar'; comErros: boolean }
export type Resposta =
  | { tipo: 'progresso'; lidos: number; total: number; documentos: number }
  | { tipo: 'fim'; resultado: Resultado; bytes: number; ms: number }
  | { tipo: 'ficheiro'; blob: Blob }
  | { tipo: 'erro'; mensagem: string }
export const MAX_BYTES = 1024 ** 3
