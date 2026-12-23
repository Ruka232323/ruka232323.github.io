import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Uma empresa com carrinhas próprias tem de decidir todas as manhãs que carrinha leva cada encomenda e por que ordem. Cada cliente recebe a certas horas, cada carrinha leva um peso máximo e cada motorista tem um horário. Com 45 entregas, as combinações são demasiadas para comparar à mão.',
    'Quando a ordem é a de chegada das encomendas, fazem-se quilómetros a mais e chega-se a portas fechadas. E quando não cabe tudo, só se descobre a meio da tarde.',
  ],
  solucao: [
    'A ferramenta distribui as entregas pelas carrinhas e escolhe a ordem de cada uma, com a hora prevista de chegada e a folga até ao limite do cliente. Compara sempre o resultado com a ordem original e com a regra simples de ir à entrega mais próxima.',
    'Cada entrega pode passar para outra carrinha à mão. Antes de confirmar, vê-se quantos quilómetros, minutos e euros muda em cada opção, e que regra deixaria de ser cumprida. O que não cabe fica numa lista, com o motivo.',
    'No fim, imprime-se uma folha por motorista ou exporta-se o plano em CSV. As entregas da empresa entram também por CSV, lido no próprio navegador.',
  ],
  decisoes: [
    { titulo: 'Otimizador escrito de raiz', texto: 'O problema chama-se CVRPTW: rotas com capacidade e janelas horárias. O plano inicial insere primeiro a entrega que mais perde se ficar para depois. A seguir, o algoritmo retira grupos de entregas e volta a colocá-los milhares de vezes, aceitando alguns passos piores no início, e afina cada novo melhor plano com 2-opt, Or-opt e trocas entre rotas.' },
    { titulo: 'Resultado repetível', texto: 'O acaso vem de um gerador com semente fixa: os mesmos dados dão sempre o mesmo plano, o que permite testar e explicar o resultado. O cálculo corre num Web Worker, mostra o progresso e pode ser parado em qualquer momento sem perder o melhor plano.' },
    { titulo: 'Testado contra o ótimo', texto: 'Em 60 problemas pequenos, os testes calculam todas as combinações possíveis e exigem o mesmo custo. Foi assim que apareceram dois erros: um na forma de inserir entregas e outro na regra da pausa. Os planos grandes passam por um verificador que refaz as contas a partir das coordenadas.' },
    { titulo: 'Distâncias estimadas, e dito no ecrã', texto: 'Calcular percursos por estrada exigiria um serviço externo, com custos e com os endereços dos clientes a sair da empresa. Aqui usa-se a linha reta mais 30% e três velocidades conforme a distância. Serve para comparar planos; não serve para dar indicações ao motorista.' },
    { titulo: 'O mapa é um complemento', texto: 'O MapLibre desenha as rotas sobre o mapa do OpenFreeMap, com dados do OpenStreetMap, sem chave nem registo. Se o mapa falhar, a lista tem os mesmos dados e todas as ações continuam disponíveis.' },
  ],
  limites: [
    'As distâncias e os tempos não conhecem estradas, portagens nem trânsito: numa zona de serra o erro pode ser grande. Para uso real, a matriz de distâncias viria de um motor de rotas instalado pela empresa, sem mudar o otimizador.',
    'Em casos com muitas entregas não há prova de que o plano seja o melhor possível, só de que cumpre as regras. Cada carrinha faz uma única volta por dia, e a pausa é marcada antes de completar cinco horas de trabalho seguidas, sem escolher a hora mais cómoda.',
    'O OpenFreeMap é um serviço gratuito sem garantia de disponibilidade. As alterações perdem-se ao fechar a página.',
  ],
  tecnologias: ['TypeScript', 'React', 'MapLibre GL', 'OpenFreeMap e OpenStreetMap', 'Web Workers', 'Vitest', 'Playwright'],
  dados: 'Destinatários, encomendas e custos fictícios em localidades reais da região Centro, com coordenadas aproximadas do OpenStreetMap. Não há moradas de pessoas.',
}
