import { criarApp } from './app'
import { exemplos } from './exemplo'
import { memoria } from './repo'

/** A API do `npm run dev`: dados em memória, repostos quando o código do servidor muda. */
export const app = criarApp(memoria(exemplos('pt')))
