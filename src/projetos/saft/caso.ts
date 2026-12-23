import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Todos os meses, muitas empresas em Portugal entregam à Autoridade Tributária um ficheiro SAF-T com as faturas emitidas. O ficheiro sai do programa de faturação e quase ninguém o abre: tem milhares de linhas de XML.',
    'Os erros aparecem depois, em cartas e correções. Um NIF trocado, uma taxa dos Açores que ficou antiga ou um número em falta numa série são fáceis de resolver antes da entrega, e difíceis meses mais tarde.',
  ],
  solucao: [
    'A ferramenta lê o ficheiro e aplica 32 regras. Cada ocorrência diz que documento e que linha estão em causa, o valor esperado, o encontrado, o que isso significa e como se corrige.',
    'Há ainda um mapa do IVA por taxa e mês, calculado a partir das linhas, para comparar com a declaração, e um resumo das séries com os números em falta. O relatório sai em CSV.',
  ],
  decisoes: [
    { titulo: 'Leitura em fluxo, sem carregar o ficheiro', texto: 'O ficheiro é lido aos bocados com File.stream e interpretado com saxes, um leitor de XML por eventos, dentro de um Web Worker. Só o documento em curso está em memória, além de índices pequenos de clientes, artigos e números de série. Medido no Edge, num computador pessoal, com ficheiros gerados: 55 MB e 20 322 documentos em cerca de 4 segundos, com um máximo de 4 MB de memória JavaScript observado no Worker. Com 110 MB foram 7 segundos e 7 MB.' },
    { titulo: 'Regras tiradas dos textos oficiais', texto: 'Fontes consultadas em info.portaldasfinancas.gov.pt: estrutura de dados da Portaria 302/2016 e esquema XSD 1.04_01, perguntas frequentes sobre SAF-T, Portaria 195/2020 (ATCUD), Ofício Circulado 25045/2024 (taxas das regiões autónomas) e tabela de motivos de isenção, versão 4.0, de junho de 2026. A ordem das datas segue o Despacho 8632/2014. Cada regra mostra a sua fonte no separador Regras verificadas.' },
    { titulo: 'Taxas com data de início', texto: 'A taxa certa depende da região e do dia. Os Açores passaram de 18% para 16% a 1 de julho de 2021, e a taxa reduzida da Madeira de 5% para 4% a 1 de outubro de 2024. Uma nota de crédito pode usar a taxa antiga, porque corrige uma fatura desse tempo.' },
    { titulo: 'Culpar o documento certo', texto: 'Uma única data errada para a frente faz parecer que todos os documentos seguintes estão fora de ordem. A regra procura a maior sequência de datas que está bem e aponta só o que fica de fora. Nos totais, se a diferença for exatamente o valor dos anulados, é isso que se diz.' },
    { titulo: 'Exemplo com erros conhecidos', texto: 'O ficheiro de exemplo é gerado com 39 falhas em sítios escolhidos. Os testes exigem que a auditoria encontre exatamente essas e nenhuma a mais, e que não aponte nada no exemplo sem erros.' },
  ],
  limites: [
    'Não substitui a validação oficial. Antes de entregar, use o validador e os serviços da Autoridade Tributária.',
    'A assinatura digital de cada documento só é verificada na forma. Para confirmar que é autêntica é preciso a chave pública do programa de faturação, que não vem no ficheiro.',
    'Examina os documentos de venda. Os documentos de transporte, os recibos e a contabilidade são saltados, e o ecrã diz quais foram. O motivo de isenção é comparado com a tabela, mas a ferramenta não sabe se é o motivo certo para aquela venda.',
    'As taxas de IVA começam em julho de 2015. As das regiões autónomas vêm do ofício de 2024 e não foram confirmadas nos orçamentos regionais de 2026. Se a lei mudar, a tabela tem de ser atualizada.',
  ],
  tecnologias: ['TypeScript', 'React', 'saxes', 'Web Workers', 'Streams', 'Vitest', 'Playwright'],
  dados: 'A empresa, os clientes, os NIF e as faturas do exemplo são fictícios e gerados por código.',
}
