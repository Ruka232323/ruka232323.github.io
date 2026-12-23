import type { Tarefa } from './esquemas'
import type { Mudanca, Repositorio } from './repo'

const LOJA = 'tarefas'

export function indexeddb(nome: string, inicial: () => Tarefa[]): Repositorio {
  let conexao: Promise<IDBDatabase> | null = null

  const abrir = () => (conexao ??= new Promise<IDBDatabase>((ok, falha) => {
    const pedido = indexedDB.open(nome, 1)
    pedido.onupgradeneeded = () => {
      // Só na criação do banco: quem esvaziar o quadro o encontra vazio depois.
      const loja = pedido.result.createObjectStore(LOJA, { keyPath: 'id' })
      for (const t of inicial()) loja.add(t)
    }
    pedido.onsuccess = () => {
      const db = pedido.result
      db.onclose = () => { conexao = null }
      db.onversionchange = () => { db.close(); conexao = null }
      ok(db)
    }
    pedido.onerror = () => falha(pedido.error)
  }).catch((e: unknown) => { conexao = null; throw e }))

  /** Leitura e gravação na mesma transação, que o IndexedDB executa isolada das outras. */
  async function transacao<T>(modo: IDBTransactionMode, decidir: (todas: Tarefa[]) => Mudanca<T>): Promise<T> {
    const db = await abrir()
    return new Promise<T>((ok, falha) => {
      const tx = db.transaction(LOJA, modo)
      const loja = tx.objectStore(LOJA)
      let valor: T
      let erro: unknown = null
      const leitura = loja.getAll() as IDBRequest<Tarefa[]>
      leitura.onsuccess = () => {
        try {
          const m = decidir(leitura.result)
          for (const id of m.apagar ?? []) loja.delete(id)
          for (const t of m.salvar ?? []) loja.put(t)
          valor = m.valor
        } catch (e) {
          erro = e
          tx.abort()
        }
      }
      tx.oncomplete = () => ok(valor)
      tx.onabort = () => falha(erro ?? tx.error)
    })
  }

  return {
    ler: () => transacao('readonly', (todas) => ({ valor: todas })),
    mudar: (decidir) => transacao('readwrite', decidir),
  }
}
