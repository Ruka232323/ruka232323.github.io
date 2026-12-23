import { useCallback, useEffect, useRef, useState } from 'react'
import { numero, Separadores } from '../../comum/ui'
import { pedir } from './cliente'
import { Colunas } from './Colunas'
import { Correcoes } from './Correcoes'
import { Descarregar } from './Descarregar'
import { Duplicados } from './Duplicados'
import { Ficheiro } from './Ficheiro'
import { LIMITE_MB, type OpcoesLeitura } from './nucleo/ficheiro'
import type { Plano } from './nucleo/limpar'
import type { Decisoes } from './nucleo/resultado'
import type { Aberto, Analise } from './protocolo'

export type Passo = 'ficheiro' | 'colunas' | 'correcoes' | 'duplicados' | 'descarregar'

export function Excel() {
  const [aberto, setAberto] = useState<Aberto | null>(null)
  const [plano, setPlano] = useState<Plano | null>(null)
  const [analise, setAnalise] = useState<Analise | null>(null)
  const [decisoes, setDecisoes] = useState<Decisoes>({})
  const [passo, setPasso] = useState<Passo>('correcoes')
  const [ocupado, setOcupado] = useState('A preparar o exemplo')
  const [erro, setErro] = useState('')
  const vez = useRef(0)

  const analisar = useCallback(async (p: Plano) => {
    const minha = ++vez.current
    setPlano(p); setOcupado('A analisar')
    try { const a = await pedir({ tipo: 'analisar', plano: p }); if (minha === vez.current) { setAnalise(a); setErro('') } }
    catch (e) { if (minha === vez.current) setErro((e as Error).message) }
    finally { if (minha === vez.current) setOcupado('') }
  }, [])
  const receber = useCallback(async (promessa: Promise<Aberto>, destino?: Passo) => {
    setErro(''); setOcupado('A ler o ficheiro')
    try {
      const a = await promessa
      setAberto(a); setAnalise(null); setDecisoes({})
      if (destino) setPasso(destino)
      await analisar({ tipos: a.reconhecidos.map((r) => r.tipo), desligadas: [], excecoes: [], edicoes: {} })
    } catch (e) { setErro((e as Error).message); setOcupado('') }
  }, [analisar])
  const exemplo = useCallback(() => receber(pedir({ tipo: 'exemplo' }), 'correcoes'), [receber])
  const iniciado = useRef(false)
  useEffect(() => { if (!iniciado.current) { iniciado.current = true; void exemplo() } }, [exemplo])

  const abrirFicheiro = async (f: File) => {
    if (f.size > LIMITE_MB * 1024 * 1024) { setErro(`O ficheiro tem ${numero(f.size / 1048576, 1)} MB. O limite é ${LIMITE_MB} MB.`); return }
    await receber(f.arrayBuffer().then((b) => pedir({ tipo: 'abrir', nome: f.name, bytes: new Uint8Array(b), opcoes: {} })), 'colunas')
  }
  const reler = (opcoes: OpcoesLeitura) => receber(pedir({ tipo: 'abrir', nome: aberto!.nome, opcoes }))

  const porDecidir = analise?.grupos.filter((g) => !decisoes[g.id]).length ?? 0
  const conta = (nome: string, n?: number) => <>{nome}{n ? <span className="excel-conta">{numero(n)}</span> : null}</>
  return (
    <div className="app excel">
      <div className="app-barra">
        <div className="excel-nome"><strong>{aberto?.nome ?? 'A abrir'}</strong><span role="status">{ocupado || (aberto && `${numero(aberto.total)} linhas, ${aberto.cabecalhos.length} colunas`)}</span></div>
        <label className="bt principal fim excel-abrir">Abrir ficheiro<input type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void abrirFicheiro(f) }} /></label>
      </div>
      {erro && <p className="nota mau excel-erro" role="alert">{erro}</p>}
      {!aberto || !plano || !analise ? <div className="vazio excel-arranque">{erro ? <button type="button" className="bt" onClick={() => void exemplo()}>Carregar o exemplo</button> : `${ocupado || 'A preparar'}.`}</div> : (
        <Separadores rotulo="Passos da limpeza" atual={passo} mudar={setPasso} itens={[
          { id: 'ficheiro', nome: '1. Ficheiro' }, { id: 'colunas', nome: '2. Colunas' },
          { id: 'correcoes', nome: conta('3. Correções', analise.corrigidas) }, { id: 'duplicados', nome: conta('4. Duplicados', porDecidir) }, { id: 'descarregar', nome: '5. Descarregar' },
        ]}>
          <div className="app-corpo" aria-busy={!!ocupado}>
            {passo === 'ficheiro' && <Ficheiro aberto={aberto} abrir={abrirFicheiro} reler={reler} exemplo={exemplo} seguinte={() => setPasso('colunas')} />}
            {passo === 'colunas' && <Colunas aberto={aberto} plano={plano} analise={analise} mudar={analisar} seguinte={() => setPasso('correcoes')} />}
            {passo === 'correcoes' && <Correcoes aberto={aberto} plano={plano} analise={analise} mudar={analisar} seguinte={() => setPasso('duplicados')} />}
            {passo === 'duplicados' && <Duplicados aberto={aberto} plano={plano} analise={analise} decisoes={decisoes} mudar={setDecisoes} seguinte={() => setPasso('descarregar')} />}
            {passo === 'descarregar' && <Descarregar aberto={aberto} plano={plano} analise={analise} decisoes={decisoes} irDuplicados={() => setPasso('duplicados')} />}
          </div>
        </Separadores>
      )}
    </div>
  )
}
