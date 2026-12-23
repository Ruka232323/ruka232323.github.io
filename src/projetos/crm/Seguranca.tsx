import { useCallback, useEffect, useState } from 'react'
import { numero } from '../../comum/ui'
import { frase } from './consultas'
import { useCrm } from './contexto'
import { auditarIsolamento, linhasVisiveis, provar, provas, type CoberturaTabela, type Prova, type Resposta } from './isolamento'

type Corrida = { prova: Prova; r: Resposta; ms: number }

export function Seguranca() {
  const { db, sessao, eu, revisao } = useCrm()
  const [corridas, setCorridas] = useState<Corrida[]>([])
  const [cobertura, setCobertura] = useState<(CoberturaTabela & { visiveis: number })[]>([])
  const [estado, setEstado] = useState<'corre' | 'feito'>('corre')
  const [erro, setErro] = useState('')
  const correr = useCallback(async (vivo: () => boolean) => {
    setEstado('corre'); setErro('')
    try {
      const tabelas = await auditarIsolamento(db)
      const visiveis = await linhasVisiveis(db, sessao, tabelas.map((t) => t.tabela))
      if (vivo()) setCobertura(tabelas.map((t) => ({ ...t, visiveis: visiveis[t.tabela]! })))
      const feitas: Corrida[] = []
      for (const prova of await provas(db, sessao, eu.perfil)) {
        const t = performance.now()
        const r = await provar(db, sessao, prova)
        if (!vivo()) return
        feitas.push({ prova, r, ms: performance.now() - t })
        setCorridas([...feitas])
      }
    } catch (e) { if (vivo()) setErro(frase(e)) }
    if (vivo()) setEstado('feito')
  }, [db, sessao, eu.perfil])
  useEffect(() => { let v = true; void correr(() => v); return () => { v = false } }, [correr, revisao])

  const certas = corridas.filter((x) => x.prova.avaliar(x.r).ok).length
  return (
    <div className="crm-seguranca">
      <section>
        <div className="crm-cab"><div><h2>Tentativas de contornar o isolamento</h2><p className="crm-meta" role="status">{estado === 'corre' ? 'A correr as tentativas' : `${certas} de ${corridas.length} com o resultado previsto para ${eu.nome}`}</p></div><button type="button" className="bt" disabled={estado === 'corre'} onClick={() => void correr(() => true)}>Correr de novo</button></div>
        <p>Cada tentativa corre agora mesmo no PostgreSQL deste navegador, com as permissões de {eu.nome}, e é desfeita no fim.</p>
        {erro && <p className="nota mau" role="alert">{erro}</p>}
        <div className="crm-provas">
          {!corridas.length && <p className="vazio">A preparar a primeira tentativa</p>}
          {corridas.map(({ prova, r, ms }, i) => {
            const v = prova.avaliar(r)
            return (
              <details key={prova.id} open={i === 0}>
                <summary><span>{prova.titulo}</span><span className={`etiqueta ${v.ok ? 'bom' : 'mau'}`}>{v.ok ? v.frase : `Falhou: ${v.frase}`}</span></summary>
                <div>
                  <p>{prova.explicacao}</p>
                  <pre tabIndex={0} aria-label="Consulta SQL"><code>{r.sql}</code></pre>
                  <p className="crm-meta">Resposta do PostgreSQL em {numero(ms, 1)} ms</p>
                  <pre className="crm-resposta" tabIndex={0} aria-label="Resposta do PostgreSQL"><code>{responder(r)}</code></pre>
                </div>
              </details>
            )
          })}
        </div>
      </section>
      <section>
        <h2>O que {eu.nome} consegue ver</h2>
        <p className="crm-meta">Lido do catálogo da base de dados. O total soma as três empresas.</p>
        <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Segurança por tabela">
          <table className="tabela">
            <thead><tr><th>Tabela</th><th>Proteção</th><th className="num">Vê</th><th className="num">Total</th></tr></thead>
            <tbody>{cobertura.map((t) => <tr key={t.tabela}><th scope="row"><code>{t.tabela}</code></th><td><span className={`etiqueta ${t.problemas.length ? 'mau' : 'bom'}`}>{t.problemas.length ? t.problemas.join(', ') : `Ativa, ${t.politicas} ${t.politicas === 1 ? 'política' : 'políticas'}`}</span></td><td className="num">{numero(t.visiveis)}</td><td className="num">{numero(t.total)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function responder(r: Resposta) {
  if (r.erro) return `ERRO ${r.erro.codigo}: ${r.erro.mensagem}`
  if (!r.colunas.length) return `${r.alteradas} ${r.alteradas === 1 ? 'linha alterada' : 'linhas alteradas'}`
  const linhas = r.linhas.slice(0, 8).map((l) => r.colunas.map((c) => String(l[c] ?? '')).join(' | '))
  return [r.colunas.join(' | '), ...linhas, `(${r.linhas.length} ${r.linhas.length === 1 ? 'linha' : 'linhas'})`].join('\n')
}
