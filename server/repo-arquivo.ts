import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { esquemas, type Tarefa } from './esquemas'
import { aplicar, type Repositorio } from './repo'

const formato = z.strictObject({ tarefas: z.array(esquemas.Tarefa) })

/** Um processo por arquivo: a fila daqui serializa as escritas deste processo. */
export function arquivo(caminho: string, inicial: Tarefa[]): Repositorio {
  let fila: Promise<unknown> = Promise.resolve()

  async function ler(): Promise<Tarefa[]> {
    let texto: string
    try { texto = await readFile(caminho, 'utf8') } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return inicial
      throw e
    }
    try { return formato.parse(JSON.parse(texto)).tarefas } catch (causa) {
      throw new Error(`Dados ilegíveis em ${caminho}. Corrija ou apague o arquivo.`, { cause: causa })
    }
  }

  /** Grava ao lado e renomeia: uma queda no meio não deixa o arquivo pela metade. */
  async function gravar(tarefas: Tarefa[]) {
    await mkdir(dirname(caminho), { recursive: true })
    const temp = `${caminho}.${process.pid}.tmp`
    try {
      await writeFile(temp, JSON.stringify({ tarefas }, null, 2), { flush: true })
      for (let tentativa = 1; ; tentativa++) {
        try { await rename(temp, caminho); break } catch (e) {
          // No Windows, antivírus e indexadores seguram o arquivo por instantes.
          if (tentativa === 5 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
          await new Promise((ok) => setTimeout(ok, 20 * tentativa))
        }
      }
    } catch (e) {
      await rm(temp, { force: true })
      throw e
    }
  }

  return {
    ler,
    mudar: (decidir) => {
      const vez = fila.then(async () => {
        const todas = await ler()
        const m = decidir(todas)
        if (m.salvar || m.apagar) await gravar(aplicar(todas, m))
        return m.valor
      })
      fila = vez.catch(() => {})
      return vez
    },
  }
}
