import { useMemo, useState } from 'react'
import { data, euros, numero } from '../../comum/ui'
import { modelos, nomeModelo, oficina, oficinas, peca, pecas, type Modelo } from './catalogo'
import { diaValido, type Dia } from './datas'
import { conclusoes, ListaRegras } from './Detalhe'
import { fotosExemplo } from './exemplo'
import { enderecoFoto, lerFoto, MAX_FOTOS } from './imagens'
import { avaliar } from './motor'
import { nomePeca, type Linha, type Pedido } from './pedido'
import { versaoEm } from './regras'
import { criarVin, examinarVin } from './vin'

interface Campos { oficina: string; vin: string; modelo: Modelo | ''; matricula: string; dataVenda: string; km: string; dataAvaria: string; ref: string; descricao: string; relatorio: string }
type LinhaTexto = Omit<Linha, 'quantidade' | 'preco'> & { quantidade: string; preco: string }
const n = (t: string) => t.trim() === '' ? NaN : Number(t.replace(/\s/g, '').replace(',', '.'))
const t = (v: number) => String(v).replace('.', ',')

export function linhasDaTabela(ref: string, precoHora: number): Linha[] {
  const p = peca(ref)!
  return [{ id: 'l1', tipo: 'peca', ref, descricao: p.nome, quantidade: 1, preco: p.preco }, { id: 'l2', tipo: 'mao_de_obra', ref, descricao: `Substituir ${p.nome.toLowerCase()}`, quantidade: p.horas, preco: precoHora }]
}

export function Formulario({ base, pedidos, hoje, guardar, cancelar }: { base: Pedido | null; pedidos: Pedido[]; hoje: Dia; guardar: (p: Pedido) => void; cancelar: () => void }) {
  const [c, setC] = useState<Campos>(() => base ? { ...base, km: String(base.km) } : { oficina: oficinas[0]!.id, vin: '', modelo: '', matricula: '', dataVenda: '', km: '', dataAvaria: hoje, ref: '', descricao: '', relatorio: '' })
  const emTexto = (l: Linha): LinhaTexto => ({ ...l, quantidade: t(l.quantidade), preco: t(l.preco) })
  const [linhas, setLinhas] = useState<LinhaTexto[]>(() => base?.linhas.map(emTexto) ?? [])
  const [revisoes, setRevisoes] = useState<{ data: string; km: string }[]>(() => base?.revisoes.map((r) => ({ data: r.data, km: String(r.km) })) ?? [])
  const [fotos, setFotos] = useState(base?.fotos ?? [])
  const [tentou, setTentou] = useState(false)
  const [erroFoto, setErroFoto] = useState('')
  const [aLer, setALer] = useState(false)

  const vin = useMemo(() => examinarVin(c.vin), [c.vin])
  const modelo = (vin.valido && vin.modelo) || c.modelo
  const conhecido = vin.valido ? pedidos.find((p) => p.vin === vin.vin && p.numero !== base?.numero) : undefined
  const muda = (x: Partial<Campos>) => setC((a) => ({ ...a, ...x }))
  const precoHora = versaoEm(diaValido(c.dataAvaria) ? c.dataAvaria : hoje).parametros.precoHora
  const escolherPeca = (ref: string) => { muda({ ref }); setLinhas(ref ? linhasDaTabela(ref, precoHora).map(emTexto) : []) }

  const erros: Partial<Record<keyof Campos | 'linhas' | 'revisoes', string>> = {}
  if (!vin.valido) erros.vin = c.vin ? vin.motivo : 'Indique o número de quadro.'
  if (!modelo) erros.modelo = 'Escolha o modelo.'
  if (!diaValido(c.dataVenda)) erros.dataVenda = 'Indique a data de venda.'
  if (!diaValido(c.dataAvaria)) erros.dataAvaria = 'Indique quando entrou na oficina.'
  else if (c.dataAvaria > hoje) erros.dataAvaria = 'A data está no futuro.'
  else if (c.dataAvaria < c.dataVenda) erros.dataAvaria = 'É anterior à data de venda.'
  if (!(n(c.km) >= 0 && n(c.km) <= 400000)) erros.km = 'Indique os quilómetros, entre 0 e 400 000.'
  if (!c.ref) erros.ref = 'Escolha a peça que avariou.'
  if (c.descricao.trim().length < 10) erros.descricao = 'Descreva a avaria em pelo menos dez letras.'
  if (!linhas.length || linhas.some((l) => !l.descricao.trim() || !(n(l.quantidade) > 0 && n(l.quantidade) <= 100) || !(n(l.preco) >= 0 && n(l.preco) <= 20000))) erros.linhas = 'Cada linha precisa de descrição, quantidade e preço válidos.'
  if (revisoes.some((r) => !diaValido(r.data) || !(n(r.km) >= 0))) erros.revisoes = 'Complete a data e os quilómetros de cada revisão, ou remova a linha.'
  const erro = (k: keyof typeof erros) => tentou && erros[k] ? <small className="gar-erro" id={`gar-e-${k}`}>{erros[k]}</small> : null
  const inv = (k: keyof typeof erros) => tentou && erros[k] ? { 'aria-invalid': true, 'aria-describedby': `gar-e-${k}` } as const : {}

  const [novoNumero] = useState(() => {
    const ano = hoje.slice(0, 4)
    return `G-${ano}-${String(Math.max(0, ...pedidos.filter((p) => p.numero.startsWith(`G-${ano}`)).map((p) => Number(p.numero.slice(7)))) + 1).padStart(4, '0')}`
  })
  const montar = (): Pedido => ({
    numero: base?.numero ?? novoNumero, oficina: c.oficina, vin: vin.vin, modelo: modelo || 'urbe', matricula: c.matricula.trim().toUpperCase(), dataVenda: c.dataVenda, km: n(c.km), dataAvaria: c.dataAvaria, ref: c.ref,
    descricao: c.descricao.trim(), relatorio: c.relatorio.trim(), fotos, linhas: linhas.map((l) => ({ ...l, quantidade: n(l.quantidade), preco: n(l.preco) })),
    revisoes: revisoes.map((r) => ({ data: r.data, km: n(r.km) })), estado: base?.estado ?? 'rascunho', decisao: null,
    historico: base?.historico ?? [{ data: hoje, para: 'rascunho', quem: 'oficina', autor: oficina(c.oficina).responsavel }],
  })
  const essenciais = !erros.dataVenda && !erros.dataAvaria && !erros.km && !erros.ref && !erros.linhas && !erros.revisoes && !!modelo
  const a = essenciais ? avaliar(montar(), pedidos, hoje) : null

  const submeter = () => {
    setTentou(true)
    if (Object.keys(erros).length) { requestAnimationFrame(() => document.querySelector<HTMLElement>('.gar-form [aria-invalid=true]')?.focus()); return }
    guardar(montar())
  }
  const juntar = async (ficheiros: FileList | null) => {
    if (!ficheiros?.length) return
    setErroFoto(''); setALer(true)
    const lista = [...ficheiros].slice(0, MAX_FOTOS - fotos.length)
    for (const f of lista) {
      try { const url = await lerFoto(f); setFotos((x) => [...x, { id: crypto.randomUUID(), legenda: f.name.replace(/\.\w+$/, '').slice(0, 60), url }]) } catch (e) { setErroFoto((e as Error).message) }
    }
    if (ficheiros.length > lista.length) setErroFoto(`O limite é de ${MAX_FOTOS} fotografias.`)
    setALer(false)
  }
  const exemplo = () => {
    const venda = `${Number(hoje.slice(0, 4)) - 2}-03-14`
    setC({ oficina: 'coimbra', vin: criarVin('LX0T45', 'S', 2418), modelo: 'trilho', matricula: 'BL-47-RT', dataVenda: venda, km: '14380', dataAvaria: hoje, ref: 'EL-310', descricao: 'Bateria descarrega em andamento. Tensão de carga medida: 12,1 V às 4000 rpm.', relatorio: '' })
    setLinhas(linhasDaTabela('EL-310', precoHora).map((l) => emTexto(l.tipo === 'mao_de_obra' ? { ...l, quantidade: 1.5 } : l)))
    setRevisoes([{ data: `${venda.slice(0, 4)}-05-20`, km: '1040' }, { data: `${Number(venda.slice(0, 4)) + 1}-02-10`, km: '6800' }]); setFotos(fotosExemplo(14380, 'EL-310'))
  }
  const mudaLinha = (i: number, x: Partial<LinhaTexto>) => setLinhas(linhas.map((l, k) => k === i ? { ...l, ...x } : l))

  return (
    <div className="app gar-form">
      <div className="app-barra"><h2>{base ? `Editar ${base.numero}` : 'Novo pedido de garantia'}</h2><div className="fim gar-acoes">{!base && <button type="button" className="bt simples" onClick={exemplo}>Preencher com um exemplo</button>}<button type="button" className="bt" onClick={cancelar}>Cancelar</button><button type="button" className="bt principal" onClick={submeter}>Guardar pedido</button></div></div>
      <div className="app-corpo gar-dois">
        <div className="gar-campos">
          <fieldset><legend>Veículo</legend>
            <label className="campo gar-toda">Número de quadro (VIN)<input className="gar-vin" value={c.vin} maxLength={22} autoComplete="off" spellCheck={false} onChange={(e) => muda({ vin: e.target.value.toUpperCase() })} {...inv('vin')} />
              {vin.valido ? <small>{vin.controlo === 'confirmado' ? 'Algarismo de controlo confirmado.' : 'Formato válido. Nesta origem o algarismo de controlo não é obrigatório.'}{vin.modelo ? ` Modelo ${nomeModelo(vin.modelo)}.` : ''}</small> : c.vin.length >= 17 && !tentou ? <small className="gar-erro">{vin.motivo}</small> : erro('vin') ?? <small>Está gravado no quadro e no documento da mota.</small>}
            </label>
            {conhecido && <div className="nota gar-toda"><p>Veículo já conhecido, do pedido {conhecido.numero}.</p><button type="button" className="bt simples" onClick={() => { muda({ dataVenda: conhecido.dataVenda, matricula: conhecido.matricula }); setRevisoes(conhecido.revisoes.map((r) => ({ data: r.data, km: String(r.km) }))) }}>Usar data de venda, matrícula e revisões</button></div>}
            <label className="campo">Modelo<select value={modelo} disabled={vin.valido && !!vin.modelo} onChange={(e) => muda({ modelo: e.target.value as Modelo })} {...inv('modelo')}><option value="">Escolher</option>{modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>{erro('modelo')}</label>
            <label className="campo">Matrícula<input value={c.matricula} maxLength={10} onChange={(e) => muda({ matricula: e.target.value })} /></label>
            <label className="campo">Data de venda<input type="date" value={c.dataVenda} max={hoje} onChange={(e) => muda({ dataVenda: e.target.value })} {...inv('dataVenda')} />{erro('dataVenda')}</label>
            <label className="campo">Quilómetros<input inputMode="numeric" value={c.km} maxLength={7} onChange={(e) => muda({ km: e.target.value })} {...inv('km')} />{erro('km')}</label>
          </fieldset>
          <fieldset><legend>Revisões feitas</legend>
            <div className="gar-toda gar-linhas">{revisoes.map((r, i) => <div key={i} className="gar-rev"><input type="date" className="entrada" aria-label={`Data da revisão ${i + 1}`} value={r.data} onChange={(e) => setRevisoes(revisoes.map((x, k) => k === i ? { ...x, data: e.target.value } : x))} /><input className="entrada" inputMode="numeric" aria-label={`Quilómetros da revisão ${i + 1}`} placeholder="km" value={r.km} onChange={(e) => setRevisoes(revisoes.map((x, k) => k === i ? { ...x, km: e.target.value } : x))} /><button type="button" className="bt simples" aria-label={`Remover revisão ${i + 1}`} onClick={() => setRevisoes(revisoes.filter((_, k) => k !== i))}>Remover</button></div>)}
              {erro('revisoes')}<button type="button" className="bt" onClick={() => setRevisoes([...revisoes, { data: '', km: '' }])}>Juntar revisão</button></div>
          </fieldset>
          <fieldset><legend>Avaria</legend>
            <label className="campo">Oficina<select value={c.oficina} onChange={(e) => muda({ oficina: e.target.value })}>{oficinas.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label>
            <label className="campo">Entrada na oficina<input type="date" value={c.dataAvaria} max={hoje} onChange={(e) => muda({ dataAvaria: e.target.value })} {...inv('dataAvaria')} />{erro('dataAvaria')}</label>
            <label className="campo gar-toda">Peça que avariou<select value={c.ref} onChange={(e) => escolherPeca(e.target.value)} {...inv('ref')}><option value="">Escolher</option>{pecas.filter((p) => !modelo || p.modelos.includes(modelo) || p.ref === c.ref).map((p) => <option key={p.ref} value={p.ref}>{p.ref} {p.nome}</option>)}</select>{erro('ref') ?? <small>As linhas abaixo são preenchidas com o preço e o tempo da tabela.</small>}</label>
            <label className="campo gar-toda">Descrição<textarea rows={2} maxLength={600} value={c.descricao} onChange={(e) => muda({ descricao: e.target.value })} {...inv('descricao')} />{erro('descricao')}</label>
            <label className="campo gar-toda">Relatório técnico (se a avaria se repete)<textarea rows={2} maxLength={2000} value={c.relatorio} onChange={(e) => muda({ relatorio: e.target.value })} /></label>
          </fieldset>
          <fieldset><legend>Peças e mão de obra</legend>
            <div className="gar-toda gar-linhas">{linhas.map((l, i) => <div key={l.id} className="gar-linha-form">
              <select className="entrada" aria-label={`Tipo da linha ${i + 1}`} value={l.tipo} onChange={(e) => mudaLinha(i, { tipo: e.target.value as Linha['tipo'] })}><option value="peca">Peça</option><option value="mao_de_obra">Mão de obra</option><option value="consumivel">Consumível</option></select>
              <select className="entrada" aria-label={`Peça da linha ${i + 1}`} value={l.ref} onChange={(e) => { const p = peca(e.target.value)!; mudaLinha(i, { ref: p.ref, ...(l.tipo === 'peca' ? { descricao: p.nome, preco: t(p.preco) } : {}) }) }}>{pecas.filter((p) => !modelo || p.modelos.includes(modelo) || p.ref === l.ref).map((p) => <option key={p.ref} value={p.ref}>{p.ref} {p.nome}</option>)}</select>
              <input className="entrada" aria-label={`Descrição da linha ${i + 1}`} value={l.descricao} maxLength={120} onChange={(e) => mudaLinha(i, { descricao: e.target.value })} />
              <label>{l.tipo === 'mao_de_obra' ? 'Horas' : 'Quantidade'}<input className="entrada" inputMode="decimal" value={l.quantidade} onChange={(e) => mudaLinha(i, { quantidade: e.target.value })} /></label>
              <label>Preço (euros)<input className="entrada" inputMode="decimal" value={l.preco} onChange={(e) => mudaLinha(i, { preco: e.target.value })} /></label>
              <button type="button" className="bt simples" aria-label={`Remover linha ${i + 1}`} onClick={() => setLinhas(linhas.filter((_, k) => k !== i))}>Remover</button></div>)}
              {erro('linhas')}<button type="button" className="bt" disabled={!c.ref || linhas.length >= 20} onClick={() => setLinhas([...linhas, { id: crypto.randomUUID(), tipo: 'consumivel', ref: c.ref, descricao: '', quantidade: '1', preco: '' }])}>Juntar linha</button></div>
          </fieldset>
          <fieldset><legend>Fotografias</legend>
            <div className="gar-toda gar-linhas">
              <label className="campo">Escolher ficheiros<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={fotos.length >= MAX_FOTOS || aLer} onChange={(e) => { void juntar(e.target.files); e.target.value = '' }} /><small>{aLer ? 'A ler as fotografias.' : `JPG, PNG ou WebP, até ${MAX_FOTOS}. São lidas e reduzidas neste computador; nada é enviado.`}</small></label>
              {erroFoto && <p className="nota mau" role="alert">{erroFoto}</p>}
              {fotos.length > 0 && <ul className="gar-fotos">{fotos.map((f, i) => <li key={f.id}><img src={enderecoFoto(f)} alt={f.legenda} /><input className="entrada" aria-label={`Legenda da fotografia ${i + 1}`} maxLength={60} value={f.legenda} onChange={(e) => setFotos(fotos.map((x) => x.id === f.id ? { ...x, legenda: e.target.value } : x))} /><button type="button" className="bt simples" aria-label={`Remover fotografia ${i + 1}`} onClick={() => setFotos(fotos.filter((x) => x.id !== f.id))}>Remover</button></li>)}</ul>}
            </div>
          </fieldset>
        </div>
        <aside className="gar-previa" aria-live="polite">
          <h3>Cobertura prevista</h3>
          {a ? <><div className="gar-total"><span className={`etiqueta ${conclusoes[a.conclusao][1]}`}>{conclusoes[a.conclusao][0]}</span><strong>{euros(a.coberto)}</strong><span>de {euros(a.pedido)}</span></div>
            <ListaRegras itens={a.geral} />
            {a.linhas.map((l) => <div key={l.linha.id}><h4>{l.linha.descricao || 'Linha sem descrição'}<span>{euros(l.coberto)}</span></h4><ListaRegras itens={l.resultados} /></div>)}
          </> : <p className="gar-suave">Preencha o número de quadro, as datas, os quilómetros e a peça. A cobertura aparece aqui e muda à medida que escreve.</p>}
          {c.ref && <p className="gar-suave">Tempo de tabela para {nomePeca(c.ref).toLowerCase()}: {numero(peca(c.ref)!.horas, 1)} h.{diaValido(c.dataAvaria) ? ` Condições ${versaoEm(c.dataAvaria).id}, de ${data(c.dataAvaria)}.` : ''}</p>}
        </aside>
      </div>
    </div>
  )
}
