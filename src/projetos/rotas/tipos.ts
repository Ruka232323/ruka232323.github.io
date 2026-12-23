/** Tempos em minutos desde a meia-noite, distâncias em quilómetros, pesos em quilogramas. */
export interface Entrega {
  id: string
  destinatario: string
  localidade: string
  lat: number
  lng: number
  peso: number
  descarga: number
  /** A descarga tem de começar entre estas duas horas. */
  abre: number
  fecha: number
}
export interface Carrinha { nome: string; capacidade: number; inicio: number; fim: number }
export interface Parametros {
  custoKm: number
  custoHora: number
  /** Quanto a estrada é mais longa do que a linha reta. */
  fatorEstrada: number
  /** Pausa do motorista e tempo máximo de trabalho antes dela (artigo 213.º do Código do Trabalho). */
  pausa: number
  maxSeguido: number
}
export interface Problema {
  armazem: { nome: string; lat: number; lng: number }
  entregas: Entrega[]
  carrinhas: Carrinha[]
  parametros: Parametros
  /** Entregas presas a uma carrinha, por identificador. */
  fixas: Record<string, number>
}
/** Uma lista de índices de entregas por carrinha, pela ordem de visita. */
export type Rotas = number[][]

export const horas = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`
/** 135 passa a "2 h 15"; 40 passa a "40 min". */
export const duracao = (m: number) => { const t = Math.round(Math.abs(m)), h = Math.floor(t / 60); return h ? `${h}\u00a0h${t % 60 ? `\u00a0${String(t % 60).padStart(2, '0')}` : ''}` : `${t}\u00a0min` }
