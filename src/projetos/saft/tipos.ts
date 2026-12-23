/** Valores monetários em milionésimos de euro: inteiros exatos até cerca de nove mil milhões de euros. */
export type Micro = number
export const EURO = 1_000_000
export const CENTIMO = 10_000

export interface Cabecalho {
  versao: string; nif: string; sistema: string; empresa: string; ano: string; inicio: string; fim: string; criado: string
  estabelecimento: string; certificado: string; programa: string
}
export interface Cliente { id: string; nif: string; nome: string; pais: string }
export interface Imposto { tipo: string; regiao: string; codigo: string; percentagem: number | null; montante: Micro | null }
export interface Linha {
  numero: string; artigo: string; descricao: string; quantidade: number; unidade: string
  preco: Micro; precoCasas: number
  debito: Micro | null; credito: Micro | null; base: Micro | null
  imposto: Imposto; motivo: string; codigoMotivo: string; data: string; referencias: string[]
}
export interface Documento {
  numero: string; atcud: string; estado: string; origem: string; motivoEstado: string; hash: string; hashControlo: string
  data: string; tipo: string; cliente: string; linhas: Linha[]
  iva: Micro; liquido: Micro; bruto: Micro
  /** Campos numéricos que não se conseguiram ler ou vinham negativos. */
  invalidos: { campo: string; valor: string; linha?: string }[]
}
export interface Controlo { registos: number; debito: Micro; credito: Micro }

export interface Destino {
  cabecalho(c: Cabecalho): void
  cliente(c: Cliente): void
  artigo(codigo: string): void
  imposto(i: Imposto): void
  controlo(c: Controlo): void
  documento(d: Documento): void
}
