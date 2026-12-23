import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Janela, Separadores, data as dataPt, descarregar, numero } from '../../comum/ui'
import { MAX_POR_REGRA, euro, relatorioCsv, type DocumentoGuardado, type Ocorrencia, type Resultado } from './auditoria'
import { MAX_BYTES, type Pedido, type Resposta } from './mensagens'
import { IDS_REGRA, REGRAS, type Gravidade, type IdRegra } from './regras'
import { ESTADOS, NOME_REGIAO, NOME_TAXA, TIPOS_DOCUMENTO, ehCodigoTaxa, ehRegiao, taxaEm } from './tabelas'
import './saft.css'

type Origem = { nome: string; exemplo?: 'com' | 'sem' }
type Estado =
  | { fase: 'a-ler'; origem: Origem; lidos: number; total: number; documentos: number }
  | { fase: 'pronto'; origem: Origem; r: Resultado; bytes: number; ms: number }
  | { fase: 'erro'; origem: Origem; mensagem: string }
type Aba = 'ocorrencias' | 'iva' | 'series' | 'regras'

const MES = (m: string) => { const t = new Date(`${m}-15T12:00:00`); return Number.isNaN(t.getTime()) ? 'Data ilegível' : t.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' }) }
const taxaPt = (t: number) => `${numero(t, Number.isInteger(t) ? 0 : 2)}%`
const mb = (b: number) => (b < 1024 ** 2 ? `${numero(b / 1024)} KB` : `${numero(b / 1024 ** 2, 1)} MB`)
const gravidadeDe = (r: IdRegra) => REGRAS[r].gravidade
const PASSO = 100
const NOMES_TABELA: Record<string, string> = { GeneralLedgerEntries: 'movimentos contabilísticos', GeneralLedgerAccounts: 'plano de contas', Supplier: 'fornecedores', MovementOfGoods: 'documentos de transporte', WorkingDocuments: 'documentos de conferência', Payments: 'recibos' }

function Gravidade_({ g }: { g: Gravidade }) {
  return <span className={`etiqueta ${g === 'erro' ? 'mau' : 'atencao'}`}>{g === 'erro' ? 'Erro' : 'Aviso'}</span>
}

function useAuditoria() {
  const [estado, setEstado] = useState<Estado>({ fase: 'a-ler', origem: { nome: '' }, lidos: 0, total: 0, documentos: 0 })
  const worker = useRef<Worker | null>(null)
  const parar = useCallback(() => { worker.current?.terminate(); worker.current = null }, [])
  const iniciar = useCallback((origem: Origem, pedido: Pedido) => {
    parar()
    const w = (worker.current = new Worker(new URL('./saft.worker.ts', import.meta.url), { type: 'module' }))
    setEstado({ fase: 'a-ler', origem, lidos: 0, total: pedido.tipo === 'auditar' ? pedido.ficheiro.size : 0, documentos: 0 })
    w.onmessage = ({ data: m }: MessageEvent<Resposta>) => {
      if (worker.current !== w) return
      if (m.tipo === 'progresso') setEstado({ fase: 'a-ler', origem, lidos: m.lidos, total: m.total, documentos: m.documentos })
      else if (m.tipo === 'fim') { setEstado({ fase: 'pronto', origem, r: m.resultado, bytes: m.bytes, ms: m.ms }); parar() }
      else if (m.tipo === 'erro') { setEstado({ fase: 'erro', origem, mensagem: m.mensagem }); parar() }
    }
    w.onerror = () => { if (worker.current === w) { setEstado({ fase: 'erro', origem, mensagem: 'A leitura parou de forma inesperada. Tente de novo.' }); parar() } }
    w.postMessage(pedido)
  }, [parar])
  const exemplo = useCallback((comErros: boolean) => iniciar({ nome: comErros ? 'exemplo-com-erros.xml' : 'exemplo-sem-erros.xml', exemplo: comErros ? 'com' : 'sem' }, { tipo: 'exemplo', comErros }), [iniciar])
  const abrir = useCallback((f: File) => {
    const origem = { nome: f.name }
    if (f.size > MAX_BYTES) { parar(); setEstado({ fase: 'erro', origem, mensagem: 'O ficheiro tem mais de 1 GB. Exporte um período mais curto.' }); return }
    iniciar(origem, { tipo: 'auditar', ficheiro: f })
  }, [iniciar, parar])
  const cancelar = useCallback(() => { parar(); setEstado((e) => ({ fase: 'erro', origem: e.origem, mensagem: 'Leitura cancelada. Nada ficou guardado.' })) }, [parar])
  useEffect(() => { exemplo(true); return parar }, [exemplo, parar])
  return { estado, exemplo, abrir, cancelar }
}

function descarregarExemplo(comErros: boolean) {
  const w = new Worker(new URL('./saft.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = ({ data: m }: MessageEvent<Resposta>) => {
    if (m.tipo === 'ficheiro') descarregar(comErros ? 'saft-exemplo-com-erros.xml' : 'saft-exemplo-sem-erros.xml', m.blob, 'application/xml')
    w.terminate()
  }
  w.postMessage({ tipo: 'descarregar', comErros } satisfies Pedido)
}

export function Saft() {
  const { estado, exemplo, abrir, cancelar } = useAuditoria()
  const [aba, setAba] = useState<Aba>('ocorrencias')
  const [ficheiros, setFicheiros] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const pronto = estado.fase === 'pronto' ? estado : null
  const erros = pronto ? contar(pronto.r, 'erro') : 0
  const avisos = pronto ? contar(pronto.r, 'aviso') : 0

  return (
    <div className="app saft" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) abrir(f) }}>
      <div className="app-barra">
        <div className="saft-ficheiro">
          <h2>{pronto ? pronto.r.cabecalho.empresa : estado.origem.nome || 'A preparar o exemplo'}</h2>
          <p>{pronto ? `NIF ${pronto.r.cabecalho.nif}, de ${dataPt(pronto.r.cabecalho.inicio)} a ${dataPt(pronto.r.cabecalho.fim)}. ${pronto.origem.nome}, ${mb(pronto.bytes)}` : estado.fase === 'erro' ? 'Sem resultado para mostrar' : 'A ler o ficheiro'}</p>
        </div>
        <div className="saft-acoes fim">
          <button type="button" className="bt principal" onClick={() => entrada.current?.click()}>Abrir ficheiro SAF-T</button>
          <button type="button" className="bt" onClick={() => setFicheiros(true)}>Exemplos</button>
          <button type="button" className="bt" disabled={!pronto?.r.ocorrencias.length} onClick={() => pronto && descarregar('relatorio-saft.csv', relatorioCsv(pronto.r), 'text/csv;charset=utf-8')}>Exportar relatório</button>
          <input ref={entrada} type="file" accept=".xml,text/xml,application/xml" className="so-leitor" tabIndex={-1} aria-label="Ficheiro SAF-T em XML" onChange={(e) => { const f = e.target.files?.[0]; if (f) abrir(f); e.target.value = '' }} />
        </div>
      </div>
      <div className="app-corpo saft-corpo">
        <p className="so-leitor" role="status">{pronto ? `Leitura terminada: ${numero(erros)} erros e ${numero(avisos)} avisos` : ''}</p>
        {estado.fase === 'a-ler' && <Leitura {...estado} cancelar={cancelar} />}
        {estado.fase === 'erro' && (
          <div className="saft-falha">
            <p className="nota mau" role="alert">{estado.mensagem}</p>
            <p>O ficheiro é lido só neste computador. Exporte-o de novo do programa de faturação ou veja como funciona com um exemplo.</p>
            <div><button type="button" className="bt" onClick={() => exemplo(true)}>Voltar ao exemplo com erros</button></div>
          </div>
        )}
        {pronto && (
          <>
            <dl className="indicadores">
              <div><dt>Erros</dt><dd className={erros ? 'saft-mau' : ''}>{numero(erros)}</dd></div>
              <div><dt>Avisos</dt><dd className={avisos ? 'saft-atencao' : ''}>{numero(avisos)}</dd></div>
              <div><dt>Documentos</dt><dd>{numero(pronto.r.documentos)} <small>{numero(pronto.r.anulados)} anulados</small></dd></div>
              <div><dt>Vendas sem IVA</dt><dd>{euro(pronto.r.liquido)}</dd></div>
              <div><dt>IVA dos documentos</dt><dd>{euro(pronto.r.iva)}</dd></div>
            </dl>
            <Separadores<Aba> rotulo="Resultado da auditoria" atual={aba} mudar={setAba} itens={[
              { id: 'ocorrencias', nome: 'Ocorrências' }, { id: 'iva', nome: 'Mapa do IVA' }, { id: 'series', nome: `Séries (${pronto.r.series.length})` }, { id: 'regras', nome: `Regras verificadas (${IDS_REGRA.length})` },
            ]}>
              <div className="saft-painel">
                {aba === 'ocorrencias' && <Ocorrencias key={pronto.origem.nome + pronto.ms} r={pronto.r} />}
                {aba === 'iva' && <MapaIva r={pronto.r} />}
                {aba === 'series' && <Series r={pronto.r} />}
                {aba === 'regras' && <Regras r={pronto.r} />}
              </div>
            </Separadores>
          </>
        )}
      </div>
      <p className="saft-rodape">O ficheiro é lido neste navegador e não é enviado para lado nenhum. A assinatura dos documentos só é verificada na forma: confirmar que é autêntica exige a chave pública do programa de faturação.</p>
      <Janela titulo="Ficheiros de exemplo" aberta={ficheiros} fechar={() => setFicheiros(false)}>
        <div className="saft-exemplos">
          <p>Três meses de faturação de uma empresa fictícia, com séries no continente, nos Açores e na Madeira.</p>
          {([[true, 'Com erros', 'Tem erros plantados em sítios conhecidos: totais, taxas, NIF, numeração e outros.'], [false, 'Sem erros', 'Os mesmos documentos, todos corretos. A auditoria não deve apontar nada.']] as const).map(([c, nome, texto]) => (
            <section key={nome}>
              <h3>{nome}</h3><p>{texto}</p>
              <button type="button" className="bt principal" onClick={() => { setFicheiros(false); setAba('ocorrencias'); exemplo(c) }}>Examinar</button>
              <button type="button" className="bt" onClick={() => descarregarExemplo(c)}>Descarregar XML</button>
            </section>
          ))}
        </div>
      </Janela>
    </div>
  )
}

const contar = (r: Resultado, g: Gravidade) => IDS_REGRA.reduce((s, id) => s + (gravidadeDe(id) === g ? r.porRegra[id] ?? 0 : 0), 0)

function Leitura({ lidos, total, documentos, cancelar }: { lidos: number; total: number; documentos: number; cancelar: () => void }) {
  const p = total ? Math.min(100, Math.round((lidos / total) * 100)) : undefined
  return (
    <div className="saft-leitura">
      <p>{p === undefined ? 'A examinar o exemplo' : `${p}% lido, ${mb(lidos)} de ${mb(total)}`}. {documentos > 0 && `${numero(documentos)} documentos examinados.`}</p>
      <div className="progresso" role="progressbar" aria-label="Leitura do ficheiro" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}><i style={{ width: `${p ?? 30}%` }} /></div>
      <div><button type="button" className="bt" onClick={cancelar}>Cancelar</button></div>
    </div>
  )
}

function Ocorrencias({ r }: { r: Resultado }) {
  const [gravidade, setGravidade] = useState<Gravidade | ''>('')
  const [regra, setRegra] = useState<IdRegra | ''>('')
  const [procura, setProcura] = useState('')
  const [mostrar, setMostrar] = useState(PASSO)
  const [escolhida, setEscolhida] = useState<number | null>(r.ocorrencias.find((o) => o.documento)?.id ?? null)
  const [janela, setJanela] = useState(false)
  const comErros = IDS_REGRA.filter((id) => r.porRegra[id] && (!gravidade || gravidadeDe(id) === gravidade)).sort((a, b) => Number(gravidadeDe(a) === 'aviso') - Number(gravidadeDe(b) === 'aviso'))
  const visiveis = useMemo(() => {
    const t = procura.trim().toLowerCase()
    return r.ocorrencias.filter((o) => (!gravidade || gravidadeDe(o.regra) === gravidade) && (!regra || o.regra === regra)
      && (!t || `${o.alvo} ${o.detalhe} ${o.documento ? r.guardados[o.documento]?.nomeCliente ?? '' : ''}`.toLowerCase().includes(t)))
  }, [r, gravidade, regra, procura])
  const atual = visiveis.find((o) => o.id === escolhida)
  const cortadas = IDS_REGRA.filter((id) => (r.porRegra[id] ?? 0) > MAX_POR_REGRA)

  if (!r.ocorrencias.length) {
    return <div className="vazio"><h3>Nada a apontar</h3><p>Os {numero(r.documentos)} documentos passaram nas {IDS_REGRA.length} regras desta ferramenta. Falta ainda a validação oficial.</p></div>
  }
  const abrir = (id: number) => { setEscolhida(id); if (!matchMedia('(min-width: 1100px)').matches) setJanela(true) }
  return (
    <>
      <div className="saft-filtros">
        <div className="saft-campo">
          <select className="entrada" aria-label="Gravidade" value={gravidade} onChange={(e) => { setGravidade(e.target.value as Gravidade | ''); setRegra(''); setMostrar(PASSO) }}>
            <option value="">Erros e avisos</option><option value="erro">Só erros</option><option value="aviso">Só avisos</option>
          </select>
        </div>
        <div className="saft-campo saft-largo">
          <select className="entrada" aria-label="Regra" value={regra} onChange={(e) => { setRegra(e.target.value as IdRegra | ''); setMostrar(PASSO) }}>
            <option value="">Todas as regras com ocorrências</option>
            {comErros.map((id) => <option key={id} value={id}>{REGRAS[id].titulo} ({numero(r.porRegra[id]!)})</option>)}
          </select>
        </div>
        <div className="saft-campo saft-largo"><input className="entrada" type="search" aria-label="Procurar" value={procura} placeholder="Procurar documento, série ou cliente" onChange={(e) => { setProcura(e.target.value); setMostrar(PASSO) }} /></div>
        <p className="saft-conta" role="status">{numero(visiveis.length)} de {numero(r.ocorrencias.length)}</p>
      </div>
      {cortadas.length > 0 && <p className="nota">Só se listam as primeiras {numero(MAX_POR_REGRA)} ocorrências de cada regra. As contagens incluem todas.</p>}
      <div className="saft-dois">
        <div className="tabela-caixa saft-lista" tabIndex={0} role="region" aria-label="Lista de ocorrências">
          <table className="tabela">
            <thead><tr><th className="saft-c1">Gravidade</th><th>Ocorrência</th><th className="saft-c3">Esperado</th><th className="saft-c3">Encontrado</th></tr></thead>
            <tbody>
              {visiveis.slice(0, mostrar).map((o) => (
                <tr key={o.id} aria-selected={o.id === escolhida} onClick={() => abrir(o.id)}>
                  <td><Gravidade_ g={gravidadeDe(o.regra)} /></td>
                  <td><span className="saft-so-telemovel"><Gravidade_ g={gravidadeDe(o.regra)} /></span><button type="button" className="saft-abrir" onClick={(e) => { e.stopPropagation(); abrir(o.id) }}>{REGRAS[o.regra].titulo}</button><small>{o.alvo}{o.linha ? `, linha ${o.linha}` : ''}</small></td>
                  <td>{o.esperado}</td><td className="saft-valor">{o.encontrado}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visiveis.length && <p className="vazio">Nenhuma ocorrência com estes filtros.</p>}
          {visiveis.length > mostrar && <p className="saft-mais"><button type="button" className="bt" onClick={() => setMostrar(mostrar + PASSO)}>Mostrar mais {numero(Math.min(PASSO, visiveis.length - mostrar))}</button></p>}
        </div>
        <section className="saft-detalhe" aria-label="Detalhe da ocorrência" tabIndex={0}>
          {atual ? <Detalhe o={atual} r={r} /> : <p className="vazio">Escolha uma ocorrência para ver o documento e a explicação.</p>}
        </section>
      </div>
      <Janela titulo="Detalhe da ocorrência" aberta={janela && !!atual} fechar={() => setJanela(false)}>{atual && <Detalhe o={atual} r={r} />}</Janela>
    </>
  )
}

function Detalhe({ o, r }: { o: Ocorrencia; r: Resultado }) {
  const regra = REGRAS[o.regra]
  const doc = o.documento ? r.guardados[o.documento] : undefined
  return (
    <div className="saft-ficha">
      <div><Gravidade_ g={regra.gravidade} /> <strong>{regra.titulo}</strong></div>
      <p>{o.alvo}{o.linha ? `, linha ${o.linha}` : ''}. {o.detalhe}.</p>
      {(o.esperado || o.encontrado) && <dl className="saft-compara"><div><dt>Esperado</dt><dd>{o.esperado}</dd></div><div><dt>Encontrado</dt><dd className="saft-valor">{o.encontrado}</dd></div></dl>}
      <p>{regra.explicacao}</p>
      <p><strong>Como corrigir:</strong> {regra.corrigir}</p>
      {doc && <FichaDocumento d={doc} linha={o.linha} />}
      <p className="saft-fonte">Regra: {regra.fonte}</p>
    </div>
  )
}

function FichaDocumento({ d, linha }: { d: DocumentoGuardado; linha?: string }) {
  return (
    <section aria-label={`Documento ${d.numero}`} className="saft-doc">
      <h3>{d.numero}</h3>
      <p>{TIPOS_DOCUMENTO[d.tipo] ?? `Tipo ${d.tipo}`} de {dataPt(d.data)}, estado {(ESTADOS[d.estado] ?? d.estado).toLowerCase()}. {d.nomeCliente} ({d.cliente}). ATCUD {d.atcud || 'em falta'}.</p>
      <div className="tabela-caixa" tabIndex={0} role="region" aria-label={`Linhas do documento ${d.numero}`}>
        <table className="tabela">
          <thead><tr><th className="num">N.º</th><th>Artigo</th><th className="num">Qtd.</th><th className="num">Preço</th><th className="num">Valor</th><th className="num">IVA</th></tr></thead>
          <tbody>
            {d.linhas.slice(0, 200).map((l, i) => (
              <tr key={i} className={linha !== undefined && l.numero === linha ? 'saft-marcada' : ''}>
                <td className="num">{l.numero}</td><td>{l.descricao}<small>{l.artigo}{l.codigoMotivo ? `, isenção ${l.codigoMotivo}` : ''}{linha === l.numero ? ', linha afetada' : ''}</small></td>
                <td className="num">{numero(l.quantidade, Number.isInteger(l.quantidade) ? 0 : 2)}</td><td className="num">{numero(l.preco / 1e6, Math.max(2, Math.min(4, l.precoCasas)))}</td>
                <td className="num">{l.debito !== null ? '-' : ''}{euro(l.debito ?? l.credito ?? 0)}</td><td className="num">{l.imposto.percentagem === null ? 'valor fixo' : taxaPt(l.imposto.percentagem)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th colSpan={4}>Total sem imposto</th><td className="num" colSpan={2}>{euro(d.liquido)}</td></tr>
            <tr><th colSpan={4}>IVA</th><td className="num" colSpan={2}>{euro(d.iva)}</td></tr>
            <tr><th colSpan={4}>Total com imposto</th><td className="num" colSpan={2}>{euro(d.bruto)}</td></tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function MapaIva({ r }: { r: Resultado }) {
  const meses = [...new Set(r.mapa.map((m) => m.mes))]
  // Continente, Açores, Madeira e só depois outros países; dentro de cada região, da taxa mais alta para a mais baixa.
  const ordem = Object.keys(NOME_REGIAO)
  const lugar = (regiao: string) => { const i = ordem.indexOf(regiao); return i < 0 ? ordem.length : i }
  const linhas = [...new Map(r.mapa.map((m) => [`${m.regiao}|${m.codigo}|${m.taxa}`, m])).entries()]
    .sort(([, a], [, b]) => lugar(a.regiao) - lugar(b.regiao) || a.regiao.localeCompare(b.regiao) || b.taxa - a.taxa || a.codigo.localeCompare(b.codigo)).map(([k]) => k)
  const foraDeVigor = (regiao: string, codigo: string, taxa: number) => ehRegiao(regiao) && ehCodigoTaxa(codigo) && !meses.some((m) => taxaEm(regiao, codigo, `${m}-28`) === taxa)
  const valor = (v: number) => (v ? numero(v / 1e6, 2) : <span className="saft-zero">0</span>)
  const de = (k: string, mes?: string) => r.mapa.filter((m) => `${m.regiao}|${m.codigo}|${m.taxa}` === k && (!mes || m.mes === mes)).reduce((s, m) => ({ base: s.base + m.base, imposto: s.imposto + m.imposto }), { base: 0, imposto: 0 })
  const total = (mes?: string) => r.mapa.filter((m) => !mes || m.mes === mes).reduce((s, m) => ({ base: s.base + m.base, imposto: s.imposto + m.imposto }), { base: 0, imposto: 0 })
  const geral = total()
  return (
    <>
      <p>Valores em euros, calculados a partir das linhas. As notas de crédito são descontadas e os documentos anulados ou já faturados ficam de fora.</p>
      <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Mapa do IVA por taxa e mês">
        <table className="tabela saft-mapa">
          <thead>
            <tr><th rowSpan={2}>Região</th><th rowSpan={2}>Taxa</th>{meses.map((m) => <th key={m} colSpan={2} className="num">{MES(m)}</th>)}<th colSpan={2} className="num">Total</th></tr>
            <tr>{[...meses, 'total'].map((m) => [<th key={`${m}b`} className="num">Base</th>, <th key={`${m}i`} className="num">IVA</th>])}</tr>
          </thead>
          <tbody>
            {linhas.map((k) => {
              const [regiao, codigo, taxa] = k.split('|') as [string, string, string]
              return (
                <tr key={k}>
                  <th scope="row">{NOME_REGIAO[regiao as 'PT'] ?? regiao}</th><td>{NOME_TAXA[codigo] ?? codigo}, {taxaPt(Number(taxa))} {foraDeVigor(regiao, codigo, Number(taxa)) && <span className="etiqueta mau">Fora de vigor</span>}</td>
                  {[...meses, undefined].map((m) => { const v = de(k, m); return [<td key={`${m}b`} className="num">{valor(v.base)}</td>, <td key={`${m}i`} className="num">{valor(v.imposto)}</td>] })}
                </tr>
              )
            })}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={2}>Total</th>{[...meses, undefined].map((m) => { const v = total(m); return [<td key={`${m}b`} className="num">{valor(v.base)}</td>, <td key={`${m}i`} className="num">{valor(v.imposto)}</td>] })}</tr></tfoot>
        </table>
      </div>
      <p>IVA declarado nos documentos: {euro(r.iva)}. Diferença para o calculado: {euro(r.iva - geral.imposto)}. Uma diferença de cêntimos por documento é normal, porque cada um arredonda o seu imposto.</p>
    </>
  )
}

function Series({ r }: { r: Resultado }) {
  return (
    <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Séries de documentos">
      <table className="tabela">
        <thead><tr><th>Série</th><th>Tipo</th><th className="num">Primeiro</th><th className="num">Último</th><th className="num">Documentos</th><th className="num">Anulados</th><th>Sequência</th><th className="num">Vendas sem IVA</th></tr></thead>
        <tbody>
          {r.series.map((s) => (
            <tr key={s.serie}>
              <th scope="row">{s.serie}</th><td>{s.tipos.map((t) => TIPOS_DOCUMENTO[t] ?? t).join(', ')}</td><td className="num">{s.primeiro}</td><td className="num">{s.ultimo}</td><td className="num">{numero(s.documentos)}</td><td className="num">{numero(s.anulados)}</td>
              <td>{s.emFalta ? <span className="etiqueta mau">{numero(s.emFalta)} em falta</span> : <span className="etiqueta bom">Completa</span>}</td><td className="num">{euro(s.liquido)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Regras({ r }: { r: Resultado }) {
  return (
    <>
      {r.ignorados.length > 0 && <p className="nota">O ficheiro traz outras tabelas que esta ferramenta não examina: {r.ignorados.map((i) => NOMES_TABELA[i] ?? i).join(', ')}.</p>}
      <div className="tabela-caixa saft-alta" tabIndex={0} role="region" aria-label="Regras verificadas">
        <table className="tabela">
          <thead><tr><th>Regra</th><th>Grupo</th><th>Gravidade</th><th>Resultado</th><th>Fonte</th></tr></thead>
          <tbody>
            {IDS_REGRA.map((id) => (
              <tr key={id}>
                <th scope="row">{REGRAS[id].titulo}<small>{REGRAS[id].explicacao}</small></th><td>{REGRAS[id].grupo}</td><td>{gravidadeDe(id) === 'erro' ? 'Erro' : 'Aviso'}</td>
                <td>{r.porRegra[id] ? <span className={`etiqueta ${gravidadeDe(id) === 'erro' ? 'mau' : 'atencao'}`}>{numero(r.porRegra[id]!)} {r.porRegra[id] === 1 ? 'ocorrência' : 'ocorrências'}</span> : <span className="etiqueta bom">Passou</span>}</td>
                <td>{REGRAS[id].fonte}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
