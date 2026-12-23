import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Coluna, MudancaTarefa, Prioridade, Tarefa } from '../../lib/api'
import { useIdioma } from '../../lib/i18n'
import { COLUNAS } from './movimento'
import { nomeColuna, nomePrioridade } from './textos'

function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    // Fechar pelo evento `cancel` (Esc) mantém o React como dono do estado aberto.
    <dialog ref={ref} className="qd-dialogo" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); aoFechar() }}>
      <h2 id={id}>{titulo}</h2>
      {children}
    </dialog>
  )
}

export type Campos = Required<Omit<MudancaTarefa, 'ordem'>>

export function DialogoTarefa({ tarefa, coluna, rascunho, aoFechar, aoSalvar, aoExcluir }: {
  tarefa: Tarefa | null
  coluna: Coluna
  rascunho?: MudancaTarefa | undefined
  aoFechar: () => void
  aoSalvar: (c: Campos) => void
  aoExcluir: () => void
}) {
  const { t } = useIdioma()
  const [semTitulo, setSemTitulo] = useState(false)
  const campoTitulo = useRef<HTMLInputElement>(null)
  const id = useId()
  const v = { titulo: '', descricao: '', coluna, prioridade: 'media' as Prioridade, ...tarefa, ...rascunho }

  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const titulo = String(f.get('titulo')).trim()
    if (!titulo) {
      setSemTitulo(true)
      campoTitulo.current?.focus()
      return
    }
    // O formulário envia \r\n; a API guarda o que a pessoa digitou.
    aoSalvar({ titulo, descricao: String(f.get('descricao')).replace(/\r\n/g, '\n').trim(), coluna: f.get('coluna') as Coluna, prioridade: f.get('prioridade') as Prioridade })
  }

  return (
    <Janela titulo={tarefa ? t({ pt: 'Editar tarefa', en: 'Edit task' }) : t({ pt: 'Nova tarefa', en: 'New task' })} aoFechar={aoFechar}>
      {rascunho && tarefa && (
        <p className="qd-rascunho">
          {t({ pt: 'Na outra aba, o título ficou "', en: 'In the other tab, the title became "' })}{tarefa.titulo}
          {t({ pt: '". Abaixo está a sua edição. Salvar grava a sua por cima.', en: '". Below is your edit. Saving replaces theirs with yours.' })}
        </p>
      )}
      <form onSubmit={enviar} noValidate>
        <label htmlFor={`${id}t`}>{t({ pt: 'Título', en: 'Title' })}</label>
        <input ref={campoTitulo} id={`${id}t`} name="titulo" className="campo" defaultValue={v.titulo} maxLength={120} autoComplete="off" autoFocus
          aria-invalid={semTitulo} aria-describedby={semTitulo ? `${id}e` : undefined} onChange={() => setSemTitulo(false)} />
        {semTitulo && <p id={`${id}e`} className="qd-erro-campo">{t({ pt: 'Escreva um título para salvar.', en: 'Write a title to save.' })}</p>}
        <label htmlFor={`${id}d`}>{t({ pt: 'Descrição', en: 'Description' })}</label>
        <textarea id={`${id}d`} name="descricao" className="campo" rows={5} defaultValue={v.descricao} maxLength={2000} />
        <div className="qd-dupla">
          <div>
            <label htmlFor={`${id}c`}>{t({ pt: 'Coluna', en: 'Column' })}</label>
            <select id={`${id}c`} name="coluna" className="campo" defaultValue={v.coluna}>
              {COLUNAS.map((c) => <option key={c} value={c}>{t(nomeColuna[c])}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}p`}>{t({ pt: 'Prioridade', en: 'Priority' })}</label>
            <select id={`${id}p`} name="prioridade" className="campo" defaultValue={v.prioridade}>
              {(['baixa', 'media', 'alta'] as const).map((p) => <option key={p} value={p}>{t(nomePrioridade[p])}</option>)}
            </select>
          </div>
        </div>
        <div className="qd-acoes">
          <button type="submit" className="botao principal">{t({ pt: 'Salvar', en: 'Save' })}</button>
          <button type="button" className="botao" onClick={aoFechar}>{t({ pt: 'Cancelar', en: 'Cancel' })}</button>
          {tarefa && <button type="button" className="qd-texto qd-excluir" onClick={aoExcluir}>{t({ pt: 'Excluir', en: 'Delete' })}</button>}
        </div>
      </form>
    </Janela>
  )
}

export function DialogoRepor({ aoFechar, aoConfirmar }: { aoFechar: () => void; aoConfirmar: () => void }) {
  const { t } = useIdioma()
  return (
    <Janela titulo={t({ pt: 'Repor os exemplos?', en: 'Restore the samples?' })} aoFechar={aoFechar}>
      <p>{t({ pt: 'Todas as tarefas do quadro serão apagadas e as de exemplo voltam no lugar. Não dá para desfazer.', en: 'Every task on the board will be deleted and the sample ones come back. This cannot be undone.' })}</p>
      <div className="qd-acoes">
        <button type="button" className="botao principal" onClick={aoConfirmar}>{t({ pt: 'Apagar e repor', en: 'Delete and restore' })}</button>
        <button type="button" className="botao" autoFocus onClick={aoFechar}>{t({ pt: 'Cancelar', en: 'Cancel' })}</button>
      </div>
    </Janela>
  )
}
