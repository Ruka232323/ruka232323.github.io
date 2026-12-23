import { criarApp } from './app'
import { exemplos } from './exemplo'
import { indexeddb } from './repo-idb'

/** A API com os dados deste navegador. O Service Worker e o plano B da página usam o mesmo banco. */
export const appLocal = () =>
  criarApp(indexeddb('portfolio-api', () => exemplos(navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en')))
