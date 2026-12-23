import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './rotas.css'
import { Janela, Separadores, descarregar, euros, numero } from '../../comum/ui'
import { LIMITES, entregasCsv, lerEntregas, planoCsv } from './csv'
import { inicial, rotasIniciais } from './dados'
import { Mapa } from './Mapa'
import { Comparar, Entregas, Folhas, Frota, LinhaDoTempo, Lista, Mover, type Versao } from './Paineis'
import { maisProxima, matriz, ordemOriginal, plano, type Plano } from './simulacao'
import { duracao, type Problema, type Rotas as ListaRotas } from './tipos'
import type { Pedido, Resposta } from './trabalhador'

type Aba = 'rotas' | 'entregas' | 'comparar' | 'frota'
type Aviso = { tom: '' | 'bom' | 'atencao' | 'mau'; texto: string }
interface Calculo { feito: number; custo: number; segundos: number }
const OPCOES = { semente: 2, iteracoes: 60_000 }
const DIA = 'Terça-feira, 12 de janeiro de 2027'

export function Rotas() {
  const [pr, setPr] = useState<Problema>(inicial)
  const [rotas, setRotas] = useState<ListaRotas>(rotasIniciais)
  const [historico, setHistorico] = useState<{ rotas: ListaRotas; fixas: Problema['fixas'] }[]>([])
  const [aba, setAba] = useState<Aba>('rotas')
  const [destaque, setDestaque] = useState<number | null>(null)
  const [mover, setMover] = useState<number | null>(null)
  const [aviso, setAviso] = useState<Aviso>({ tom: '', texto: '' })
  const [calculo, setCalculo] = useState<Calculo | null>(null)
  const [pendente, setPendente] = useState(false)
  const [importado, setImportado] = useState<(ReturnType<typeof lerEntregas> & { nome: string }) | null>(null)
  const operario = useRef<Worker | null>(null)
  const ficheiro = useRef<HTMLInputElement>(null)

  const m = useMemo(() => matriz(pr), [pr])
  const pl = useMemo(() => plano(pr, m, rotas), [pr, m, rotas])
  const versoes = useMemo((): Versao[] => [
    { nome: 'Ordem original', explicacao: 'As entregas pela ordem em que entraram, repartidas pelas carrinhas. É o que acontece quando ninguém planeia; uma pessoa experiente faria melhor.', rotas: ordemOriginal(pr) },
    { nome: 'Sempre a mais próxima', explicacao: 'Cada carrinha segue para a entrega mais perto que ainda cabe. Poupa quilómetros, mas não olha para os horários.', rotas: maisProxima(pr, m) },
  ], [pr, m])
  const original = useMemo(() => plano(pr, m, versoes[0]!.rotas), [pr, m, versoes])

  const largar = useCallback(() => { operario.current?.terminate(); operario.current = null }, [])
  useEffect(() => largar, [largar])

  const guardar = () => setHistorico((h) => [...h.slice(-30), { rotas, fixas: pr.fixas }])

  const otimizar = (problema: Problema, partida: ListaRotas) => {
    largar()
    guardar()
    setPendente(false)
    setCalculo({ feito: 0, custo: 0, segundos: 0 })
    setAviso({ tom: '', texto: 'A procurar rotas melhores.' })
    const w = (operario.current = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' }))
    w.onmessage = ({ data: { passo, fim, segundos } }: MessageEvent<Resposta>) => {
      setRotas(passo.rotas)
      setCalculo(fim ? null : { feito: passo.iteracao / OPCOES.iteracoes, custo: passo.custo, segundos })
      if (!fim) return
      largar()
      const p = plano(problema, matriz(problema), passo.rotas)
      const parado = passo.iteracao < OPCOES.iteracoes ? 'Cálculo parado; ficou o melhor plano até agora.' : `Cálculo concluído em ${numero(segundos, 1)} segundos.`
      setAviso(p.porColocar.length ? { tom: 'atencao', texto: `${p.porColocar.length === 1 ? 'Fica 1 entrega' : `Ficam ${p.porColocar.length} entregas`} por colocar com estas carrinhas. Veja os motivos na lista. ${parado}` } : { tom: 'bom', texto: `Todas as entregas dentro do horário e da capacidade. ${parado}` })
    }
    w.onerror = () => { largar(); setCalculo(null); setRotas(partida); setAviso({ tom: 'mau', texto: 'Não foi possível fazer o cálculo neste navegador. O plano anterior foi mantido.' }) }
    w.postMessage({ tipo: 'comecar', problema, opcoes: { ...OPCOES, partida } } satisfies Pedido)
  }

  const mudarProblema = (f: (p: Problema) => Problema) => {
    const novo = f(pr)
    setPr(novo)
    setRotas(novo.carrinhas.map((_, v) => rotas[v] ?? []))
    if (destaque !== null && destaque >= novo.carrinhas.length) setDestaque(null)
    setHistorico([])
    setPendente(true)
    setAviso({ tom: 'atencao', texto: 'Mudou os dados. Os valores no ecrã já contam com a mudança, mas as rotas ainda são as anteriores; otimize para as refazer.' })
  }
  const aplicar = (novas: ListaRotas, texto: string) => {
    guardar()
    setRotas(novas)
    const p = plano(pr, m, novas)
    setAviso(p.problemas > pl.problemas ? { tom: 'mau', texto: `${texto} Atenção: ${p.percursos.flatMap((x) => x.problemas).filter((t) => !pl.percursos.some((x) => x.problemas.includes(t)))[0] ?? 'há mais problemas do que antes'}.` } : { tom: 'bom', texto })
  }
  const anular = () => {
    const h = historico.at(-1)
    if (!h) return
    setRotas(h.rotas); setPr({ ...pr, fixas: h.fixas }); setHistorico(historico.slice(0, -1))
    setAviso({ tom: '', texto: 'Última alteração anulada.' })
  }
  const ler = async (f: File | undefined) => {
    if (!f) return
    if (f.size > LIMITES.bytes) return setImportado({ nome: f.name, entregas: [], erros: [`O ficheiro tem mais de ${LIMITES.bytes / 1000} KB.`] })
    setImportado({ nome: f.name, ...lerEntregas(await f.text()) })
  }
  const usarImportadas = () => {
    const novo = { ...pr, entregas: importado!.entregas, fixas: {} }
    setImportado(null); setMover(null); setDestaque(null); setPr(novo); setAba('rotas')
    const partida = ordemOriginal(novo)
    setRotas(partida)
    otimizar(novo, partida)
    setHistorico([])
  }

  const ocupado = !!calculo
  return (
    <div className="app rotas">
      <div className="app-barra">
        <h2>{DIA}</h2>
        <div className="rotas-acoes fim">
          <button type="button" className="bt" disabled={!historico.length || ocupado} onClick={anular}>Anular</button>
          <button type="button" className="bt" disabled={ocupado} onClick={() => ficheiro.current?.click()}>Importar CSV</button>
          <input ref={ficheiro} type="file" accept=".csv,text/csv" hidden aria-label="Ficheiro de entregas" onChange={(e) => { void ler(e.target.files?.[0]); e.target.value = '' }} />
          <button type="button" className="bt" disabled={ocupado} onClick={() => descarregar('plano-de-rotas.csv', planoCsv(pr, pl), 'text/csv;charset=utf-8')}>Exportar plano</button>
          <button type="button" className="bt" disabled={ocupado || !pl.colocadas} onClick={() => print()}>{destaque === null ? 'Imprimir folhas' : `Imprimir ${pr.carrinhas[destaque]!.nome.toLowerCase()}`}</button>
          {ocupado ? <button type="button" className="bt perigo" onClick={() => operario.current?.postMessage({ tipo: 'parar' } satisfies Pedido)}>Parar</button> : <button type="button" className="bt principal" onClick={() => otimizar(pr, rotas)}>Otimizar</button>}
        </div>
      </div>
      <div className="app-corpo rotas-corpo">
        <Indicadores pl={pl} original={original} total={pr.entregas.length} />
        <div className={aviso.texto ? `nota ${aviso.tom}` : 'so-leitor'}>
          <p role="status">{aviso.texto}</p>
          {calculo && <><p aria-hidden="true">{numero(calculo.feito * 100)}% ao fim de {numero(calculo.segundos, 1)} segundos</p><div className="progresso" role="progressbar" aria-label="Progresso do cálculo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(calculo.feito * 100)}><i style={{ width: `${calculo.feito * 100}%` }} /></div></>}
        </div>
        <Separadores<Aba> rotulo="Vistas do plano" atual={aba} mudar={setAba} itens={[{ id: 'rotas', nome: 'Rotas' }, { id: 'entregas', nome: `Entregas (${pr.entregas.length})` }, { id: 'comparar', nome: 'Comparar' }, { id: 'frota', nome: 'Carrinhas e custos' }]}>
          <div className="rotas-vista">
            {aba === 'rotas' && (
              <>
                <div className="rotas-principal">
                  <Mapa pr={pr} plano={pl} destaque={destaque} escolher={setMover} />
                  <Lista pr={pr} pl={pl} rotas={rotas} m={m} destaque={destaque} destacar={setDestaque} mover={setMover} />
                </div>
                <p className="rotas-aviso">As linhas unem as paragens em linha reta e não mostram o caminho por estrada. Distâncias estimadas: linha reta mais {numero((pr.parametros.fatorEstrada - 1) * 100)}%. O mapa de fundo é pedido ao OpenFreeMap; as entregas não são enviadas.</p>
                <LinhaDoTempo pr={pr} pl={pl} destaque={destaque} />
              </>
            )}
            {aba === 'entregas' && (
              <>
                <Entregas pr={pr} rotas={rotas} bloqueado={ocupado} mudar={(i, x) => mudarProblema((p) => ({ ...p, entregas: p.entregas.map((e, k) => (k === i ? { ...e, ...x } : e)) }))} />
                <div className="rotas-acoes"><button type="button" className="bt" onClick={() => descarregar('entregas.csv', entregasCsv(pr.entregas), 'text/csv;charset=utf-8')}>Descarregar entregas em CSV</button><small>É também o modelo para importar as suas.</small></div>
              </>
            )}
            {aba === 'comparar' && <Comparar pr={pr} m={m} versoes={versoes} atual={rotas} bloqueado={ocupado} abrir={(v) => { guardar(); setRotas(v.rotas); setAba('rotas'); setAviso({ tom: 'atencao', texto: `Está a ver: ${v.nome.toLowerCase()}. Pode anular para voltar ao plano anterior, ou otimizar.` }) }} />}
            {aba === 'frota' && <Frota pr={pr} mudar={mudarProblema} bloqueado={ocupado} />}
          </div>
        </Separadores>
        {pendente && !ocupado && aba !== 'rotas' && <div className="rotas-acoes direita"><button type="button" className="bt principal" onClick={() => { setAba('rotas'); otimizar(pr, rotas) }}>Otimizar com estes dados</button></div>}
      </div>
      <Janela titulo={mover === null ? 'Entrega' : `Entrega em ${pr.entregas[mover]?.localidade}`} aberta={mover !== null} fechar={() => setMover(null)}>
        {mover !== null && <Mover pr={pr} pl={pl} rotas={rotas} m={m} i={mover} bloqueado={ocupado} aplicar={(r, t) => { aplicar(r, t); setMover(null) }} prender={(sim) => { const id = pr.entregas[mover]!.id, { [id]: _, ...resto } = pr.fixas; setPr({ ...pr, fixas: sim ? { ...resto, [id]: rotas.findIndex((r) => r.includes(mover)) } : resto }) }} />}
      </Janela>
      <Janela titulo="Importar entregas" aberta={!!importado} fechar={() => setImportado(null)}>
        {importado && (
          <div className="rotas-mover">
            <p>{importado.nome}: {importado.entregas.length === 1 ? '1 entrega lida' : `${importado.entregas.length} entregas lidas`}. O ficheiro é lido no seu navegador e não é enviado.</p>
            {importado.erros.length > 0 && <div className="nota atencao"><p>Estas linhas ficam de fora:</p><ul>{importado.erros.slice(0, 8).map((e) => <li key={e}>{e}</li>)}{importado.erros.length > 8 && <li>E mais {importado.erros.length - 8}.</li>}</ul></div>}
            <div className="rotas-acoes"><button type="button" className="bt principal" disabled={!importado.entregas.length} onClick={usarImportadas}>Usar estas entregas</button><button type="button" className="bt" onClick={() => descarregar('entregas-exemplo.csv', entregasCsv(inicial().entregas), 'text/csv;charset=utf-8')}>Descarregar ficheiro de exemplo</button></div>
          </div>
        )}
      </Janela>
      <Folhas pr={pr} pl={pl} dia={DIA} so={destaque} />
    </div>
  )
}

function Indicadores({ pl, original, total }: { pl: Plano; original: Plano; total: number }) {
  return (
    <dl className="indicadores">
      <div><dt>Entregas colocadas</dt><dd className={pl.porColocar.length ? 'rotas-atencao' : ''}>{pl.colocadas} de {total}</dd></div>
      <div><dt>Fora de horário</dt><dd className={pl.foraDeHorario ? 'rotas-mau' : ''}>{pl.foraDeHorario} <small>ordem original: {original.foraDeHorario}</small></dd></div>
      <div><dt>Distância estimada</dt><dd>{numero(pl.km)} km <small>ordem original: {numero(original.km)} km</small></dd></div>
      <div><dt>Horas de motorista</dt><dd>{duracao(pl.minutos)} <small>ordem original: {duracao(original.minutos)}</small></dd></div>
      <div><dt>Custo estimado</dt><dd>{euros(pl.custo, 0)} <small>ordem original: {euros(original.custo, 0)}</small></dd></div>
    </dl>
  )
}
