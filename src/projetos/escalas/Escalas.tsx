import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './escalas.css'
import { Janela, Separadores, descarregar, euros, numero } from '../../comum/ui'
import { avaliar, explicarFaltas, type Avaliacao } from './avaliacao'
import { dataCurta, diaDaSemana, escalaCsv } from './csv'
import { CENARIOS, cenario, otimizadaNormal, rascunho, type Cenario } from './dados'
import { Grelha, type Celula } from './Grelha'
import { Comparar, Equipa, Necessidades, PorPessoa, RegrasPainel, type Versao } from './Paineis'
import { PainelCelula } from './PainelCelula'
import { DIAS_CURTOS, SEMANA, chave, comTurno, horario, type Escala, type Fixos, type Problema, type Turno } from './tipos'
import type { Pedido, Resposta } from './trabalhador'
import { conflitosDosFixos, verificar } from './verificador'

type Aba = 'escala' | 'pessoas' | 'necessidade' | 'equipa' | 'comparar' | 'regras'
type Aviso = { tom: '' | 'bom' | 'atencao' | 'mau'; texto: string; detalhes?: string[] }
interface Estado { escala: Escala; fixos: Fixos }
const LIMITE = 30
const SEM_FIXOS: Fixos = new Set()
const INICIAL: Aviso = { tom: '', texto: '' }

export function Escalas() {
  const [nomeCenario, setNomeCenario] = useState<Cenario>('normal')
  const [pr, setPr] = useState<Problema>(() => cenario('normal'))
  const [{ escala, fixos }, setEstado] = useState<Estado>({ escala: otimizadaNormal, fixos: SEM_FIXOS })
  const [historico, setHistorico] = useState<Estado[]>([])
  const [versoes, setVersoes] = useState<Versao[]>([{ nome: 'Rascunho à mão', escala: rascunho }])
  const [aba, setAba] = useState<Aba>('escala')
  const [sel, setSel] = useState<Celula | null>(null)
  const [janela, setJanela] = useState(false)
  const [aviso, setAviso] = useState<Aviso>(INICIAL)
  const [aCalcular, setACalcular] = useState<{ inicio: number; solucoes: number } | null>(null)
  const [desatualizada, setDesatualizada] = useState(false)
  const operario = useRef<Worker | null>(null)

  const av = useMemo(() => avaliar(pr, escala), [pr, escala])
  const violacoes = useMemo(() => verificar(pr, escala), [pr, escala])
  const faltas = useMemo(() => explicarFaltas(pr, escala, av.cobertura), [pr, escala, av])

  const largar = useCallback(() => { operario.current?.terminate(); operario.current = null }, [])
  useEffect(() => largar, [largar])

  const otimizar = useCallback((problema: Problema, partida: Estado) => {
    const conflitos = conflitosDosFixos(problema, partida.escala, partida.fixos)
    if (conflitos.length) {
      setAviso({ tom: 'mau', texto: 'Os turnos fixados não podem ser cumpridos ao mesmo tempo que as regras. Solte ou mude um deles:', detalhes: conflitos.map((c) => c.texto) })
      return
    }
    // O mesmo operário serve para otimizações seguidas: o HiGHS só se carrega uma vez.
    const w = (operario.current ??= new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' }))
    setHistorico((h) => [...h.slice(-30), partida])
    setACalcular({ inicio: Date.now(), solucoes: 0 })
    setAviso({ tom: '', texto: 'A preparar o cálculo.' })
    w.onmessage = ({ data }: MessageEvent<Resposta>) => {
      if (data.tipo === 'progresso') {
        setEstado({ escala: data.escala, fixos: partida.fixos })
        setACalcular((c) => c && { ...c, solucoes: c.solucoes + 1 })
        setAviso({ tom: '', texto: data.fase === 'cobertura' ? 'A preencher os turnos sem quebrar nenhuma regra.' : 'Todos os lugares possíveis estão preenchidos. A melhorar folgas, preferências e fechos.' })
        return
      }
      setACalcular(null)
      if (data.tipo === 'erro' || !data.resultado) {
        setEstado(partida)
        largar()
        setAviso({ tom: 'mau', texto: 'Não foi possível concluir o cálculo neste navegador. A escala anterior foi mantida; tente outra vez.' })
        return
      }
      const r = data.resultado
      setEstado({ escala: r.escala, fixos: partida.fixos })
      setDesatualizada(false)
      const s = `${numero(r.segundos, 1)} segundos`
      const fim = avaliar(problema, r.escala)
      const qualidade = r.otimo ? `Está provado que nenhuma outra escala tem menos penalizações. Cálculo em ${s}.` : `Cálculo parado ao fim de ${s}. É a melhor escala encontrada, sem prova de que seja a melhor possível.`
      setAviso(fim.faltas ? { tom: 'atencao', texto: `Com esta equipa e estas regras ${fim.faltas === 1 ? 'fica 1 lugar' : `ficam ${fim.faltas} lugares`} por preencher. ${qualidade}` } : { tom: 'bom', texto: `Todos os turnos preenchidos e todas as regras cumpridas. ${qualidade}` })
    }
    w.onerror = () => { largar(); setACalcular(null); setEstado(partida); setAviso({ tom: 'mau', texto: 'Não foi possível carregar o motor de cálculo. Verifique a ligação e tente outra vez.' }) }
    w.postMessage({ problema, escala: partida.escala, fixos: [...partida.fixos], limite: LIMITE } satisfies Pedido)
  }, [largar])

  const parar = () => {
    largar()
    setACalcular(null)
    setAviso({ tom: 'atencao', texto: 'Cálculo parado. Ficou a melhor escala encontrada até agora; pode anular para voltar à anterior.' })
  }

  const mudarProblema = (f: (p: Problema) => Problema) => {
    setPr(f)
    setDesatualizada(true)
    setAviso({ tom: 'atencao', texto: 'Mudou os dados da semana. A escala no ecrã ainda é a anterior; otimize para a refazer.' })
  }
  const mudarTurno = (t: Turno | null) => {
    if (!sel) return
    const nova = comTurno(escala, sel.id, sel.dia, t)
    setHistorico((h) => [...h.slice(-30), { escala, fixos }])
    // Uma escolha feita à mão fica fixa: é em torno dela que se volta a otimizar.
    setEstado({ escala: nova, fixos: new Set([...fixos, chave(sel.id, sel.dia)]) })
    const antes = new Set(violacoes.map((v) => v.texto))
    const novas = verificar(pr, nova).filter((v) => !antes.has(v.texto))
    setAviso(novas.length ? { tom: 'mau', texto: 'Este turno não cumpre as regras:', detalhes: novas.map((v) => v.texto) } : { tom: 'bom', texto: 'Turno alterado e fixado. Pode continuar, ou otimizar o resto da semana em torno dele.' })
  }
  const fixar = (sim: boolean) => {
    if (!sel) return
    const s = new Set(fixos)
    if (sim) s.add(chave(sel.id, sel.dia)); else s.delete(chave(sel.id, sel.dia))
    setEstado({ escala, fixos: s })
  }
  const anular = () => {
    const h = historico.at(-1)
    if (!h) return
    // Uma pessoa entretanto adicionada ou removida mantém-se como está agora.
    setEstado({ fixos: h.fixos, escala: Object.fromEntries(pr.equipa.map((p) => [p.id, h.escala[p.id] ?? escala[p.id]!])) })
    setHistorico(historico.slice(0, -1))
    setAviso({ tom: '', texto: 'Última alteração anulada.' })
  }
  const abrirCenario = (c: Cenario) => {
    largar()
    const novo = cenario(c)
    setNomeCenario(c); setPr(novo); setSel(null); setHistorico([]); setDesatualizada(false)
    setVersoes([{ nome: 'Rascunho à mão', escala: rascunho }])
    const partida = { escala: otimizadaNormal, fixos: SEM_FIXOS }
    setEstado(partida)
    if (c === 'normal') { setACalcular(null); setAviso(INICIAL) } else { setVersoes((v) => [...v, { nome: 'Semana normal', escala: otimizadaNormal }]); otimizar(novo, partida); setHistorico([]) }
  }
  const adicionar = () => {
    const id = `n${Date.now()}`
    setEstado({ escala: { ...escala, [id]: Array<Turno | null>(7).fill(null) }, fixos })
    setVersoes((l) => l.map((v) => ({ ...v, escala: { ...v.escala, [id]: Array<Turno | null>(7).fill(null) } })))
    mudarProblema((p) => ({ ...p, equipa: [...p.equipa, { id, nome: 'Pessoa nova', contrato: 40, mensal: 1060, competencias: [], ausente: [], indisponivel: [], prefere: null, folgaPedida: [], anterior: { turnoDomingo: null, diasSeguidos: 0 } }] }))
    return id
  }
  const remover = (id: string) => {
    if (sel?.id === id) setSel(null)
    setEstado({ escala, fixos: new Set([...fixos].filter((f) => !f.startsWith(`${id}:`))) })
    mudarProblema((p) => ({ ...p, equipa: p.equipa.filter((x) => x.id !== id) }))
  }
  const escolher = (c: Celula, abrir: boolean) => {
    setSel(c)
    if (abrir && matchMedia('(max-width: 68rem)').matches) setJanela(true)
  }
  const irPara = (c: Celula) => { setAba('escala'); escolher(c, true) }

  const ocupado = !!aCalcular
  const painel = sel && pr.equipa.some((p) => p.id === sel.id) && <PainelCelula pr={pr} escala={escala} fixos={fixos} sel={sel} bloqueado={ocupado} mudar={mudarTurno} fixar={fixar} />
  const semana = `${diaDaSemana(pr.inicio, 0).getUTCDate()} a ${diaDaSemana(pr.inicio, 6).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`

  return (
    <div className="app escalas">
      <div className="app-barra">
        <h2>Semana de {semana}</h2>
        <label className="escalas-cenario">Situação<select className="entrada" value={nomeCenario} onChange={(e) => abrirCenario(e.target.value as Cenario)}>{(Object.keys(CENARIOS) as Cenario[]).map((c) => <option key={c} value={c}>{CENARIOS[c]}</option>)}</select></label>
        <div className="escalas-acoes fim">
          <button type="button" className="bt" disabled={!historico.length || ocupado} onClick={anular}>Anular</button>
          <button type="button" className="bt" disabled={!fixos.size || ocupado} onClick={() => setEstado({ escala, fixos: SEM_FIXOS })}>Soltar fixos{fixos.size > 0 && ` (${fixos.size})`}</button>
          <button type="button" className="bt" disabled={ocupado} onClick={() => descarregar(`escala-${pr.inicio}.csv`, escalaCsv(pr, escala, av), 'text/csv;charset=utf-8')}>Exportar CSV</button>
          <button type="button" className="bt" disabled={ocupado} onClick={() => print()}>Imprimir</button>
          {ocupado ? <button type="button" className="bt perigo" onClick={parar}>Parar</button> : <button type="button" className="bt principal" onClick={() => otimizar(pr, { escala, fixos })}>Otimizar</button>}
        </div>
      </div>
      <div className="app-corpo escalas-corpo">
        <Indicadores av={av} regras={violacoes.length} />
        <div className={aviso.texto ? `nota ${aviso.tom}` : 'so-leitor'} role="status">
          <p>{aviso.texto}{aCalcular && <Relogio {...aCalcular} />}</p>
          {aviso.detalhes && <ul>{aviso.detalhes.map((d) => <li key={d}>{d}</li>)}</ul>}
        </div>
        <Separadores<Aba> rotulo="Vistas da escala" atual={aba} mudar={setAba} itens={[{ id: 'escala', nome: 'Escala' }, { id: 'pessoas', nome: 'Por pessoa' }, { id: 'necessidade', nome: 'Necessidade' }, { id: 'equipa', nome: 'Equipa' }, { id: 'comparar', nome: 'Comparar' }, { id: 'regras', nome: 'Regras e prioridades' }]}>
          <div className="escalas-vista">
            {aba === 'escala' && (
              <div className="escalas-principal">
                <div>
                  <Grelha pr={pr} escala={escala} fixos={fixos} av={av} violacoes={violacoes} sel={sel} escolher={escolher} />
                  <p className="escalas-legenda"><span><i className="escalas-cor manha" />M, manhã</span><span><i className="escalas-cor tarde" />T, tarde</span><span><i className="escalas-cor fecho" />F, fecho</span><span><i className="escalas-cor fixo" />contorno: fixado à mão</span><span><b className="escalas-mau">!</b> regra não cumprida</span><span>+8: horas suplementares</span></p>
                </div>
                <aside aria-label="Detalhe e problemas">
                  <div className="escalas-so-largo">{painel || <p className="escalas-dica">Escala já otimizada para esta semana. Escolha uma célula para ver o efeito de cada turno antes de o trocar.</p>}</div>
                  <h2>Por resolver{faltas.length + violacoes.length > 0 && ` (${faltas.length + violacoes.length})`}</h2>
                  {!faltas.length && !violacoes.length && <p>Nada por resolver: cobertura completa e regras cumpridas.</p>}
                  <ul className="escalas-problemas">
                    {faltas.map((f) => <li key={f.texto}><details><summary><b>{f.texto}</b></summary><p>Porque não há quem preencha:</p><ul>{f.porque.map((m) => <li key={m}>{m}</li>)}</ul></details></li>)}
                    {violacoes.map((v) => <li key={v.regra + v.pessoa + v.dia}><span className="etiqueta mau">Regra</span> {v.texto} <button type="button" className="bt simples" onClick={() => irPara({ id: v.pessoa, dia: v.dia })}>Ver<span className="so-leitor"> na escala</span></button></li>)}
                  </ul>
                </aside>
              </div>
            )}
            {aba === 'pessoas' && <PorPessoa pr={pr} av={av} />}
            {aba === 'necessidade' && <Necessidades pr={pr} mudar={mudarProblema} bloqueado={ocupado} />}
            {aba === 'equipa' && <Equipa pr={pr} mudar={mudarProblema} bloqueado={ocupado} adicionar={adicionar} remover={remover} />}
            {aba === 'comparar' && <Comparar pr={pr} versoes={versoes} atual={escala} bloqueado={ocupado} guardar={() => setVersoes((v) => [...v, { nome: `Versão ${v.length}`, escala }])} repor={(v) => { setHistorico((h) => [...h, { escala, fixos }]); setEstado({ escala: v.escala, fixos: SEM_FIXOS }); setAviso({ tom: '', texto: `Está a ver: ${v.nome}. Pode anular para voltar à escala anterior.` }) }} />}
            {aba === 'regras' && <RegrasPainel pr={pr} av={av} mudar={mudarProblema} bloqueado={ocupado} />}
          </div>
        </Separadores>
        {desatualizada && aba !== 'escala' && !ocupado && <div className="escalas-rodape"><button type="button" className="bt principal" onClick={() => { setAba('escala'); otimizar(pr, { escala, fixos }) }}>Otimizar com estes dados</button></div>}
      </div>
      <Janela titulo="Trocar turno" aberta={janela && !!sel} fechar={() => setJanela(false)}>{painel}</Janela>
      <Folha pr={pr} escala={escala} semana={semana} />
    </div>
  )
}

function Relogio({ inicio, solucoes }: { inicio: number; solucoes: number }) {
  const [s, setS] = useState(0)
  useEffect(() => { const t = setInterval(() => setS(Math.floor((Date.now() - inicio) / 1000)), 500); return () => clearInterval(t) }, [inicio])
  return <span aria-hidden="true"> {s} de {LIMITE} segundos no máximo, {solucoes} {solucoes === 1 ? 'escala encontrada' : 'escalas encontradas'}.</span>
}

function Indicadores({ av, regras }: { av: Avaliacao; regras: number }) {
  return (
    <dl className="indicadores">
      <div><dt>Lugares por preencher</dt><dd className={av.faltas ? 'escalas-atencao' : ''}>{av.faltas}</dd></div>
      <div><dt>Regras não cumpridas</dt><dd className={regras ? 'escalas-mau' : ''}>{regras}</dd></div>
      <div><dt>Horas suplementares</dt><dd>{numero(av.horasExtra)} h</dd></div>
      <div><dt>Custo da semana</dt><dd>{euros(av.custoBase + av.custoExtra, 0)}</dd></div>
      <div><dt>Pontos de penalização</dt><dd>{numero(av.pontos)}</dd></div>
    </dl>
  )
}

/** Só aparece na impressão: a escala em formato de afixar. */
function Folha({ pr, escala, semana }: { pr: Problema; escala: Escala; semana: string }) {
  return (
    <div className="escalas-folha" aria-hidden="true">
      <h2>Escala da semana de {semana}</h2>
      <table>
        <thead><tr><th>Pessoa</th>{SEMANA.map((d) => <th key={d}>{DIAS_CURTOS[d]} {dataCurta(pr.inicio, d)}</th>)}</tr></thead>
        <tbody>{pr.equipa.map((p) => <tr key={p.id}><th>{p.nome}</th>{escala[p.id]!.map((t, d) => <td key={d}>{t ? horario(t, p.contrato) : p.ausente.includes(d) ? 'Ausente' : 'Folga'}</td>)}</tr>)}</tbody>
      </table>
      <p>Os períodos de 6 e 8 horas incluem uma hora de pausa.</p>
    </div>
  )
}
