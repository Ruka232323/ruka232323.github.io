import { Background, BaseEdge, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps, type OnNodesChange } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { memo, useEffect, useMemo } from 'react'
import { ALTURA, LARGURA, PASSO } from './desenho'
import { detalheNo, saidasDe, tituloNo, type Desenho, type Ligacao, type No, type Saida } from './modelo'

export type Marca = { cor: 'feito' | 'agora' | 'atrasado' | 'fora' | 'erro' | 'aviso'; texto?: string }
interface Edicao { mover: (posicoes: Map<string, { x: number; y: number }>) => void; ligar: (l: Ligacao) => void; desligar: (l: Ligacao[]) => void; eliminar: (ids: string[]) => void }
interface Props { desenho: Desenho; marcas?: Map<string, Marca>; percorridas?: Set<string>; selecionado?: string | null; escolher?: (id: string | null) => void; editar?: Edicao; rotulo: string }
type Passo = Node<{ no: No; marca?: Marca; ligavel: boolean }, 'passo'>

const TEXTOS = {
  'node.a11yDescription.default': 'Prima Enter para escolher o passo. Delete elimina e Escape cancela.',
  'node.a11yDescription.keyboardDisabled': 'Prima Enter para escolher o passo e use as setas para o mover. Delete elimina e Escape cancela.',
  'node.a11yDescription.ariaLiveMessage': ({ x, y }: { x: number; y: number }) => `Passo movido para ${x}, ${y}.`,
  'edge.a11yDescription.default': 'Prima Enter para escolher a ligação. Delete elimina e Escape cancela.',
  'controls.ariaLabel': 'Vista do desenho', 'controls.zoomIn.ariaLabel': 'Aumentar', 'controls.zoomOut.ariaLabel': 'Diminuir', 'controls.fitView.ariaLabel': 'Ver tudo', 'handle.ariaLabel': 'Ponto de ligação',
}
const chave = (l: Ligacao) => `${l.de} ${l.saida}`

const CartaoPasso = memo(({ data: { no, marca, ligavel } }: NodeProps<Passo>) => (
  <div className="apr-no" data-tipo={no.tipo} data-marca={marca?.cor}>
    {no.tipo !== 'inicio' && <Handle type="target" position={Position.Top} isConnectable={ligavel} />}
    <strong title={tituloNo(no)}>{tituloNo(no)}</strong>
    {(marca?.texto || detalheNo(no)) && <span>{marca?.texto ?? detalheNo(no)}</span>}
    {saidasDe(no).map((s) => <Handle key={s} id={s} type="source" position={s === 'nao' ? Position.Right : Position.Bottom} isConnectable={ligavel} />)}
  </div>
))
const TIPOS = { passo: CartaoPasso }

type Desvio = Edge<{ folga: number }, 'desvio'>
/** Saída "não": contorna pela direita os passos que salta e entra por cima do destino. */
function LinhaDesvio({ sourceX: x, sourceY: y, targetX: tx, targetY: ty, data, ...resto }: EdgeProps<Desvio>) {
  const direto = tx > x + 24 && ty > y + 24
  const lado = direto ? tx : x + data!.folga, chegada = ty - 17, r = 7
  const desce = chegada > y ? 1 : -1, volta = tx > lado ? 1 : -1
  const caminho = direto
    ? `M${x},${y} H${lado - r} Q${lado},${y} ${lado},${y + r} V${ty}`
    : `M${x},${y} H${lado - r} Q${lado},${y} ${lado},${y + r * desce} V${chegada - r * desce} Q${lado},${chegada} ${lado + r * volta},${chegada} H${tx - r * volta} Q${tx},${chegada} ${tx},${chegada + r} V${ty}`
  return <BaseEdge id={resto.id} path={caminho} labelX={lado} labelY={direto ? (y + ty) / 2 : y + 30 * desce} label={resto.label} labelBgPadding={resto.labelBgPadding} markerEnd={resto.markerEnd} style={resto.style} interactionWidth={18} />
}
const LINHAS = { desvio: LinhaDesvio }

function Tela({ desenho, marcas, percorridas, selecionado, escolher, editar, rotulo }: Props) {
  const { fitView } = useReactFlow()
  const [nos, setNos, aoMudarNos] = useNodesState<Passo>([])
  const [ligacoes, setLigacoes, aoMudarLigacoes] = useEdgesState<Edge>([])
  const edita = !!editar
  // Também apanha a escolha por teclado, que não passa pelo clique.
  const mudarNos: OnNodesChange<Passo> = (m) => {
    aoMudarNos(m)
    const novo = desenho.nos.find((n) => n.id !== selecionado && m.getForNode(n.id).some((c) => c.type === 'select' && c.selected))
    if (novo) escolher?.(novo.id)
  }
  useEffect(() => {
    // Conserva as medidas já feitas pela biblioteca; só os dados e a posição vêm do desenho.
    setNos((antes) => desenho.nos.map((no) => ({
      ...antes.find((a) => a.id === no.id), id: no.id, type: 'passo', position: { x: no.x, y: no.y }, width: LARGURA, height: ALTURA, selected: no.id === selecionado, deletable: no.tipo !== 'inicio',
      ariaLabel: `${tituloNo(no)}. ${marcas?.get(no.id)?.texto ?? detalheNo(no)}`, data: { no, marca: marcas?.get(no.id), ligavel: edita },
    })))
  }, [desenho, marcas, selecionado, edita, setNos])
  useEffect(() => {
    const y = new Map(desenho.nos.map((n) => [n.id, n.y]))
    setLigacoes((antes) => desenho.ligacoes.map((l) => {
      const feita = percorridas?.has(chave(l))
      const cor = feita ? 'var(--acao)' : 'var(--linha-forte)'
      return {
        id: chave(l), source: l.de, sourceHandle: l.saida, target: l.para, type: l.saida === 'nao' ? 'desvio' : 'smoothstep', data: { folga: 14 + 12 * Math.max(1, Math.abs(Math.round((y.get(l.para)! - y.get(l.de)!) / PASSO))) }, selected: antes.find((a) => a.id === chave(l))?.selected, className: feita ? 'apr-feita' : percorridas ? 'apr-por-fazer' : '',
        label: l.saida === 'seguinte' ? undefined : l.saida === 'sim' ? 'Sim' : 'Não', labelBgPadding: [5, 2] as [number, number], markerEnd: { type: MarkerType.ArrowClosed, color: cor, width: 14, height: 14, markerUnits: 'userSpaceOnUse' }, style: { stroke: cor, strokeWidth: feita ? 2.5 : 1.5 },
      }
    }))
  }, [desenho, percorridas, setLigacoes])
  const forma = useMemo(() => desenho.nos.map((n) => n.id).join(), [desenho])
  useEffect(() => { const t = setTimeout(() => void fitView({ padding: '4%', maxZoom: 1 }), 60); return () => clearTimeout(t) }, [forma, fitView])

  return (
    <ReactFlow<Passo, Edge>
      aria-label={rotulo} nodes={nos} edges={ligacoes} nodeTypes={TIPOS} edgeTypes={LINHAS} ariaLabelConfig={TEXTOS} minZoom={0.3} maxZoom={1.6} fitView fitViewOptions={{ padding: '4%', maxZoom: 1 }}
      onNodesChange={mudarNos} onEdgesChange={aoMudarLigacoes} nodesDraggable={edita} nodesConnectable={edita} nodesFocusable={edita} edgesFocusable={edita} elementsSelectable={edita} deleteKeyCode={edita ? ['Delete', 'Backspace'] : null}
      panOnDrag={edita} zoomOnScroll={false} zoomOnDoubleClick={false} preventScrolling={false} snapToGrid snapGrid={[6, 6]} connectionRadius={28}
      onNodeClick={(_, n) => escolher?.(n.id)} onPaneClick={() => escolher?.(null)}
      onNodeDragStop={(_, __, movidos) => editar?.mover(new Map(movidos.map((n) => [n.id, n.position])))}
      onConnect={(c) => editar?.ligar({ de: c.source, saida: c.sourceHandle as Saida, para: c.target })}
      isValidConnection={(c) => c.source !== c.target && desenho.nos.find((n) => n.id === c.target)?.tipo !== 'inicio'}
      onBeforeDelete={async ({ nodes, edges }) => {
        // O desenho é que manda: a eliminação é feita nele e volta para aqui já arrumada.
        if (nodes.length) editar?.eliminar(nodes.map((n) => n.id))
        else if (edges.length) editar?.desligar(edges.map((e) => ({ de: e.source, saida: e.sourceHandle as Saida, para: e.target })))
        return false
      }}
    >
      {edita && <Background gap={24} color="var(--linha)" />}
      <Controls showInteractive={false} position="bottom-left" />
    </ReactFlow>
  )
}
export default function Diagrama(p: Props) { return <ReactFlowProvider><Tela {...p} /></ReactFlowProvider> }
