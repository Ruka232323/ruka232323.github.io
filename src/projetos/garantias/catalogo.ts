export type Modelo = 'urbe' | 'trilho' | 'rota' | 'brisa'
export type Componente = 'motor' | 'transmissao' | 'eletrico' | 'travagem' | 'suspensao' | 'quadro' | 'bateria_tracao' | 'bateria_12v' | 'acabamentos'

export const MARCA = 'Tavorel'
export const modelos: { id: Modelo; nome: string; codigos: string[]; revisao: { primeiraKm: number; primeiraMeses: number; km: number; meses: number } }[] = [
  { id: 'urbe', nome: 'Urbe 125', codigos: ['LX0U12'], revisao: { primeiraKm: 1000, primeiraMeses: 6, km: 5000, meses: 12 } },
  { id: 'trilho', nome: 'Trilho 450', codigos: ['TX0T45', 'LX0T45'], revisao: { primeiraKm: 1000, primeiraMeses: 6, km: 6000, meses: 12 } },
  { id: 'rota', nome: 'Rota 700', codigos: ['TX0R70'], revisao: { primeiraKm: 1000, primeiraMeses: 6, km: 10000, meses: 12 } },
  { id: 'brisa', nome: 'Brisa E', codigos: ['TX0BE1'], revisao: { primeiraKm: 1000, primeiraMeses: 6, km: 10000, meses: 12 } },
]
export const nomeModelo = (id: Modelo) => modelos.find((m) => m.id === id)!.nome

export const componentes: Record<Componente, string> = {
  motor: 'motor', transmissao: 'transmissão', eletrico: 'sistema elétrico', travagem: 'travagem', suspensao: 'suspensão',
  quadro: 'quadro', bateria_tracao: 'bateria de tração', bateria_12v: 'bateria de 12 V', acabamentos: 'acabamentos',
}

export interface Peca { ref: string; nome: string; componente: Componente; preco: number; horas: number; desgaste?: boolean; modelos: Modelo[] }
const TERMICAS: Modelo[] = ['urbe', 'trilho', 'rota']
const TODAS: Modelo[] = [...TERMICAS, 'brisa']
export const pecas: Peca[] = [
  { ref: 'MT-110', nome: 'Junta da cabeça do motor', componente: 'motor', preco: 38.4, horas: 3.5, modelos: TERMICAS },
  { ref: 'MT-125', nome: 'Tensor da corrente de distribuição', componente: 'motor', preco: 46.9, horas: 2.2, modelos: TERMICAS },
  { ref: 'MT-140', nome: 'Bomba de óleo', componente: 'motor', preco: 118, horas: 3, modelos: TERMICAS },
  { ref: 'MT-155', nome: 'Bomba de água', componente: 'motor', preco: 94.5, horas: 1.8, modelos: ['trilho', 'rota'] },
  { ref: 'TR-210', nome: 'Discos de embraiagem', componente: 'transmissao', preco: 72, horas: 1.6, desgaste: true, modelos: TERMICAS },
  { ref: 'TR-230', nome: 'Sensor da caixa de velocidades', componente: 'transmissao', preco: 54.2, horas: 1.1, modelos: TERMICAS },
  { ref: 'TR-245', nome: 'Kit de transmissão', componente: 'transmissao', preco: 129, horas: 1, desgaste: true, modelos: TERMICAS },
  { ref: 'EL-310', nome: 'Regulador de tensão', componente: 'eletrico', preco: 88.6, horas: 0.8, modelos: TERMICAS },
  { ref: 'EL-325', nome: 'Estator do alternador', componente: 'eletrico', preco: 214, horas: 2.1, modelos: TERMICAS },
  { ref: 'EL-340', nome: 'Painel de instrumentos', componente: 'eletrico', preco: 286, horas: 0.9, modelos: TODAS },
  { ref: 'EL-355', nome: 'Interruptor do descanso lateral', componente: 'eletrico', preco: 24.5, horas: 0.5, modelos: TODAS },
  { ref: 'EL-370', nome: 'Unidade de controlo do motor', componente: 'eletrico', preco: 412, horas: 1.2, modelos: TODAS },
  { ref: 'TV-410', nome: 'Pastilhas de travão dianteiras', componente: 'travagem', preco: 36, horas: 0.5, desgaste: true, modelos: TODAS },
  { ref: 'TV-425', nome: 'Bomba de travão dianteira', componente: 'travagem', preco: 132, horas: 1.1, modelos: TODAS },
  { ref: 'TV-440', nome: 'Sensor de ABS', componente: 'travagem', preco: 67.8, horas: 0.7, modelos: ['trilho', 'rota', 'brisa'] },
  { ref: 'SP-510', nome: 'Retentores da forquilha', componente: 'suspensao', preco: 42, horas: 2, modelos: TODAS },
  { ref: 'SP-530', nome: 'Amortecedor traseiro', componente: 'suspensao', preco: 248, horas: 1.3, modelos: TODAS },
  { ref: 'QD-620', nome: 'Suporte da bagageira', componente: 'quadro', preco: 85, horas: 0.8, modelos: ['urbe', 'rota', 'brisa'] },
  { ref: 'BT-705', nome: 'Bateria de 12 V', componente: 'bateria_12v', preco: 64, horas: 0.3, modelos: TODAS },
  { ref: 'BT-710', nome: 'Módulo da bateria de tração', componente: 'bateria_tracao', preco: 1180, horas: 1.5, modelos: ['brisa'] },
  { ref: 'BT-725', nome: 'Carregador de bordo', componente: 'eletrico', preco: 365, horas: 1, modelos: ['brisa'] },
  { ref: 'AC-810', nome: 'Depósito de combustível pintado', componente: 'acabamentos', preco: 322, horas: 1.4, modelos: TERMICAS },
  { ref: 'AC-825', nome: 'Banco', componente: 'acabamentos', preco: 140, horas: 0.3, modelos: TODAS },
]
export const peca = (ref: string) => pecas.find((p) => p.ref === ref)

export const oficinas = [
  { id: 'porto', nome: 'Oficina Duas Margens', local: 'Porto', responsavel: 'Marta Seixas' },
  { id: 'coimbra', nome: 'Garagem do Choupal', local: 'Coimbra', responsavel: 'Rui Valadares' },
  { id: 'lisboa', nome: 'Sete Curvas Motos', local: 'Lisboa', responsavel: 'Inês Portela' },
  { id: 'braga', nome: 'Motocentro da Falperra', local: 'Braga', responsavel: 'Hugo Barreiro' },
  { id: 'faro', nome: 'Oficina Sotavento', local: 'Faro', responsavel: 'Catarina Louro' },
]
export const oficina = (id: string) => oficinas.find((o) => o.id === id) ?? oficinas[0]!
export const ANALISTA = 'Paulo Resende'

export interface Campanha { id: string; titulo: string; modelo: Modelo; serieDe: number; serieAte: number; ref: string; desde: string }
export const campanhas: Campanha[] = [
  { id: 'C-2025-02', titulo: 'Regulador de tensão com sobreaquecimento', modelo: 'trilho', serieDe: 2000, serieAte: 2600, ref: 'EL-310', desde: '2025-03-10' },
  { id: 'C-2025-05', titulo: 'Infiltração no carregador de bordo', modelo: 'brisa', serieDe: 100, serieAte: 480, ref: 'BT-725', desde: '2025-09-01' },
]
