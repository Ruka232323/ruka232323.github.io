import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { api, chamar, ErroApi, prontaApi, type RespostaCrua, type Tarefa, type Transporte } from '../../lib/api'
import { useIdioma } from '../../lib/i18n'
import type { Documento, Esquema } from '../../../server/openapi'
import { comoCurl, descreverTipo, listarOperacoes, montarRequisicao, pintar, resolver, type OperacaoListada } from './requisicao'
import './api.css'

const bonito = (v: unknown) => JSON.stringify(v, null, 2)

function Json({ texto }: { texto: string }) {
  return <pre className="ap-json">{pintar(texto).map((p, i) => (p.tipo === 'resto' ? p.texto : <span key={i} className={`ap-${p.tipo}`}>{p.texto}</span>))}</pre>
}

export function Console() {
  const { t, idioma } = useIdioma()
  const [doc, setDoc] = useState<Documento | null>(null)
  const [transporte, setTransporte] = useState<Transporte>('sw')
  const [erro, setErro] = useState<ErroApi | null>(null)
  const [escolhida, setEscolhida] = useState(() => location.hash.slice(1))
  /** Última tarefa vista, para os campos de id e versão já virem preenchidos. */
  const [tarefa, setTarefa] = useState<Tarefa | null>(null)

  const abrir = useCallback(async () => {
    setErro(null)
    try {
      setTransporte(await prontaApi(idioma))
      const [d, tarefas] = await Promise.all([api(idioma).openapi(), api(idioma).listarTudo()])
      setDoc(d)
      setTarefa((atual) => atual ?? tarefas[0] ?? null)
    } catch (e) { setErro(e as ErroApi) }
  }, [idioma])
  useEffect(() => { void abrir() }, [abrir])
  useEffect(() => {
    const ler = () => {
      flushSync(() => setEscolhida(location.hash.slice(1)))
      const titulo = document.getElementById('ap-titulo')
      if (!titulo) return
      titulo.focus({ preventScroll: true })
      // No celular a rota fica abaixo da lista; no computador ela já está à vista.
      const { top } = titulo.getBoundingClientRect()
      if (top < 0 || top > innerHeight * 0.6) titulo.scrollIntoView()
    }
    addEventListener('hashchange', ler)
    return () => removeEventListener('hashchange', ler)
  }, [])

  if (erro) {
    return (
      <div className="ap-estado" role="alert">
        <h2>{erro.titulo}</h2><p>{erro.message}</p>
        <button type="button" className="botao principal" onClick={() => void abrir()}>{t({ pt: 'Tentar de novo', en: 'Try again' })}</button>
      </div>
    )
  }
  if (!doc) return <div className="ap-estado" role="status"><p>{t({ pt: 'Iniciando a API', en: 'Starting the API' })}</p></div>

  const operacoes = listarOperacoes(doc)
  const atual = operacoes.find((o) => o.op.operationId === escolhida) ?? operacoes.find((o) => o.op.operationId === 'listarTarefas')!
  return (
    <div className="ap">
      <p className="ap-onde">{{
        sw: t({ pt: 'Quem responde agora é um Service Worker neste navegador. As tarefas são as mesmas do Quadro.', en: 'A Service Worker in this browser is answering right now. The tasks are the same ones shown on the Board.' }),
        pagina: t({ pt: 'O Service Worker não está disponível aqui, então a própria página executa a API. As tarefas são as mesmas do Quadro.', en: 'The Service Worker is not available here, so the page itself runs the API. The tasks are the same ones shown on the Board.' }),
        dev: t({ pt: 'Quem responde agora é o servidor de desenvolvimento, com dados em memória.', en: 'The development server is answering right now, with in-memory data.' }),
      }[transporte]}</p>
      <div className="ap-grade">
        <nav aria-label={t({ pt: 'Rotas', en: 'Routes' })}>
          <ul>
            {operacoes.map((o) => (
              <li key={o.op.operationId}>
                <a href={`#${o.op.operationId}`} aria-current={o === atual ? 'true' : undefined}>
                  <span className="ap-resumo">{o.op.summary}</span>
                  <code><b className={`ap-m-${o.metodo.toLowerCase()}`}>{o.metodo}</b> {o.caminho.replace('/api/v1', '')}</code>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Rota key={atual.op.operationId} doc={doc} operacao={atual} tarefa={tarefa} aoVerTarefa={setTarefa} />
      </div>
    </div>
  )
}

function Campos({ doc, esquema }: { doc: Documento; esquema: Esquema }) {
  const { t, idioma } = useIdioma()
  const e = resolver(doc, esquema)
  return (
    <dl className="ap-campos">
      {Object.entries(e.properties ?? {}).map(([nome, p]) => (
        <div key={nome}>
          <dt><code>{nome}</code>{e.required?.includes(nome) && <span> {t({ pt: 'obrigatório', en: 'required' })}</span>}</dt>
          <dd><span className="ap-tipo">{descreverTipo(p, idioma)}</span>{p.description && <span>{p.description}</span>}</dd>
        </div>
      ))}
    </dl>
  )
}

interface Resultado extends RespostaCrua { metodo: string; url: string }

function Rota({ doc, operacao, tarefa, aoVerTarefa }: { doc: Documento; operacao: OperacaoListada; tarefa: Tarefa | null; aoVerTarefa: (t: Tarefa | null) => void }) {
  const { t, idioma, local } = useIdioma()
  const { op, metodo, caminho } = operacao
  const conteudo = op.requestBody?.content['application/json']
  const exemplos = Object.entries(conteudo?.examples ?? {})
  const [exemplo, setExemplo] = useState(exemplos[0]?.[0] ?? '')
  const [corpo, setCorpo] = useState(() => (exemplos[0] ? bonito(exemplos[0][1].value) : ''))
  const [valores, setValores] = useState<Record<string, string>>(() => ({ id: tarefa?.id ?? '', 'If-Match': tarefa ? `"${tarefa.versao}"` : '' }))
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [falha, setFalha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const requisicao = montarRequisicao(operacao, valores, corpo, idioma)
  const destrutiva = metodo === 'DELETE' || op.operationId === 'reporExemplo'

  // Trocar o idioma troca os exemplos; o que a pessoa escreveu fica.
  const anterior = useRef(conteudo)
  useEffect(() => {
    const antes = anterior.current?.examples[exemplo]
    const agora = conteudo?.examples[exemplo]
    if (antes && agora) setCorpo((c) => (c === bonito(antes.value) ? bonito(agora.value) : c))
    anterior.current = conteudo
  }, [conteudo, exemplo])

  const enviar = async () => {
    setConfirmar(false)
    setEnviando(true)
    setFalha('')
    try {
      const r = await chamar(metodo, requisicao.url, requisicao.cabecalhos, requisicao.corpo)
      setResultado({ ...r, metodo, url: requisicao.url })
      if (r.status < 300 && metodo === 'DELETE') aoVerTarefa((await api(idioma).listarTudo())[0] ?? null)
      else if (r.status < 300 && r.texto) {
        const d = JSON.parse(r.texto) as Partial<Tarefa> & { itens?: Tarefa[] }
        if (d.id && d.versao) aoVerTarefa(d as Tarefa)
        else if (d.itens?.[0]) aoVerTarefa(d.itens[0])
      }
    } catch { setFalha(t({ pt: 'A requisição não chegou ao fim. Recarregue a página e tente de novo.', en: 'The request did not complete. Reload the page and try again.' })) }
    setEnviando(false)
  }
  const aoEnviar = (e: FormEvent) => { e.preventDefault(); if (destrutiva) setConfirmar(true); else void enviar() }

  /** Depois de um 412 ou de uma alteração, a versão do campo ficou para trás. */
  const etagNova = resultado?.cabecalhos.find(([k]) => k === 'etag')?.[1]
  const versaoVelha = etagNova && valores['If-Match'] && etagNova !== valores['If-Match'] && op.parameters?.some((p) => p.name === 'If-Match')

  return (
    <article className="ap-rota" aria-labelledby="ap-titulo">
      <h2 id="ap-titulo" tabIndex={-1}>{op.summary}</h2>
      <p className="ap-caminho"><code><b className={`ap-m-${metodo.toLowerCase()}`}>{metodo}</b> {caminho}</code></p>
      <p>{op.description}</p>

      <form onSubmit={aoEnviar}>
        {op.parameters?.map((p) => {
          const id = `ap-p-${p.name}`
          const mudar = (v: string) => setValores((x) => ({ ...x, [p.name]: v }))
          return (
            <div key={p.name} className="ap-param">
              <label htmlFor={id}><code>{p.name}</code>{p.required && <span> {t({ pt: 'obrigatório', en: 'required' })}</span>}</label>
              {p.schema.enum
                ? <select id={id} className="campo" value={valores[p.name] ?? ''} onChange={(e) => mudar(e.target.value)} aria-describedby={`${id}-d`}>
                    <option value="">{t({ pt: 'Qualquer', en: 'Any' })}</option>
                    {p.schema.enum.map((v) => <option key={v}>{v}</option>)}
                  </select>
                : <input id={id} className="campo" value={valores[p.name] ?? ''} onChange={(e) => mudar(e.target.value)} aria-describedby={`${id}-d`}
                    placeholder={p.schema.default === undefined ? undefined : String(p.schema.default)} autoComplete="off" spellCheck={false} required={p.in === 'path'} />}
              <p id={`${id}-d`}>{p.description}</p>
            </div>
          )
        })}
        {conteudo && (
          <div className="ap-corpo">
            <label htmlFor="ap-exemplo">{t({ pt: 'Exemplo', en: 'Example' })}</label>
            <select id="ap-exemplo" className="campo" value={exemplo} onChange={(e) => { setExemplo(e.target.value); setCorpo(bonito(conteudo.examples[e.target.value]!.value)) }}>
              {exemplos.map(([k, x]) => <option key={k} value={k}>{x.summary}</option>)}
            </select>
            <label htmlFor="ap-corpo">{t({ pt: 'Corpo da requisição', en: 'Request body' })}</label>
            <textarea id="ap-corpo" className="campo ap-editor" value={corpo} onChange={(e) => setCorpo(e.target.value)} rows={Math.min(14, Math.max(4, corpo.split('\n').length + 1))} spellCheck={false} />
          </div>
        )}
        {confirmar
          ? <div className="ap-confirmar" role="alertdialog" aria-labelledby="ap-conf" onKeyDown={(e) => { if (e.key === 'Escape') setConfirmar(false) }}>
              <p id="ap-conf">{metodo === 'DELETE'
                ? `${t({ pt: 'Excluir', en: 'Delete' })} ${tarefa && tarefa.id === valores.id ? `"${tarefa.titulo}"` : t({ pt: 'esta tarefa', en: 'this task' })}? ${t({ pt: 'Ela some também do Quadro, sem volta.', en: 'It also disappears from the Board for good.' })}`
                : t({ pt: 'Apagar todas as tarefas e repor as de exemplo? O Quadro muda junto, sem volta.', en: 'Delete every task and restore the samples? The Board changes too, for good.' })}</p>
              <button type="button" className="botao principal" onClick={() => void enviar()}>{metodo === 'DELETE' ? t({ pt: 'Excluir', en: 'Delete' }) : t({ pt: 'Apagar e repor', en: 'Delete and restore' })}</button>
              <button type="button" className="botao" autoFocus onClick={() => setConfirmar(false)}>{t({ pt: 'Cancelar', en: 'Cancel' })}</button>
            </div>
          : <button type="submit" className="botao principal" disabled={enviando}>{t({ pt: 'Enviar', en: 'Send' })}</button>}
      </form>

      <section className="ap-resposta" aria-labelledby="ap-r" aria-live="polite">
        <h3 id="ap-r">{t({ pt: 'Resposta', en: 'Response' })}</h3>
        {falha && <p className="ap-falha">{falha}</p>}
        {!resultado && !falha && <p className="ap-fraco">{t({ pt: 'Envie a requisição para ver a resposta aqui.', en: 'Send the request to see the response here.' })}</p>}
        {resultado && !falha && (
          <>
            <p className="ap-linha">
              <strong className={resultado.status >= 400 ? 'ap-ruim' : 'ap-bom'}>{resultado.status}</strong>
              <span>{op.responses[resultado.status]?.description}</span>
              <span className="ap-tempo">{resultado.ms.toLocaleString(local, { maximumFractionDigits: 1 })} ms</span>
            </p>
            <p className="ap-pedido"><code>{resultado.metodo} {resultado.url}</code></p>
            {versaoVelha && (
              <p className="ap-dica">{t({ pt: 'A tarefa agora está na versão', en: 'The task is now at version' })} {etagNova}.{' '}
                <button type="button" onClick={() => setValores((v) => ({ ...v, 'If-Match': etagNova }))}>{t({ pt: 'Usar no If-Match', en: 'Use it in If-Match' })}</button>
              </p>
            )}
            {resultado.texto ? <Json texto={formatar(resultado.texto)} /> : <p className="ap-fraco">{t({ pt: 'Resposta sem corpo.', en: 'The response has no body.' })}</p>}
            <details>
              <summary>{t({ pt: 'Cabeçalhos', en: 'Headers' })} ({resultado.cabecalhos.length})</summary>
              <dl className="ap-cabs">{resultado.cabecalhos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </details>
          </>
        )}
      </section>

      <section className="ap-doc" aria-label={t({ pt: 'Referência', en: 'Reference' })}>
        {conteudo && <><h3>{t({ pt: 'Campos do corpo', en: 'Body fields' })}</h3><Campos doc={doc} esquema={conteudo.schema} /></>}
        <h3>{t({ pt: 'Respostas possíveis', en: 'Possible responses' })}</h3>
        <dl className="ap-status">{Object.entries(op.responses).map(([s, r]) => <div key={s}><dt>{s}</dt><dd>{r.description}</dd></div>)}</dl>
        <details>
          <summary>{t({ pt: 'A mesma chamada no terminal', en: 'The same call in a terminal' })}</summary>
          <p>{t({ pt: 'Vale para a API em Node, iniciada com', en: 'Works with the API on Node, started with' })} <code>npm run api</code>. {t({ pt: 'Ela tem os próprios dados, então os ids são outros.', en: 'It keeps its own data, so the ids are different.' })}</p>
          <pre className="ap-json">{comoCurl(metodo, 'http://127.0.0.1:8787', requisicao)}</pre>
        </details>
      </section>
    </article>
  )
}

function formatar(texto: string) {
  try { return bonito(JSON.parse(texto)) } catch { return texto }
}
