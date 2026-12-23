import type { Coluna, Idioma, Prioridade, Tarefa } from './esquemas'
import { PASSO } from './tarefas'

type Linha = [Coluna, Prioridade, Record<Idioma, [titulo: string, descricao: string]>]
const linhas: Linha[] = [
  ['afazer', 'alta', { pt: ['Experimente me arrastar', 'Pela alça à esquerda, com mouse ou dedo. No teclado: Enter na alça e depois as setas.'], en: ['Try dragging me', 'Use the handle on the left, with mouse or finger. On the keyboard: Enter on the handle, then the arrows.'] }],
  ['afazer', 'media', { pt: ['Abrir o Quadro em duas abas', 'O que muda em uma aparece na outra, e nenhuma grava por cima da outra sem avisar.'], en: ['Open the Board in two tabs', 'What changes in one shows up in the other, and neither overwrites the other without a warning.'] }],
  ['afazer', 'baixa', { pt: ['Desligar a internet e recarregar', 'Depois da primeira visita, a página e a API continuam funcionando.'], en: ['Go offline and reload', 'After the first visit, the page and the API keep working.'] }],
  ['fazendo', 'media', { pt: ['Chamar esta API pelo console', 'O projeto API do portfólio lista as rotas e mostra as respostas de verdade.'], en: ['Call this API from the console', 'The Portfolio API project lists every route and shows real responses.'] }],
  ['fazendo', 'baixa', { pt: ['Excluir uma tarefa e desfazer', ''], en: ['Delete a task and undo it', ''] }],
  ['feito', 'alta', { pt: ['Rodar a API em Node e no navegador', 'O mesmo código, com armazenamento diferente em cada lugar.'], en: ['Run the API on Node and in the browser', 'The same code, with different storage in each place.'] }],
  ['feito', 'media', { pt: ['Validar tudo o que entra', ''], en: ['Validate everything that comes in', ''] }],
]

/** Ids novos a cada vez: uma aba antiga recebe 404 em vez de gravar sobre dados repostos. */
export function exemplos(idioma: Idioma): Tarefa[] {
  const agora = new Date().toISOString()
  return linhas.map(([coluna, prioridade, textos], i) => ({
    id: crypto.randomUUID(), titulo: textos[idioma][0], descricao: textos[idioma][1], coluna,
    ordem: (i + 1) * PASSO, prioridade, criadaEm: agora, atualizadaEm: agora, versao: 1,
  }))
}
