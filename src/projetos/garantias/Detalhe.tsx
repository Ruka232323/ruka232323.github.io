import { useMemo, useState } from 'react'
import { data, descarregar, euros, numero, Separadores } from '../../comum/ui'
import { ANALISTA, MARCA, nomeModelo, oficina } from './catalogo'
import type { Dia } from './datas'
import { EtiquetaEstado, EtiquetaPrazo } from './Garantias'
import { enderecoFoto, paraPdf } from './imagens'
import { avaliar, type Avaliacao, type Resultado } from './motor'
import { centimos, estados, mudarEstado, nomePeca, permitidas, prazoDe, type Decisao, type Estado, type Pedido, type Quem } from './pedido'

const nomes: Record<Resultado['estado'], [string, string]> = { cumpre: ['Cumpre', 'bom'], falha: ['Não cumpre', 'mau'], limita: ['Limita', 'atencao'], dispensada: ['Dispensada', ''], dispensa: ['Abrange', 'info'] }
export function ListaRegras({ itens }: { itens: Resultado[] }) {
  return <ul className="gar-regras">{itens.map((r) => <li key={r.regra}><span className={`etiqueta ${nomes[r.estado][1]}`}>{nomes[r.estado][0]}</span><p><strong>{r.titulo}.</strong> {r.texto}</p></li>)}</ul>
}
export const conclusoes: Record<Avaliacao['conclusao'], [string, string]> = { total: ['Cobertura total', 'bom'], parcial: ['Cobertura em parte', 'atencao'], recusa: ['Sem cobertura', 'mau'], informacao: ['Falta informação', 'atencao'] }
const paraNumero = (t: string) => Number(t.replace(/\s/g, '').replace(',', '.'))

export function Detalhe({ p, pedidos, hoje, perfil, mudarPerfil, editar, substituir }: { p: Pedido; pedidos: Pedido[]; hoje: Dia; perfil: Quem; mudarPerfil: (q: Quem) => void; editar: () => void; substituir: (p: Pedido, texto: string) => void }) {
  const a = useMemo(() => avaliar(p, pedidos, hoje), [p, pedidos, hoje])
  const [sep, setSep] = useState<'cobertura' | 'dados' | 'fotos' | 'historico'>('cobertura')
  const [nota, setNota] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(a.linhas.map((l) => [l.linha.id, l.coberto.toFixed(2).replace('.', ',')])))
  const prazo = prazoDe(p, hoje)
  const acoes = permitidas(p.estado, perfil).filter((t) => t.de !== 'recusado' || prazo), doOutro = permitidas(p.estado).filter((t) => t.quem !== perfil)
  const decide = p.estado === 'em_analise' && perfil === 'marca'
  const autor = perfil === 'marca' ? ANALISTA : oficina(p.oficina).responsavel
  const editavel = perfil === 'oficina' && (p.estado === 'rascunho' || p.estado === 'pedido_info')

  const decidido = Object.fromEntries(a.linhas.map((l) => [l.linha.id, paraNumero(valores[l.linha.id]!)]))
  const invalido = a.linhas.some((l) => !(decidido[l.linha.id]! >= 0 && decidido[l.linha.id]! <= l.pedido))
  const total = centimos(Object.values(decidido).reduce((s, v) => s + v, 0))
  const ajustado = a.linhas.some((l) => decidido[l.linha.id] !== l.coberto)

  const executar = (para: Estado, decisao?: Decisao) => {
    try {
      substituir(mudarEstado(p, para, perfil, autor, hoje, nota, decisao), `${p.numero}: ${estados[para].nome.toLowerCase()}.`)
    } catch (e) { setErro((e as Error).message) }
  }
  const decidir = () => {
    if (invalido) return setErro('O valor coberto de cada linha tem de estar entre zero e o valor pedido.')
    if (ajustado && !nota.trim()) return setErro('Alterou a proposta das regras. Escreva a justificação na nota.')
    executar(total === 0 ? 'recusado' : total < a.pedido ? 'aprovado_parcial' : 'aprovado_total', { linhas: decidido, total, nota: nota.trim() })
  }
  const pdf = async () => {
    setOcupado(true); setErro('')
    try {
      const { gerarPdf } = await import('./pdf')
      descarregar(`${p.numero}.pdf`, (await gerarPdf(p, a, await Promise.all(p.fotos.map(paraPdf)), hoje)) as BlobPart, 'application/pdf')
    } catch { setErro('Não foi possível gerar o PDF. Tente de novo; se continuar, retire a última fotografia.') }
    setOcupado(false)
  }
  const simples = acoes.filter((t) => p.estado !== 'em_analise' || t.para === 'pedido_info')
  const pedeNota = simples.some((t) => t.exigeNota) || decide

  return (
    <article className="gar-ficha" aria-label={`Pedido ${p.numero}`}>
      <header>
        <div><h3>{p.numero}</h3><EtiquetaEstado e={p.estado} /><button type="button" className="bt gar-pdf" onClick={pdf} disabled={ocupado}>{ocupado ? 'A gerar' : 'Processo em PDF'}</button></div>
        <p>{MARCA} {nomeModelo(p.modelo)}, {p.matricula || 'sem matrícula'}, {numero(p.km)} km. {p.descricao}</p>
        {prazo && <p className="gar-suave">{prazo.quem === 'oficina' ? 'A oficina' : 'A marca'} {p.estado === 'recusado' ? 'pode' : 'tem de'} {prazo.oQue} até {data(prazo.data)}. <EtiquetaPrazo p={prazo} /></p>}
      </header>
      <Separadores rotulo="Pormenores do pedido" atual={sep} mudar={setSep} itens={[{ id: 'cobertura', nome: 'Cobertura' }, { id: 'dados', nome: 'Dados' }, { id: 'fotos', nome: `Fotografias (${p.fotos.length})` }, { id: 'historico', nome: 'Histórico' }]}>
        <div className="gar-conteudo">
          {sep === 'cobertura' && <>
            {a.emFalta.length > 0 && !p.decisao && <div className="nota atencao">{a.emFalta.map((t) => <p key={t}>{t}</p>)}</div>}
            <div className="gar-total"><span className={`etiqueta ${p.decisao ? estados[p.estado].tom : conclusoes[a.conclusao][1]}`}>{p.decisao ? 'Valor decidido' : conclusoes[a.conclusao][0]}</span><strong>{euros(p.decisao?.total ?? (decide && !invalido ? total : a.coberto))}</strong><span>de {euros(a.pedido)} pedidos</span></div>
            {a.linhas.map((l) => (
              <details key={l.linha.id} className="gar-cobertura" open={l.resultados.some((r) => r.estado === 'falha' || r.estado === 'limita' || r.estado === 'dispensa')}>
                <summary><span>{l.linha.descricao}<small>{l.linha.tipo === 'mao_de_obra' ? `${numero(l.linha.quantidade, 1)} h a ${euros(l.linha.preco)}` : `${numero(l.linha.quantidade)} un. a ${euros(l.linha.preco)}`}</small></span><b>{euros(p.decisao ? p.decisao.linhas[l.linha.id] ?? 0 : l.coberto)}<small>de {euros(l.pedido)}</small></b></summary>
                {decide && <label className="campo gar-ajuste">Valor a cobrir (euros)<input inputMode="decimal" value={valores[l.linha.id]} aria-invalid={!(decidido[l.linha.id]! >= 0 && decidido[l.linha.id]! <= l.pedido)} onChange={(e) => setValores({ ...valores, [l.linha.id]: e.target.value })} /></label>}
                <ListaRegras itens={l.resultados} />
              </details>))}
            <details className="gar-cobertura" open={a.geral.some((r) => r.estado === 'falha')}><summary><span>Regras do pedido<small>Condições {a.versao}, em vigor na entrada na oficina</small></span></summary><ListaRegras itens={a.geral} /></details>
          </>}
          {sep === 'dados' && <dl className="gar-dados">
            <div><dt>Número de quadro</dt><dd className="gar-vin">{p.vin}</dd></div><div><dt>Oficina</dt><dd>{oficina(p.oficina).nome}, {oficina(p.oficina).local}</dd></div>
            <div><dt>Data de venda</dt><dd>{data(p.dataVenda)}</dd></div><div><dt>Entrada na oficina</dt><dd>{data(p.dataAvaria)}</dd></div>
            <div><dt>Quilómetros</dt><dd>{numero(p.km)} km</dd></div><div><dt>Peça causadora</dt><dd>{p.ref} {nomePeca(p.ref)}</dd></div>
            <div><dt>Revisões feitas</dt><dd>{p.revisoes.length ? <ul>{p.revisoes.map((r) => <li key={r.data}>{data(r.data)}, {numero(r.km)} km</li>)}</ul> : 'Nenhuma registada'}</dd></div>
            <div><dt>Relatório técnico</dt><dd>{p.relatorio || 'Não anexado'}</dd></div>
          </dl>}
          {sep === 'fotos' && (p.fotos.length ? <ul className="gar-fotos">{p.fotos.map((f) => <li key={f.id}><img src={enderecoFoto(f)} alt={f.legenda} /><span>{f.legenda}{'desenho' in f ? ' (ilustração)' : ''}</span></li>)}</ul> : <p className="vazio">Sem fotografias.</p>)}
          {sep === 'historico' && <ol className="gar-historico">{p.historico.toReversed().map((h, i) => <li key={i}><time dateTime={h.data}>{data(h.data)}</time><div><strong>{estados[h.para].nome}</strong><span>{h.autor}, {h.quem}</span>{h.nota && <p>{h.nota}</p>}</div></li>)}</ol>}
        </div>
      </Separadores>
      <footer>
        {erro && <p className="nota mau" role="alert">{erro}</p>}
        {acoes.length > 0 && pedeNota && <label className="campo">{decide ? 'Nota ou justificação' : p.estado === 'recusado' ? 'Motivo da contestação' : 'Resposta'}<textarea rows={2} maxLength={600} value={nota} onChange={(e) => setNota(e.target.value)} /></label>}
        <div className="gar-acoes">
          {decide && <button type="button" className="bt principal" onClick={decidir}>{invalido ? 'Registar decisão' : total === 0 ? 'Recusar' : total < a.pedido ? `Aprovar ${euros(total)}` : 'Aprovar tudo'}</button>}
          {simples.map((t) => <button key={t.para} type="button" className={`bt ${!decide && t === simples.find((x) => x.para !== 'rascunho') ? 'principal' : ''}`} onClick={() => executar(t.para)}>{t.acao}</button>)}
          {editavel && <button type="button" className="bt" onClick={editar}>Editar dados</button>}
          {prazo && prazo.quem !== perfil && doOutro.length > 0
            ? <><p>O próximo passo é da {doOutro[0]!.quem}.</p><button type="button" className="bt" onClick={() => mudarPerfil(perfil === 'marca' ? 'oficina' : 'marca')}>Ver como {doOutro[0]!.quem}</button></>
            : !acoes.length && <p>{p.estado === 'pago' ? 'Processo concluído.' : 'O prazo para contestar terminou.'}</p>}
        </div>
      </footer>
    </article>
  )
}
