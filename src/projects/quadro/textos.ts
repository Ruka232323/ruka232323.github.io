import type { Coluna, Prioridade } from '../../lib/api'
import type { Txt } from '../../lib/i18n'

export const nomeColuna: Record<Coluna, Txt> = {
  afazer: { pt: 'A fazer', en: 'To do' },
  fazendo: { pt: 'Fazendo', en: 'Doing' },
  feito: { pt: 'Feito', en: 'Done' },
}
export const nomePrioridade: Record<Prioridade, Txt> = {
  baixa: { pt: 'Baixa', en: 'Low' },
  media: { pt: 'Média', en: 'Medium' },
  alta: { pt: 'Alta', en: 'High' },
}
