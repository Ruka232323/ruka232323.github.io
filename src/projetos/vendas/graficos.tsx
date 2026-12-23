import { useEffect, useRef, useState, type ReactNode } from 'react'
import { numero } from '../../comum/ui'
import { useVendas, type Resultado } from './contexto'
import { comSinal, curto, escalaLinha, eur0, marcas, tom, variacaoTexto } from './formato'
import { mesCurto, mesesEntre, mesLongo, somarMeses, type Dimensao, type Estado } from './nucleo/estado'
import type { Efeitos } from './nucleo/decomposicao'
import { variacao, type PorNome } from './nucleo/sinais'

export function Quadro({ titulo, sub, sql, r, extra, children }: { titulo: string; sub?: string; sql?: string; r?: Pick<Resultado<unknown>, 'aCarregar' | 'erro'>; extra?: ReactNode; children: ReactNode }) {
  const { verSql } = useVendas()
  return (
    <section className="vendas-quadro" aria-label={titulo} aria-busy={r?.aCarregar}>
      <header>
        <div><h2>{titulo}</h2>{sub && <p>{sub}</p>}</div>
        <div className="vendas-quadro-acoes">{extra}{sql && <button type="button" className="bt simples" onClick={() => verSql(sql)} aria-label={`Ver a consulta SQL de ${titulo}`}>SQL</button>}</div>
      </header>
      {r?.erro ? <p className="nota mau" role="alert">Não foi possível calcular. {r.erro}</p> : <div className={r?.aCarregar ? 'vendas-espera' : undefined}>{children}</div>}
    </section>
  )
}

export function Barras({ dimensao, linhas, homologo, maximo = 8 }: { dimensao: Dimensao; linhas: PorNome[]; homologo: boolean; maximo?: number }) {
  const { estado, alternar } = useVendas()
  const [todas, setTodas] = useState(false)
  const escolhidos = estado.filtros[dimensao]
  const vistas = todas ? linhas : linhas.filter((l, i) => i < maximo || escolhidos.includes(l.id))
  const max = Math.max(1, ...linhas.flatMap((l) => [l.valor ?? 0, homologo ? (l.valor_homologo ?? 0) : 0]))
  if (!linhas.length) return <p className="vazio">Sem vendas com estes filtros.</p>
  return (
    <>
      <ul className="vendas-barras">
        {vistas.map((l) => {
          const v = variacao(l.valor, l.valor_homologo)
          const ativo = escolhidos.includes(l.id)
          return (
            <li key={l.id}>
              <button type="button" aria-pressed={ativo} className={escolhidos.length && !ativo ? 'apagada' : undefined} onClick={() => alternar(dimensao, l.id)}
                title={homologo ? `Homólogo: ${eur0(l.valor_homologo ?? 0)}` : undefined}>
                <span className="nome">{l.nome}</span>
                <span className="valor">{eur0(l.valor ?? 0)}</span>
                {homologo && <span className={`var ${tom(v)}`}>{v === null ? 'novo' : variacaoTexto(v)}</span>}
                <span className="barra" aria-hidden="true">
                  <i style={{ width: `${(100 * Math.max(0, l.valor ?? 0)) / max}%` }} />
                  {homologo && <b style={{ left: `${(100 * Math.max(0, l.valor_homologo ?? 0)) / max}%` }} />}
                </span>
                {homologo && <span className="so-leitor">, homólogo {eur0(l.valor_homologo ?? 0)}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {linhas.length > maximo && <button type="button" className="bt simples" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Mostrar todos (${linhas.length})`}</button>}
    </>
  )
}

function useLargura(inicial: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(inicial)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e!.contentRect.width))))
    o.observe(ref.current!)
    return () => o.disconnect()
  }, [])
  return [ref, w] as const
}

export interface PontoMes { mes: number; valor: number | null; valor_homologo: number | null }
export function Evolucao({ estado, linhas, homologo, tabela }: { estado: Estado; linhas: PontoMes[]; homologo: boolean; tabela: boolean }) {
  const { alternar } = useVendas()
  const [ref, w] = useLargura(480)
  const [ativo, setAtivo] = useState<number | null>(null)
  const pontos = mesesEntre(estado.de, estado.ate).map((m) => {
    const mes = Number(m.slice(5)), l = linhas.find((x) => x.mes === mes)
    return { m, mes, agora: l?.valor ?? 0, antes: l?.valor_homologo ?? 0 }
  })
  const h = 292, esq = 58, dir = 12, topo = 12, fundo = 28
  const { eixo, chao, teto } = escalaLinha(pontos.flatMap((p) => (homologo ? [p.agora, p.antes] : [p.agora])))
  const passo = (w - esq - dir) / pontos.length
  const x = (i: number) => esq + passo * (i + 0.5)
  const y = (v: number) => topo + (h - topo - fundo) * (1 - (v - chao) / (teto - chao))
  const linha = (c: 'agora' | 'antes') => pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[c]).toFixed(1)}`).join('')
  const filtrados = estado.filtros.mes
  const p = ativo === null ? null : pontos[ativo]
  const salto = passo < 32 ? 2 : 1

  if (tabela) return (
    <div className="tabela-caixa vendas-tabela-grafico" tabIndex={0} role="region" aria-label="Evolução mensal em tabela">
      <table className="tabela"><thead><tr><th scope="col">Mês</th><th scope="col" className="num">Período</th>{homologo && <><th scope="col" className="num">Homólogo</th><th scope="col" className="num">Variação</th></>}</tr></thead>
        <tbody>{pontos.map((q) => <tr key={q.m}><th scope="row">{mesLongo(q.m)}</th><td className="num">{eur0(q.agora)}</td>{homologo && <><td className="num">{eur0(q.antes)}</td><td className="num">{variacaoTexto(variacao(q.agora, q.antes))}</td></>}</tr>)}</tbody></table>
    </div>
  )
  return (
    <div className="vendas-evolucao">
      <ul className="vendas-legenda" aria-hidden="true"><li><i className="agora" />Período escolhido</li>{homologo && <li><i className="antes" />Homólogo</li>}</ul>
      <div ref={ref} className="vendas-tela" onPointerLeave={() => setAtivo(null)}>
        <svg width={w} height={h} role="group" aria-label="Evolução mensal. Cada mês é um botão que filtra o painel.">
          {eixo.map((v, i) => <g key={v}><line x1={esq} x2={w - dir} y1={y(v)} y2={y(v)} className={i ? 'grelha' : 'base'} /><text x={esq - 8} y={y(v)} dy=".32em" textAnchor="end">{v ? curto(v) : '0'}</text></g>)}
          {pontos.map((q, i) => filtrados.includes(q.mes) && <rect key={q.m} x={x(i) - passo / 2} y={topo} width={passo} height={h - topo - fundo} className="mes-ativo" />)}
          {p && <line x1={x(ativo!)} x2={x(ativo!)} y1={topo} y2={h - fundo} className="mira" />}
          {homologo && <path d={linha('antes')} className="antes" />}
          <path d={linha('agora')} className="agora" />
          {pontos.map((q, i) => (i === ativo || pontos.length < 4 || filtrados.includes(q.mes)) && <g key={q.m}>{homologo && <circle cx={x(i)} cy={y(q.antes)} r={4} className="antes" />}<circle cx={x(i)} cy={y(q.agora)} r={4.5} className="agora" /></g>)}
          {pontos.map((q, i) => i % salto === 0 && <text key={q.m} x={x(i)} y={h - 8} textAnchor="middle" className={filtrados.includes(q.mes) ? 'forte' : undefined}>{mesCurto(q.m)}</text>)}
          {pontos.map((q, i) => (
            <rect key={q.m} className="alvo" x={x(i) - passo / 2} y={0} width={passo} height={h} role="button" tabIndex={0} aria-pressed={filtrados.includes(q.mes)}
              aria-label={`${mesLongo(q.m)}: ${eur0(q.agora)}${homologo ? `, homólogo ${eur0(q.antes)}, ${variacaoTexto(variacao(q.agora, q.antes))}` : ''}`}
              onPointerEnter={() => setAtivo(i)} onFocus={() => setAtivo(i)} onBlur={() => setAtivo(null)} onClick={() => alternar('mes', q.mes)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar('mes', q.mes) } }} />
          ))}
        </svg>
        {p && (
          <div className="vendas-dica" aria-hidden="true" style={x(ativo!) > w / 2 ? { right: w - x(ativo!) + 12 } : { left: x(ativo!) + 12 }}>
            <strong>{mesLongo(p.m)}</strong>
            <span><i className="agora" /><b>{eur0(p.agora)}</b> período</span>
            {homologo && <span><i className="antes" /><b>{eur0(p.antes)}</b> {mesLongo(somarMeses(p.m, -12))}</span>}
            {homologo && <span>{variacaoTexto(variacao(p.agora, p.antes))}</span>}
          </div>
        )}
      </div>
    </div>
  )
}

export const NOMES_EFEITO: Record<keyof Efeitos, { nome: string; texto: string }> = {
  volume: { nome: 'Volume', texto: 'Venderam-se mais ou menos unidades no total.' },
  mix: { nome: 'Mix', texto: 'As vendas passaram para artigos mais caros ou mais baratos.' },
  preco: { nome: 'Preço', texto: 'O preço de tabela mudou.' },
  desconto: { nome: 'Desconto', texto: 'O desconto médio dado ao cliente mudou.' },
  custo: { nome: 'Custo', texto: 'O custo de compra dos artigos mudou.' },
}
/** Cascata das diferenças: parte de zero, cada efeito começa onde o anterior acabou. Valores em cêntimos. */
export function Cascata({ efeitos, total, chaves }: { efeitos: Efeitos; total: number; chaves: (keyof Efeitos)[] }) {
  const [ref, w] = useLargura(620)
  const h = 292, topo = 26, fundo = 50, esq = w < 480 ? 8 : 70, dir = 8
  const estreito = w < 480
  const rotulo: Partial<Record<string, string>> = estreito ? { Desconto: 'Desc.', Diferença: 'Dif.' } : {}
  let corrente = 0
  const barras = [...chaves.map((k) => { const de = corrente; corrente += efeitos[k]; return { nome: NOMES_EFEITO[k].nome, de, ate: corrente, v: efeitos[k], fim: false } }), { nome: 'Diferença', de: 0, ate: total, v: total, fim: true }]
  const max = Math.max(1, ...barras.flatMap((b) => [b.de, b.ate])), min = Math.min(0, ...barras.flatMap((b) => [b.de, b.ate]))
  const y = (v: number) => topo + ((h - topo - fundo) * (max - v)) / (max - min || 1)
  const passo = (w - esq - dir) / barras.length, larg = Math.min(56, passo * 0.62)
  const passoEixo = marcas(Math.max(max, -min) / 100, 3)[1] ?? 0
  const eixo = passoEixo ? Array.from({ length: 21 }, (_, i) => (i - 10) * passoEixo * 100).filter((v) => v <= max && v >= min) : [0]
  return (
    <div ref={ref} className="vendas-tela">
      <svg width={w} height={h} role="img" aria-label={`Cascata da diferença: ${barras.map((b) => `${b.nome} ${comSinal(b.v / 100)}`).join(', ')}`}>
        {eixo.map((v) => <g key={v}><line x1={esq} x2={w - dir} y1={y(v)} y2={y(v)} className={v ? 'grelha' : 'base'} />{esq > 20 && <text x={esq - 8} y={y(v)} dy=".32em" textAnchor="end">{v ? curto(v / 100) : '0'}</text>}</g>)}
        {barras.map((b, i) => {
          const cx = esq + passo * (i + 0.5), a = Math.min(y(b.de), y(b.ate)), alt = Math.max(2, Math.abs(y(b.de) - y(b.ate)))
          const cima = b.v >= 0
          return (
            <g key={b.nome}>
              {i < barras.length - 1 && <line x1={cx + larg / 2} x2={cx + passo - larg / 2} y1={y(b.ate)} y2={y(b.ate)} className="ligacao" />}
              <rect x={cx - larg / 2} y={a} width={larg} height={alt} rx={2} className={b.fim ? 'total' : cima ? 'sobe' : 'desce'} />
              <text x={cx} y={cima ? a - 8 : a + alt + 15} textAnchor="middle" className="forte">{estreito ? comSinal(b.v / 100, (n) => numero(n / 1000, n < 10_000 ? 1 : 0)) : comSinal(b.v / 100)}</text>
              <text x={cx} y={h - 8} textAnchor="middle" className={b.fim ? 'forte' : undefined}>{rotulo[b.nome] ?? b.nome}</text>
            </g>
          )
        })}
      </svg>
      {estreito && <p className="vendas-unidade">Valores em milhares de euros.</p>}
    </div>
  )
}
