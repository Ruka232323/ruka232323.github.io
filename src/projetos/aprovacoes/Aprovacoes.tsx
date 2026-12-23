import { useEffect, useMemo, useState } from 'react'
import { Janela, Separadores } from '../../comum/ui'
import * as arq from './arquivo'
import { Editor } from './Editor'
import { criarExemplo } from './exemplo'
import { abrir, guardar } from './guardar'
import { Recusa } from './motor'
import { Pedidos } from './Pedidos'
import { Pessoas } from './Pessoas'
import { quando } from './texto'
import './aprovacoes.css'

type Aba = 'pedidos' | 'desenho' | 'pessoas'
const ABAS: { id: Aba; nome: string }[] = [{ id: 'pedidos', nome: 'Pedidos' }, { id: 'desenho', nome: 'Desenho dos fluxos' }, { id: 'pessoas', nome: 'Pessoas e ausências' }]
export interface Acoes {
  arquivo: arq.Arquivo
  quem: string
  mudarQuem: (id: string) => void
  /** Aplica uma mudança. Se as regras a recusarem, mostra porquê e devolve a frase. */
  fazer: (mudar: (a: arq.Arquivo) => arq.Arquivo, sucesso?: string) => string | null
}

export function Aprovacoes() {
  const [arquivo, setArquivo] = useState(abrir)
  const [quem, setQuem] = useState('helena')
  const [aba, setAba] = useState<Aba>('pedidos')
  const [aviso, setAviso] = useState<{ texto: string; mau?: boolean } | null>(null)
  const [semEspaco, setSemEspaco] = useState(false)
  const [repor, setRepor] = useState(false)
  useEffect(() => setSemEspaco(!guardar(arquivo)), [arquivo])
  const fazer: Acoes['fazer'] = (mudar, sucesso) => {
    try {
      setArquivo(mudar(arquivo))
      setAviso(sucesso ? { texto: sucesso } : null)
      return null
    } catch (e) {
      if (!(e instanceof Recusa)) throw e
      setAviso({ texto: e.message, mau: true })
      return e.message
    }
  }
  const acoes: Acoes = { arquivo, quem, mudarQuem: setQuem, fazer }
  const espera = useMemo(() => new Map(arquivo.org.pessoas.map((p) => [p.id, arq.aEsperaDe(arquivo, p.id)])), [arquivo])
  const proximo = useMemo(() => arq.proximoPrazo(arquivo), [arquivo])
  const andar = (ate: (a: arq.Arquivo) => arq.Arquivo) => {
    try {
      const novo = ate(arquivo)
      const mudou = novo.pedidos.filter((e, i) => e.length !== arquivo.pedidos[i]!.length).length
      setArquivo(novo)
      setAviso({ texto: `São agora ${quando(novo.relogio)}. ${mudou ? `${mudou} ${mudou === 1 ? 'pedido mudou' : 'pedidos mudaram'} por causa de prazos ou ausências.` : 'Nenhum pedido mudou.'}` })
    } catch (e) { setAviso({ texto: (e as Error).message, mau: true }) }
  }
  return (
    <div className="app apr">
      <div className="app-barra">
        <label className="apr-quem">Está a usar como
          <select className="entrada" value={quem} onChange={(e) => { setQuem(e.target.value); setAviso(null) }}>{arquivo.org.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}, {p.cargo}{espera.get(p.id) ? ` (${espera.get(p.id)} à espera)` : ''}</option>)}</select>
        </label>
        <div className="apr-relogio fim" role="group" aria-label="Relógio simulado">
          <p><span>Relógio simulado</span><strong>{quando(arquivo.relogio)}</strong></p>
          <button type="button" className="bt" onClick={() => andar(arq.maisUmDia)}>Avançar um dia útil</button>
          <button type="button" className="bt" disabled={!proximo} title={proximo ? quando(proximo) : undefined} onClick={() => proximo && andar((a) => arq.avancar(a, proximo))}>Ir para o próximo prazo</button>
        </div>
      </div>
      {semEspaco && <p className="nota atencao">Este navegador não permite guardar dados. As alterações perdem-se ao fechar a página.</p>}
      <div role={aviso?.mau ? 'alert' : 'status'}>{aviso && <p className={`nota apr-aviso ${aviso.mau ? 'mau' : 'bom'}`}><span>{aviso.texto}</span><button type="button" className="bt simples" onClick={() => setAviso(null)}>Fechar aviso</button></p>}</div>
      <Separadores rotulo="Áreas dos fluxos de aprovação" itens={ABAS} atual={aba} mudar={(a) => { setAba(a); setAviso(null) }}>
        <div className="app-corpo">
          {aba === 'pedidos' && <Pedidos {...acoes} />}
          {aba === 'desenho' && <Editor {...acoes} />}
          {aba === 'pessoas' && <Pessoas {...acoes} repor={() => setRepor(true)} />}
        </div>
      </Separadores>
      <Janela titulo="Repor os dados de exemplo" aberta={repor} fechar={() => setRepor(false)}>
        <p>Os pedidos, os desenhos e as ausências que criou são eliminados deste navegador.</p>
        <div className="apr-botoes"><button type="button" className="bt" onClick={() => setRepor(false)}>Cancelar</button><button type="button" className="bt perigo" onClick={() => { setArquivo(criarExemplo(new Date())); setAviso({ texto: 'Dados de exemplo repostos.' }); setRepor(false) }}>Repor dados</button></div>
      </Janela>
    </div>
  )
}
