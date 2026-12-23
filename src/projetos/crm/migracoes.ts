import type { Migracao } from './base'

const ficheiros = import.meta.glob<string>('./migracoes/*.sql', { query: '?raw', import: 'default', eager: true })
export const migracoes: Migracao[] = Object.entries(ficheiros).map(([caminho, sql]) => ({ nome: caminho.split('/').at(-1)!, sql }))
