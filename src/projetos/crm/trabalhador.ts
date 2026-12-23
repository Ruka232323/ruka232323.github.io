import { PGlite, type PGliteOptions } from '@electric-sql/pglite'
import { worker } from '@electric-sql/pglite/worker'
import { preparar, type Base } from './base'
import { migracoes } from './migracoes'

let aberta: PGlite | undefined
// A gravação no IndexedDB corre em segundo plano. Se um ficheiro desaparecer a meio da cópia, repete-a.
self.addEventListener('unhandledrejection', (e) => {
  if ((e.reason as Error | null)?.name !== 'ErrnoError') return
  e.preventDefault()
  setTimeout(() => void aberta?.syncToFs().catch(() => undefined), 250)
})

async function abrir(opcoes: PGliteOptions) {
  const db = new PGlite({ ...opcoes, relaxedDurability: true })
  await db.waitReady
  await preparar(db as unknown as Base, migracoes, new Date())
  return db
}
/** Na primeira visita, a base é montada em memória e gravada de uma vez: nunca fica uma instalação a meio. */
async function instalar(dataDir: string) {
  const provisoria = await abrir({})
  const copia = await provisoria.dumpDataDir('none')
  await provisoria.close()
  return abrir({ dataDir, loadDataDir: copia })
}
const guardada = (dataDir: string) => `/pglite/${dataDir.replace('idb://', '')}`
const existe = async (dataDir: string) => (await indexedDB.databases()).some((b) => b.name === guardada(dataDir))
const apagar = (dataDir: string) => new Promise<void>((feito) => {
  const p = indexedDB.deleteDatabase(guardada(dataDir))
  p.onsuccess = p.onerror = p.onblocked = () => feito()
})

// Com vários separadores abertos, só um deles tem a base; os outros falam com ele.
void worker({
  async init(opcoes) {
    const dataDir = opcoes.dataDir!
    try {
      if (await existe(dataDir)) {
        try { return (aberta = await abrir({ dataDir })) } catch { await apagar(dataDir) }
      }
      return (aberta = await instalar(dataDir))
    } catch (e) {
      // Navegação privada ou armazenamento cheio: funciona na mesma, mas só até fechar a página.
      console.warn('Sem armazenamento local, a base fica em memória.', e)
      const db = await abrir({})
      await db.query("select set_config('crm.modo', 'memoria', false)")
      return db
    }
  },
})
