import { semente } from '../../comum/ui'
import { ANALISTA, modelos, oficina, oficinas, peca, type Modelo } from './catalogo'
import { somarDias, somarMeses, somarUteis, uteisEntre, type Dia } from './datas'
import { avaliar } from './motor'
import { centimos, type Estado, type Foto, type Linha, type Pedido, type Revisao } from './pedido'
import { versaoEm } from './regras'
import { criarVin } from './vin'

/** Avarias de partida: peça, relato, consumível e idade típica do veículo em meses. */
const AVARIAS: { ref: string; relatos: string[]; consumivel?: [string, number]; idade: [number, number]; peso: number }[] = [
  { ref: 'EL-310', relatos: ['Bateria descarrega em andamento. Tensão de carga medida: 12,1 V às 4000 rpm.', 'Regulador sobreaquece e corta a carga ao fim de vinte minutos.'], idade: [6, 34], peso: 9 },
  { ref: 'MT-110', relatos: ['Fuga de óleo na junta da cabeça, visível a frio e a quente.', 'Suor de óleo na cabeça do motor que passou a pingar.'], consumivel: ['Óleo do motor e líquido de refrigeração', 24], idade: [10, 40], peso: 7 },
  { ref: 'EL-340', relatos: ['Painel apaga-se com chuva e perde a indicação de velocidade.', 'Condensação dentro do painel e segmentos apagados.'], idade: [3, 30], peso: 7 },
  { ref: 'SP-510', relatos: ['Retentor direito da forquilha com fuga de óleo.', 'Óleo na bainha da forquilha dos dois lados.'], consumivel: ['Óleo de suspensão', 18], idade: [12, 38], peso: 6 },
  { ref: 'MT-125', relatos: ['Ruído metálico no arranque a frio, tensor sem curso.', 'Tensor da distribuição fora de medida, com ruído ao ralenti.'], idade: [14, 44], peso: 5 },
  { ref: 'EL-355', relatos: ['Motor desliga-se ao engrenar a primeira com o descanso recolhido.'], idade: [4, 30], peso: 5 },
  { ref: 'TV-425', relatos: ['Manete de travão perde pressão com o veículo parado.', 'Curso da manete aumenta em descidas longas, sem fuga exterior.'], consumivel: ['Líquido de travões', 9], idade: [6, 32], peso: 5 },
  { ref: 'BT-705', relatos: ['Bateria não aguenta carga depois de uma noite parada.'], idade: [3, 22], peso: 5 },
  { ref: 'EL-325', relatos: ['Estator com isolamento queimado, sem carga em duas fases.'], consumivel: ['Junta da tampa e óleo', 21], idade: [12, 38], peso: 4 },
  { ref: 'TV-440', relatos: ['Luz de ABS acesa, sem leitura da roda da frente.'], idade: [5, 33], peso: 4 },
  { ref: 'MT-155', relatos: ['Perda de líquido pelo furo de dreno da bomba de água.'], consumivel: ['Líquido de refrigeração', 14], idade: [10, 42], peso: 4 },
  { ref: 'SP-530', relatos: ['Amortecedor traseiro sem efeito de extensão, com fuga de óleo.'], idade: [8, 34], peso: 3 },
  { ref: 'TR-210', relatos: ['Embraiagem patina em subida com passageiro.'], consumivel: ['Óleo do motor', 22], idade: [3, 20], peso: 3 },
  { ref: 'TV-410', relatos: ['Pastilhas da frente gastas de um só lado, pinça presa.'], idade: [2, 14], peso: 2 },
  { ref: 'BT-725', relatos: ['Carregador de bordo interrompe a carga aos dez minutos.', 'Não inicia a carga. Humidade visível na ficha.'], idade: [4, 26], peso: 5 },
  { ref: 'BT-710', relatos: ['Autonomia caiu para metade. Um módulo com desequilíbrio de células.'], idade: [12, 40], peso: 3 },
  { ref: 'AC-810', relatos: ['Verniz do depósito a levantar junto ao tampão.'], idade: [6, 28], peso: 3 },
  { ref: 'QD-620', relatos: ['Fissura no cordão de soldadura do suporte da bagageira.'], idade: [6, 40], peso: 2 },
  { ref: 'EL-370', relatos: ['Perda de comunicação com a unidade de controlo, motor não arranca.'], idade: [5, 32], peso: 2 },
]
/** O que se quer obter. O estado final de um pedido decidido é o que o motor de regras calcular. */
type Fase = 'rascunho' | 'submetido' | 'em_analise' | 'pedido_info' | 'decidido' | 'antigo'
const FASES: Fase[] = [...Array<Fase>(6).fill('rascunho'), ...Array<Fase>(7).fill('submetido'), ...Array<Fase>(10).fill('em_analise'), ...Array<Fase>(6).fill('pedido_info'), ...Array<Fase>(13).fill('decidido'), ...Array<Fase>(18).fill('antigo')]
const PERGUNTAS = ['Falta a fotografia do conta-quilómetros.', 'Envie a medição da tensão em carga e a fotografia da ficha.', 'Confirme a data da última revisão e junte a folha de obra.', 'A fotografia da peça está desfocada. Envie outra com a referência visível.']
const RESPOSTAS = ['Fotografia nova enviada, com a referência visível.', 'Folha de obra da última revisão anexada ao processo.', 'Medição repetida e registada na folha de obra.']

export function fotosExemplo(km: number, ref: string, quantas = 2): Foto[] {
  const f: Foto[] = [
    { id: 'f1', legenda: 'Conta-quilómetros', desenho: 'quilometros', texto: String(km) },
    { id: 'f2', legenda: peca(ref)?.nome ?? ref, desenho: 'peca', texto: ref },
  ]
  return f.slice(0, quantas)
}
function revisoesDoPlano(modelo: Modelo, venda: Dia, avaria: Dia, km: number, r: () => number, saltar: boolean): Revisao[] {
  const plano = modelos.find((m) => m.id === modelo)!.revisao
  const dias = Math.max(1, uteisEntre(venda, avaria) * 1.45), porDia = km / dias
  const lista: Revisao[] = []
  let base = { data: venda, km: 0 }
  for (let i = 0; i < 12; i++) {
    const kmDevida = base.km + (i ? plano.km : plano.primeiraKm), diaDevida = somarMeses(base.data, i ? plano.meses : plano.primeiraMeses)
    const porKm = somarDias(venda, Math.floor(kmDevida / porDia))
    const data = somarDias(porKm < diaDevida ? porKm : diaDevida, -Math.floor(r() * 9))
    if (data >= avaria) break
    base = { data, km: Math.max(base.km + 50, Math.round(Math.min(km, uteisEntre(venda, data) * 1.45 * porDia))) }
    lista.push(base)
  }
  if (saltar && lista.length) lista.splice(Math.floor(lista.length / 2), lista.length)
  return lista
}

/** Cerca de 60 pedidos coerentes, com datas relativas a hoje para os prazos fazerem sentido em qualquer visita. */
export function criarExemplo(hoje: Dia): Pedido[] {
  const r = semente(5205)
  const entre = (a: number, b: number) => a + r() * (b - a)
  const um = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]!
  const baralho = AVARIAS.flatMap((a) => Array<typeof a>(a.peso).fill(a))
  const series: Record<Modelo, number> = { urbe: 3100, trilho: 1900, rota: 700, brisa: 90 }

  const rascunhos = FASES.map((fase, i) => {
    let a = um(baralho)
    if (i % 12 === 7) a = AVARIAS[0]!
    const possiveis = peca(a.ref)!.modelos
    let modelo = um(possiveis)
    if (modelo === 'urbe' && r() < 0.15) modelo = um(possiveis)
    const decorridos = { rascunho: [2, 17], submetido: [2, 5], em_analise: [4, 12], pedido_info: [8, 12], decidido: [12, 24], antigo: [45, 210] }[fase] as [number, number]
    return { fase, a, modelo, dataAvaria: somarUteis(hoje, -Math.round(entre(...decorridos))) }
  }).sort((x, y) => x.dataAvaria.localeCompare(y.dataAvaria))

  const lista: Pedido[] = []
  const contador = new Map<string, number>()
  for (const { fase, a, modelo, dataAvaria } of rascunhos) {
    const pc = peca(a.ref)!
    const of = um(oficinas)
    const idade = Math.round(entre(a.idade[0], a.idade[1]))
    const dataVenda = somarDias(somarMeses(dataAvaria, -idade), -Math.floor(r() * 25))
    const km = Math.round(idade * (modelo === 'brisa' ? entre(260, 620) : entre(280, 980)) + entre(40, 300))
    const ano = Number(dataAvaria.slice(0, 4)), anoVenda = Number(dataVenda.slice(0, 4))
    series[modelo] += Math.floor(entre(9, 47))
    const letra = 'KLMNPRSTV'[Math.max(0, Math.min(8, anoVenda - 2019))]!
    const prefixos = modelos.find((m) => m.id === modelo)!.codigos
    const par = versaoEm(dataAvaria).parametros
    const horasExtra = r() < 0.22 ? um([0.5, 0.7, 1]) : 0
    const linhas: Linha[] = [
      { id: 'l1', tipo: 'peca', ref: a.ref, descricao: pc.nome, quantidade: 1, preco: r() < 0.08 ? centimos(pc.preco * 1.12) : pc.preco },
      { id: 'l2', tipo: 'mao_de_obra', ref: a.ref, descricao: `Substituir ${pc.nome.toLowerCase()}`, quantidade: centimos(pc.horas + horasExtra), preco: par.precoHora },
      ...(a.consumivel ? [{ id: 'l3', tipo: 'consumivel' as const, ref: a.ref, descricao: a.consumivel[0], quantidade: 1, preco: a.consumivel[1] }] : []),
    ]
    // Um serviço em que se aproveita para trocar uma peça de desgaste: dá origem a aprovações em parte.
    if (r() < 0.16 && !pc.desgaste) linhas.push({ id: 'l4', tipo: 'peca', ref: 'TV-410', descricao: 'Pastilhas de travão dianteiras', quantidade: 1, preco: 36 })
    const n = (contador.get(String(ano)) ?? 0) + 1
    contador.set(String(ano), n)
    const p: Pedido = {
      numero: `G-${ano}-${String(n).padStart(4, '0')}`, oficina: of.id, modelo,
      vin: criarVin(um(prefixos), letra, series[modelo]),
      matricula: `${um([...'ABC'])}${um([...'HLNPRTVX'])}-${String(Math.floor(entre(10, 99)))}-${um([...'BCDFGHJLM'])}${um([...'ABEILNRSTX'])}`,
      dataVenda, km, revisoes: revisoesDoPlano(modelo, dataVenda, dataAvaria, km, r, r() < 0.24),
      dataAvaria, ref: a.ref, descricao: um(a.relatos), relatorio: '', linhas,
      fotos: fotosExemplo(km, a.ref, (fase === 'rascunho' && r() < 0.5) || (fase === 'pedido_info' && r() < 0.6) ? 1 : 2),
      estado: 'rascunho', historico: [{ data: dataAvaria, para: 'rascunho', quem: 'oficina', autor: of.responsavel }], decisao: null,
    }
    lista.push(p)
    if (fase === 'rascunho') continue

    let dia = dataAvaria
    const passo = (para: Estado, dias: number, nota?: string) => {
      const alvo = somarUteis(dia, dias)
      dia = alvo > hoje ? hoje : alvo
      const oficinaAge = para === 'submetido' || (para === 'em_analise' && p.estado === 'pedido_info')
      p.estado = para
      p.historico.push({ data: dia, para, quem: oficinaAge ? 'oficina' : 'marca', autor: oficinaAge ? oficina(p.oficina).responsavel : ANALISTA, ...(nota ? { nota } : {}) })
    }
    passo('submetido', fase === 'antigo' && r() < 0.05 ? par.diasSubmissao + 4 : 1 + Math.floor(r() * (fase === 'submetido' ? 4 : 3)))
    if (fase === 'submetido') continue
    passo('em_analise', 1 + Math.floor(r() * 2))
    if (fase === 'em_analise') continue
    if (fase === 'pedido_info' || r() < 0.3) {
      passo('pedido_info', 2 + Math.floor(r() * 3), p.fotos.length < 2 ? 'Falta a fotografia da peça com a referência visível.' : um(PERGUNTAS))
      if (fase === 'pedido_info') continue
      passo('em_analise', 1 + Math.floor(r() * 4), um(RESPOSTAS))
    }
    const v = avaliar(p, lista, hoje)
    const para: Estado = v.conclusao === 'total' ? 'aprovado_total' : v.conclusao === 'parcial' ? 'aprovado_parcial' : 'recusado'
    passo(para, 3 + Math.floor(r() * 7), para === 'aprovado_total' ? undefined : 'Decisão conforme as condições de garantia em vigor.')
    p.decisao = { linhas: Object.fromEntries(v.linhas.map((l) => [l.linha.id, l.coberto])), total: v.coberto, nota: '' }
    if (fase === 'antigo' && para !== 'recusado' && uteisEntre(dia, hoje) > 14) passo('pago', 6 + Math.floor(r() * 8))
  }

  // Duas histórias que cruzam pedidos: a mesma avaria no mesmo veículo.
  const repetir = (origem: Pedido | undefined, destino: Pedido | undefined, km: number) => {
    if (!origem || !destino) return
    Object.assign(destino, { vin: origem.vin, modelo: origem.modelo, matricula: origem.matricula, oficina: origem.oficina, dataVenda: origem.dataVenda, ref: origem.ref, descricao: origem.descricao, km: origem.km + km, linhas: origem.linhas.map((l) => ({ ...l, preco: l.tipo === 'mao_de_obra' ? versaoEm(destino.dataAvaria).parametros.precoHora : l.preco })), revisoes: origem.revisoes, fotos: fotosExemplo(origem.km + km, origem.ref) })
    for (const h of destino.historico) if (h.quem === 'oficina') h.autor = oficina(origem.oficina).responsavel
  }
  const pagos = lista.filter((p) => p.estado === 'pago' && !peca(p.ref)!.desgaste)
  const emAnalise = lista.filter((p) => p.estado === 'em_analise')
  repetir(pagos.at(-1), emAnalise[0], 1240)
  repetir(pagos.at(-2), emAnalise[1], 860)
  return lista.toReversed()
}
