import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'No fim do mês, alguém compara o extrato do banco com a lista de faturas por receber e por pagar, linha a linha. Quando a referência vem na transferência é rápido. Quando um cliente paga quatro faturas de uma vez, desconta uma nota de crédito ou o banco retira a comissão, começa a procura com a calculadora.',
    'É um trabalho repetido, em que um engano fica escondido até um cliente reclamar de uma fatura que já tinha pago.',
  ],
  solucao: [
    'A ferramenta lê o extrato e as faturas em aberto e propõe correspondências. Cada uma traz um grau de confiança e a razão. As mais seguras confirmam-se de uma vez, as duvidosas veem-se uma a uma e o que sobra resolve-se à mão, com os documentos de valor mais próximo em primeiro lugar.',
    'O saldo contabilístico acompanha cada decisão. A diferença para o extrato aparece sempre dividida: o que falta confirmar, o que falta resolver e o que ainda não passou no banco. O mapa final sai em CSV.',
  ],
  decisoes: [
    { titulo: 'Um só leitor para OFX antigo e novo', texto: 'O OFX 1.x parece XML, mas não fecha as etiquetas dos campos, e um leitor de XML recusa-o. O leitor daqui distingue grupos de campos pelos fechos que existem no ficheiro e serve as duas versões. A codificação declarada é só uma pista, porque há bancos que a indicam mal; a antiga página 850 também é lida.' },
    { titulo: 'O melhor conjunto, e não o melhor par', texto: 'Dar a cada movimento a fatura mais parecida pode deixar outro sem nenhuma. Os pontos por valor, nome, NIF e data entram num algoritmo húngaro, que escolhe a combinação com mais pontos no total. Um teste mostra um caso em que a escolha par a par falha, e outro compara mil casos com a procura exaustiva.' },
    { titulo: 'Somas de várias faturas, com travão', texto: 'Procurar que faturas somam um valor cresce de forma explosiva: 40 faturas dão mais de um bilião de combinações. A procura só considera documentos da mesma entidade, corta os ramos sem saída e para ao fim de um número fixo de passos. Se houver mais do que uma solução, a confiança desce e o ecrã diz quantas são.' },
    { titulo: 'Dinheiro em cêntimos inteiros', texto: 'Os valores nunca passam por números decimais, que perdem cêntimos nas somas. Cada correspondência obedece a uma regra verificada nos testes: a soma dos movimentos é igual à soma das faturas mais a diferença explicada.' },
    { titulo: 'Confiança que se pode cumprir', texto: 'Uma coincidência só de valor e data nunca passa de confiança baixa, por muito que bata certo. No exemplo há um cheque com o valor de uma fatura que não paga, posto lá para o provar. Os testes exigem que nenhuma sugestão de confiança alta esteja errada nesse exemplo.' },
  ],
  limites: [
    'O exemplo foi construído para ter casos difíceis, mas é fictício. Os textos variam de banco para banco, e a percentagem de acertos com extratos reais teria de ser medida com eles.',
    'O trabalho não fica guardado ao fechar a página. Em uso real, faltaria guardar as decisões numa base de dados, com registo de quem confirmou, e aprender com as correções para reconhecer clientes que pagam em nome de outra pessoa.',
    'Trata uma conta e uma moeda de cada vez, até 5000 movimentos e 10 000 faturas. Não lança nada no programa de contabilidade: o resultado é o mapa em CSV.',
  ],
  tecnologias: ['TypeScript', 'React', 'Web Workers', 'OFX', 'Algoritmo húngaro', 'Vitest', 'Playwright'],
  dados: 'O banco, as empresas, os NIF e os movimentos do exemplo são fictícios e gerados por código.',
}
