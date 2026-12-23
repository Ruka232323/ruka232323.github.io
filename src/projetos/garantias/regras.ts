import type { Componente } from './catalogo'

/** As regras são dados, não código: podem ser lidas, versionadas e mostradas no ecrã. O motor só as interpreta. */
export type Valor = number | string | boolean | null
export type Condicao =
  | { facto: string; op: '=' | '!=' | '<=' | '>=' ; valor: Valor | { facto: string } }
  | { todas: Condicao[] }
  | { alguma: Condicao[] }

export interface Regra {
  id: string
  titulo: string
  ambito: 'pedido' | 'linha'
  /** Sem `quando`, aplica-se sempre. */
  quando?: Condicao
  exige: Condicao
  /**
   * recusar: não cobre. pedir: a decisão espera por informação. limitar: paga até ao valor do facto indicado.
   * dispensar: se a condição se verifica, as regras listadas deixam de contar.
   */
  efeito: { tipo: 'recusar' } | { tipo: 'pedir' } | { tipo: 'limitar'; ate: string } | { tipo: 'dispensar'; regras: string[] }
  /** Textos com {factos} entre chavetas. */
  cumpre: string
  falha: string
}

export interface VersaoRegras {
  id: string
  desde: string
  resumo: string
  prazos: Record<Componente, { meses: number; km: number | null }>
  parametros: {
    diasSubmissao: number; fotosMinimas: number; desgasteMeses: number; desgasteKm: number
    toleranciaKm: number; toleranciaDias: number; garantiaPecaMeses: number; precoHora: number; tetoConsumiveis: number; reparacoesSemRelatorio: number
  }
  regras: Regra[]
}

/** Mão de obra e consumíveis seguem a peça; só são avaliados por si quando não há peça no pedido. */
const POR_SI: Condicao = { alguma: [{ facto: 'tipo', op: '=', valor: 'peca' }, { facto: 'temPeca', op: '=', valor: false }] }
const comum: Regra[] = [
  { id: 'quadro', titulo: 'Número de quadro', ambito: 'pedido', exige: { facto: 'vinValido', op: '=', valor: true }, efeito: { tipo: 'pedir' }, cumpre: '{vinTexto}', falha: 'Corrija o número de quadro. {vinTexto}' },
  { id: 'submissao', titulo: 'Prazo de submissão', ambito: 'pedido', exige: { facto: 'diasAteSubmissao', op: '<=', valor: { facto: 'diasSubmissao' } }, efeito: { tipo: 'recusar' }, cumpre: 'Dias úteis desde a entrada na oficina até à submissão: {diasAteSubmissao}. Máximo: {diasSubmissao}.', falha: 'Passaram {diasAteSubmissao} dias úteis desde a entrada na oficina até à submissão. O máximo é {diasSubmissao}.' },
  { id: 'fotografias', titulo: 'Fotografias', ambito: 'pedido', exige: { facto: 'fotos', op: '>=', valor: { facto: 'fotosMinimas' } }, efeito: { tipo: 'pedir' }, cumpre: 'Recebidas: {fotos}. Mínimo: {fotosMinimas}.', falha: 'Recebidas {fotos} de {fotosMinimas}: conta-quilómetros e peça são obrigatórias.' },
  { id: 'campanha', titulo: 'Campanha de recolha', ambito: 'linha', exige: { facto: 'campanha', op: '!=', valor: null }, efeito: { tipo: 'dispensar', regras: ['prazo', 'quilometros', 'desgaste', 'revisoes'] }, cumpre: 'Veículo abrangido pela campanha {campanha}: paga sem olhar a prazo, quilómetros ou revisões.', falha: 'O veículo não está em campanha para esta peça.' },
  { id: 'peca-substituida', titulo: 'Garantia da peça substituída', ambito: 'linha', exige: { facto: 'reparacoesRecentes', op: '>=', valor: 1 }, efeito: { tipo: 'dispensar', regras: ['prazo', 'quilometros', 'desgaste'] }, cumpre: 'A mesma peça foi substituída em garantia em {ultimaReparacao}. A peça nova tem {garantiaPecaMeses} meses de garantia própria.', falha: 'Não houve substituição desta peça nos últimos {garantiaPecaMeses} meses.' },
  { id: 'prazo', titulo: 'Prazo do componente', ambito: 'linha', quando: { todas: [POR_SI, { facto: 'desgaste', op: '=', valor: false }] }, exige: { facto: 'dataAvaria', op: '<=', valor: { facto: 'fimPrazo' } }, efeito: { tipo: 'recusar' }, cumpre: 'Garantia de {componente}: {prazoMeses} meses, até {fimPrazo}. Entrou na oficina em {dataAvaria}.', falha: 'A garantia de {componente} ({prazoMeses} meses) terminou em {fimPrazo}. Entrou na oficina em {dataAvaria}.' },
  { id: 'quilometros', titulo: 'Limite de quilómetros', ambito: 'linha', quando: { todas: [POR_SI, { facto: 'desgaste', op: '=', valor: false }, { facto: 'limiteKm', op: '!=', valor: null }] }, exige: { facto: 'km', op: '<=', valor: { facto: 'limiteKm' } }, efeito: { tipo: 'recusar' }, cumpre: '{km} km; o limite para {componente} é {limiteKm} km.', falha: '{km} km ultrapassam o limite de {limiteKm} km para {componente}.' },
  { id: 'desgaste', titulo: 'Peça de desgaste', ambito: 'linha', quando: { todas: [POR_SI, { facto: 'desgaste', op: '=', valor: true }] }, exige: { todas: [{ facto: 'dataAvaria', op: '<=', valor: { facto: 'fimDesgaste' } }, { facto: 'km', op: '<=', valor: { facto: 'desgasteKm' } }] }, efeito: { tipo: 'recusar' }, cumpre: 'Dentro dos {desgasteMeses} meses e {desgasteKm} km iniciais.', falha: 'Só é coberta nos primeiros {desgasteMeses} meses e {desgasteKm} km. O veículo tem {km} km.' },
  { id: 'revisoes', titulo: 'Revisões em dia', ambito: 'linha', quando: { todas: [POR_SI, { alguma: [{ facto: 'grupo', op: '=', valor: 'motor' }, { facto: 'grupo', op: '=', valor: 'transmissao' }] }] }, exige: { facto: 'revisoesEmDia', op: '=', valor: true }, efeito: { tipo: 'recusar' }, cumpre: '{revisoesTexto}', falha: 'O {componente} exige revisões em dia. {revisoesTexto}' },
  { id: 'ligacao', titulo: 'Ligação à peça', ambito: 'linha', quando: { todas: [{ facto: 'tipo', op: '!=', valor: 'peca' }, { facto: 'temPeca', op: '=', valor: true }] }, exige: { facto: 'pecaCoberta', op: '=', valor: true }, efeito: { tipo: 'recusar' }, cumpre: 'A peça a que se refere está coberta.', falha: 'A peça a que se refere não está coberta.' },
  { id: 'preco-tabela', titulo: 'Preço de tabela', ambito: 'linha', quando: { facto: 'tipo', op: '=', valor: 'peca' }, exige: { facto: 'valorPedido', op: '<=', valor: { facto: 'valorTabela' } }, efeito: { tipo: 'limitar', ate: 'valorTabela' }, cumpre: 'Preço dentro da tabela da marca.', falha: 'O preço pedido excede a tabela. Paga até {valorTabela}.' },
  { id: 'tempo-padrao', titulo: 'Tempo padrão', ambito: 'linha', quando: { facto: 'tipo', op: '=', valor: 'mao_de_obra' }, exige: { facto: 'valorPedido', op: '<=', valor: { facto: 'valorTabela' } }, efeito: { tipo: 'limitar', ate: 'valorTabela' }, cumpre: 'Mão de obra dentro do tempo padrão de {horasPadrao} h.', falha: 'Pediu {quantidade} h; o tempo padrão é {horasPadrao} h a {precoHora}. Paga até {valorTabela}.' },
  { id: 'consumiveis', titulo: 'Teto de consumíveis', ambito: 'linha', quando: { facto: 'tipo', op: '=', valor: 'consumivel' }, exige: { facto: 'valorPedido', op: '<=', valor: { facto: 'tetoConsumiveis' } }, efeito: { tipo: 'limitar', ate: 'tetoConsumiveis' }, cumpre: 'Dentro do teto de {tetoConsumiveis} por linha.', falha: 'Consumíveis pagos até {tetoConsumiveis} por linha.' },
]
const relatorio: Regra = { id: 'reincidencia', titulo: 'Reincidência da avaria', ambito: 'pedido', quando: { facto: 'reparacoesIguais', op: '>=', valor: 1 }, exige: { alguma: [{ facto: 'reparacoesIguais', op: '<=', valor: { facto: 'reparacoesSemRelatorio' } }, { facto: 'temRelatorio', op: '=', valor: true }] }, efeito: { tipo: 'pedir' }, cumpre: 'Reparações anteriores da mesma avaria neste veículo: {reparacoesIguais}.', falha: 'A mesma avaria já foi reparada {reparacoesIguais} vezes. Junte um relatório técnico sobre a causa.' }

export const versoes: VersaoRegras[] = [
  {
    id: '2025.1', desde: '2000-01-01', resumo: 'Condições iniciais da rede.',
    prazos: { motor: { meses: 36, km: 40000 }, transmissao: { meses: 36, km: 40000 }, eletrico: { meses: 36, km: null }, travagem: { meses: 36, km: null }, suspensao: { meses: 24, km: 30000 }, quadro: { meses: 60, km: null }, bateria_tracao: { meses: 60, km: 50000 }, bateria_12v: { meses: 12, km: null }, acabamentos: { meses: 24, km: null } },
    parametros: { diasSubmissao: 30, fotosMinimas: 1, desgasteMeses: 3, desgasteKm: 3000, toleranciaKm: 1000, toleranciaDias: 45, garantiaPecaMeses: 12, precoHora: 38, tetoConsumiveis: 25, reparacoesSemRelatorio: 99 },
    regras: comum,
  },
  {
    id: '2026.1', desde: '2026-01-01', resumo: 'Motor e transmissão passam a 48 meses. Submissão em 20 dias úteis, duas fotografias obrigatórias e relatório técnico à terceira avaria igual.',
    prazos: { motor: { meses: 48, km: 50000 }, transmissao: { meses: 48, km: 50000 }, eletrico: { meses: 36, km: null }, travagem: { meses: 36, km: null }, suspensao: { meses: 36, km: 30000 }, quadro: { meses: 60, km: null }, bateria_tracao: { meses: 60, km: 60000 }, bateria_12v: { meses: 12, km: null }, acabamentos: { meses: 24, km: null } },
    parametros: { diasSubmissao: 20, fotosMinimas: 2, desgasteMeses: 6, desgasteKm: 5000, toleranciaKm: 500, toleranciaDias: 30, garantiaPecaMeses: 12, precoHora: 42, tetoConsumiveis: 30, reparacoesSemRelatorio: 1 },
    regras: [...comum.slice(0, 3), relatorio, ...comum.slice(3)],
  },
]
/** Vale a versão em vigor no dia em que a mota entrou na oficina, mesmo que as regras mudem depois. */
export const versaoEm = (dia: string) => versoes.filter((v) => v.desde <= dia).at(-1) ?? versoes[0]!
