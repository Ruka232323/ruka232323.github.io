import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

/** Separadores acessíveis: setas, Home e End mudam de separador. */
export function Separadores<T extends string>({ rotulo, itens, atual, mudar, children }: { rotulo: string; itens: { id: T; nome: ReactNode }[]; atual: T; mudar: (id: T) => void; children: ReactNode }) {
  const id = useId()
  const lista = useRef<HTMLDivElement>(null)
  // Em ecrãs estreitos a lista desliza: mantém visível o separador ativo, sem mexer na página.
  useEffect(() => {
    const l = lista.current
    const t = l?.querySelector<HTMLElement>('[aria-selected=true]')
    if (!l || !t) return
    const [a, b] = [l.getBoundingClientRect(), t.getBoundingClientRect()]
    if (b.left < a.left) l.scrollLeft += b.left - a.left - 24
    else if (b.right > a.right) l.scrollLeft += b.right - a.right + 24
  }, [atual])
  const teclas = (e: KeyboardEvent) => {
    const i = itens.findIndex((x) => x.id === atual)
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: itens.length - 1 }[e.key]
    if (n === undefined) return
    e.preventDefault()
    const k = (n + itens.length) % itens.length
    mudar(itens[k]!.id)
    lista.current?.querySelectorAll<HTMLElement>('[role=tab]')[k]?.focus()
  }
  return (
    <>
      <div className="separadores" role="tablist" aria-label={rotulo} ref={lista} onKeyDown={teclas}>
        {itens.map((x) => <button key={x.id} type="button" role="tab" id={`${id}-${x.id}`} aria-selected={x.id === atual} aria-controls={`${id}-painel`} tabIndex={x.id === atual ? 0 : -1} onClick={() => mudar(x.id)}>{x.nome}</button>)}
      </div>
      <div role="tabpanel" id={`${id}-painel`} aria-labelledby={`${id}-${atual}`}>{children}</div>
    </>
  )
}

/** Janela modal nativa: prende o foco, fecha com Esc e devolve o foco a quem a abriu. */
export function Janela({ titulo, aberta, fechar, children }: { titulo: string; aberta: boolean; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    if (aberta && !d.open) d.showModal()
    if (!aberta && d.open) d.close()
  }, [aberta])
  return (
    <dialog className="janela" ref={ref} aria-labelledby={id} onClose={fechar}>
      <header><h2 id={id}>{titulo}</h2><button type="button" className="bt simples" onClick={fechar}>Fechar</button></header>
      {aberta && <div>{children}</div>}
    </dialog>
  )
}

export const euros = (v: number, casas = 2) => v.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: 'always' as unknown as boolean })
export const numero = (v: number, casas = 0) => v.toLocaleString('pt-PT', { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: 'always' as unknown as boolean })
export const data = (d: Date | string) => (typeof d === 'string' ? new Date(d.length === 10 ? `${d}T12:00:00` : d) : d).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' })

export { semente } from './semente'
export function descarregar(nome: string, conteudo: BlobPart, tipo: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
