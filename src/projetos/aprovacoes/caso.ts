import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Em muitas empresas, um pedido de compra anda por correio eletrónico. Ninguém sabe ao certo em que mãos está, quem está de férias bloqueia tudo durante duas semanas e, quando alguém pergunta quem autorizou, procura-se numa conversa com trinta respostas.',
    'As regras também existem, mas na cabeça das pessoas: a partir de que valor a administração tem de aprovar, quem substitui quem, o que acontece quando não há resposta.',
  ],
  solucao: [
    'As regras passam a ser um desenho que a própria empresa altera: quem aprova, a partir de que valor, em quantos dias e quem substitui. Antes de publicar, a ferramenta verifica se há caminhos sem saída, círculos ou pedidos que ficariam sem ninguém para decidir, e permite testar o percurso com um pedido inventado.',
    'Cada pedido mostra onde está e com quem. Se a pessoa está ausente, a decisão passa para quem ficou no seu lugar. Se o prazo acaba, sobe para o superior. Ninguém decide o que pediu.',
    'O relógio simulado deixa ver em segundos o que na vida real demoraria dias: avance até ao próximo prazo e veja as decisões mudar de mãos.',
  ],
  decisoes: [
    { titulo: 'O registo é a fonte da verdade', texto: 'Um pedido é guardado como uma lista de acontecimentos que só cresce, e o estado é calculado a partir dela. A linha de tempo que se vê no ecrã não é uma cópia: é o próprio pedido.' },
    { titulo: 'Cada pedido fica preso à versão do fluxo', texto: 'Publicar um desenho cria uma versão nova e guarda as antigas. Mudar o limite de valor hoje não altera as regras de um pedido submetido ontem.' },
    { titulo: 'O tempo é um dado de entrada', texto: 'O motor não consulta o relógio do computador. Recebe a data e trata cada prazo no momento em que venceu, por isso avançar um mês de uma vez dá o mesmo registo que avançar hora a hora. Um teste confirma-o. Os prazos contam dias úteis e feriados nacionais.' },
    { titulo: 'Verificação por caminhos', texto: 'Além de procurar ciclos e passos soltos, a verificação percorre os caminhos com os intervalos de valor já garantidos pelas condições anteriores. Assim deteta um ramo que nunca pode acontecer, por exemplo "acima de 500" depois de já se saber que é acima de 1000.' },
    { titulo: 'Lista além do desenho', texto: 'Arrastar caixas não serve num telemóvel nem para quem usa só o teclado. A vista Lista altera exatamente o mesmo desenho com campos normais. O desenho usa React Flow e só é carregado quando é preciso.' },
  ],
  limites: [
    'Tudo corre e fica guardado neste navegador. Para uso real, o motor teria de correr num servidor, com entrada autenticada: aqui qualquer pessoa pode escolher em nome de quem está a decidir.',
    'As aprovações em paralelo são um único passo com várias pessoas. Não é possível abrir dois ramos com passos diferentes e voltar a juntá-los.',
    'Os avisos ficam no registo, mas não são enviados por correio eletrónico. Os feriados municipais não são considerados.',
  ],
  tecnologias: ['React Flow', 'TypeScript', 'React', 'Registo de acontecimentos e máquina de estados', 'Vitest', 'Playwright'],
  dados: 'As pessoas e os pedidos são fictícios. O que alterar fica guardado apenas neste navegador.',
}
