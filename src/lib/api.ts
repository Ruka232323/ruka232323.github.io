import type { MudancaTarefa, NovaTarefa, Pagina, Problema, Tarefa } from '../../server/esquemas'
import type { Documento } from '../../server/openapi'
import type { Idioma } from './i18n'

export type { Coluna, MudancaTarefa, NovaTarefa, Prioridade, Tarefa } from '../../server/esquemas'

export const BASE_API = '/api/v1'
const PRAZO_CONTROLE = 3000

const locais = {
  rede: { pt: ['Sem resposta da API', 'A requisição não chegou ao fim. Tente de novo.'], en: ['No answer from the API', 'The request did not complete. Try again.'] },
  resposta: { pt: ['Resposta inesperada', 'Quem respondeu não foi a API. Recarregue a página.'], en: ['Unexpected answer', 'Something other than the API answered. Reload the page.'] },
} as const satisfies Record<string, Record<Idioma, readonly [string, string]>>

export class ErroApi extends Error {
  codigo: string
  titulo: string
  status: number
  problema: Problema | undefined
  constructor(codigo: string, titulo: string, detalhe: string, status = 0, problema?: Problema) {
    super(detalhe)
    this.name = 'ErroApi'
    this.codigo = codigo
    this.titulo = titulo
    this.status = status
    this.problema = problema
  }
}
const erroLocal = (codigo: keyof typeof locais, idioma: Idioma, status = 0) => new ErroApi(codigo, locais[codigo][idioma][0], locais[codigo][idioma][1], status)

// --- Quem atende /api -------------------------------------------------------

/** `sw`: Service Worker. `pagina`: a mesma app chamada aqui, sem passar pela rede. `dev`: servidor do Vite. */
export type Transporte = 'sw' | 'pagina' | 'dev'

/**
 * Registra o worker e espera ele controlar a página. `serviceWorker.ready` não basta:
 * ele resolve antes do controle. Se o navegador não tem worker (comum dentro de
 * aplicativos) ou o controle não vem no prazo, a página atende por conta própria.
 */
export async function escolherTransporte(sw: ServiceWorkerContainer | undefined, prazo = PRAZO_CONTROLE): Promise<'sw' | 'pagina'> {
  if (!sw) return 'pagina'
  let registro: ServiceWorkerRegistration | undefined
  try { registro = await sw.register('/sw.js', { updateViaCache: 'none' }) } catch {
    if (!sw.controller) return 'pagina'
  }
  if (!sw.controller) {
    await new Promise<void>((ok) => {
      // Após uma recarga forçada o worker está ativo, mas fora do controle: é preciso pedir.
      const conferir = () => { if (sw.controller) terminar(); else registro?.active?.postMessage({ tipo: 'assumir' }) }
      const terminar = () => {
        clearInterval(repetir)
        clearTimeout(limite)
        sw.removeEventListener('controllerchange', conferir)
        ok()
      }
      const repetir = setInterval(conferir, 250)
      const limite = setTimeout(terminar, prazo)
      sw.addEventListener('controllerchange', conferir)
      conferir()
    })
  }
  sw.controller?.postMessage({ tipo: 'guardar' }) // deixa estas páginas prontas para uso sem internet
  return sw.controller ? 'sw' : 'pagina'
}

let buscar: (url: string, init: RequestInit) => Promise<Response> = (url, init) => fetch(url, init)
let pronta: Promise<Transporte> | null = null

async function preparar(): Promise<Transporte> {
  if (import.meta.env.DEV) return 'dev'
  const t = await escolherTransporte(navigator.serviceWorker as ServiceWorkerContainer | undefined)
  if (t === 'pagina') {
    const { appLocal } = await import('../../server/local')
    const app = appLocal()
    buscar = async (url, init) => app.fetch(new Request(new URL(url, location.href), init))
  }
  return t
}

/** Resolve quando /api responde nesta página. Se falhar, a próxima chamada tenta de novo. */
export function prontaApi(idioma: Idioma = 'pt'): Promise<Transporte> {
  return (pronta ??= preparar().catch(() => {
    pronta = null
    throw erroLocal('rede', idioma)
  }))
}

// --- Chamadas ---------------------------------------------------------------

/** Uma só conexão por página: assim quem gravou não recebe o próprio aviso. */
const canal = typeof BroadcastChannel === 'undefined' || typeof document === 'undefined' ? null : new BroadcastChannel('portfolio:tarefas')
/** Avisa quando outra aba deste navegador muda as tarefas. */
export function aoMudarEmOutraAba(fn: () => void) {
  canal?.addEventListener('message', fn)
  return () => canal?.removeEventListener('message', fn)
}

export interface RespostaCrua { status: number; ms: number; cabecalhos: [string, string][]; texto: string }

/** Chamada sem interpretação, usada pelo console. */
export async function chamar(metodo: string, url: string, cabecalhos: Record<string, string>, corpo?: string): Promise<RespostaCrua> {
  const inicio = performance.now()
  const r = await buscar(url, { method: metodo, headers: cabecalhos, ...(corpo !== undefined && { body: corpo }) })
  const texto = await r.text()
  const ms = performance.now() - inicio
  if (r.ok && metodo !== 'GET') canal?.postMessage('mudou')
  return { status: r.status, ms, cabecalhos: [...r.headers], texto }
}

export function api(idioma: Idioma) {
  async function pedir<T>(metodo: string, caminho: string, corpo?: unknown, versao?: number): Promise<T> {
    let r: RespostaCrua
    try {
      r = await chamar(metodo, BASE_API + caminho, {
        'Accept-Language': idioma,
        ...(corpo !== undefined && { 'Content-Type': 'application/json' }),
        ...(versao !== undefined && { 'If-Match': `"${versao}"` }),
      }, corpo === undefined ? undefined : JSON.stringify(corpo))
    } catch { throw erroLocal('rede', idioma) }
    if (r.status === 204) return undefined as T
    const tipo = r.cabecalhos.find(([k]) => k === 'content-type')?.[1] ?? ''
    if (!/^application\/(problem\+)?json/.test(tipo)) throw erroLocal('resposta', idioma, r.status)
    const dados: unknown = JSON.parse(r.texto)
    if (r.status < 400) return dados as T
    const p = dados as Problema
    throw new ErroApi(p.type.split(':').pop()!, p.title, p.detail, r.status, p)
  }
  return {
    async listarTudo(): Promise<Tarefa[]> {
      const todas: Tarefa[] = []
      let cursor: string | null = null
      do {
        const p: Pagina = await pedir('GET', `/tarefas?limite=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
        todas.push(...p.itens)
        cursor = p.proximo
      } while (cursor)
      return todas
    },
    criar: (nova: NovaTarefa) => pedir<Tarefa>('POST', '/tarefas', nova),
    alterar: (id: string, versao: number, mudanca: MudancaTarefa) => pedir<Tarefa>('PATCH', `/tarefas/${id}`, mudanca, versao),
    excluir: (id: string, versao: number) => pedir<void>('DELETE', `/tarefas/${id}`, undefined, versao),
    repor: () => pedir<Pagina>('POST', '/tarefas/exemplo'),
    openapi: () => pedir<Documento>('GET', '/openapi.json'),
  }
}
