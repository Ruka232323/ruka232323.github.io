import { useState } from 'react'
import { descarregar } from '../../comum/ui'
import { pedir } from './cliente'
import { LIMITE_LINHAS, LIMITE_MB, SEPARADORES, type OpcoesLeitura } from './nucleo/ficheiro'
import { mostrar } from './nucleo/tipos'
import type { Aberto } from './protocolo'

export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const CODIFICACOES: Record<string, string> = { 'utf-8': 'UTF-8', 'windows-1252': 'Windows (europeu ocidental)', 'utf-16le': 'UTF-16', 'utf-16be': 'UTF-16 (big endian)' }

export function Ficheiro({ aberto, abrir, reler, exemplo, seguinte }: { aberto: Aberto; abrir: (f: File) => void; reler: (o: OpcoesLeitura) => void; exemplo: () => void; seguinte: () => void }) {
  const [sobre, setSobre] = useState(false)
  const atuais: OpcoesLeitura = { folha: aberto.folha || undefined, separador: aberto.separador, codificacao: aberto.codificacao, cabecalho: aberto.cabecalho }
  const mudar = (o: OpcoesLeitura) => reler({ ...atuais, ...o })
  return (
    <div className="excel-pilha">
      <div className={`excel-largar ${sobre ? 'sobre' : ''}`} onDragOver={(e) => { e.preventDefault(); setSobre(true) }} onDragLeave={() => setSobre(false)} onDrop={(e) => { e.preventDefault(); setSobre(false); const f = e.dataTransfer.files[0]; if (f) abrir(f) }}>
        <p><strong>Largue aqui um ficheiro .xlsx ou .csv</strong>, ou use o botão Abrir ficheiro.</p>
        <p>O ficheiro é lido no seu computador e não é enviado para lado nenhum. Até {LIMITE_MB} MB e {LIMITE_LINHAS.toLocaleString('pt-PT')} linhas.</p>
        <div>
          <button type="button" className="bt" onClick={exemplo}>Usar o exemplo</button>
          <button type="button" className="bt simples" onClick={async () => descarregar('clientes-exemplo.xlsx', (await pedir({ tipo: 'ficheiroExemplo' })) as BlobPart, XLSX)}>Descarregar o ficheiro de exemplo</button>
        </div>
      </div>
      <section>
        <h2>Como o ficheiro foi lido</h2>
        <div className="excel-leitura">
          {aberto.folhas.length > 0 && <label className="campo">Folha<select value={aberto.folha} onChange={(e) => reler({ folha: e.target.value })}>{aberto.folhas.map((f) => <option key={f}>{f}</option>)}</select></label>}
          {aberto.separador && <label className="campo">Separador<select value={aberto.separador} onChange={(e) => mudar({ separador: e.target.value, cabecalho: undefined })}>{Object.entries(SEPARADORES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}
          {aberto.codificacao && <label className="campo">Codificação<select value={aberto.codificacao} onChange={(e) => mudar({ codificacao: e.target.value })}>{Object.entries(CODIFICACOES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}
          <label className="campo">Linha do cabeçalho<select value={aberto.cabecalho} onChange={(e) => mudar({ cabecalho: Number(e.target.value) })}>{[...new Set([...aberto.inicio.keys()].map((i) => i + 1).concat(aberto.cabecalho))].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        </div>
        {aberto.avisos.map((a) => <p key={a} className="nota">{a}</p>)}
      </section>
      <div className="tabela-caixa" tabIndex={0} role="region" aria-label="Primeiras linhas do ficheiro">
        <table className="tabela excel-previa"><caption className="so-leitor">Primeiras linhas, tal como estão no ficheiro</caption>
          <tbody>{aberto.inicio.map((l, i) => <tr key={i} aria-selected={i + 1 === aberto.cabecalho}><th scope="row" className="num">{i + 1}</th>{aberto.cabecalhos.map((_, c) => <td key={c}>{mostrar(l[c] ?? null)}</td>)}</tr>)}</tbody></table>
      </div>
      <div className="excel-fim"><button type="button" className="bt principal" onClick={seguinte}>Seguinte: colunas</button></div>
    </div>
  )
}
