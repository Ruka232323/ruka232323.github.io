import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Uma rede de lojas fecha o mês com um relatório que diz quanto vendeu. Quando o número desce, começa o trabalho a sério: filtrar folhas de cálculo loja a loja, artigo a artigo, para perceber se faltou stock, se alguém saiu ou se foram os descontos.',
    'Com centenas de milhares de linhas, a folha de cálculo fica lenta e cada pessoa chega a uma conta diferente.',
  ],
  solucao: [
    'O painel compara qualquer período com o mesmo período do ano anterior. Clicar numa loja, categoria, produto, vendedor ou mês filtra tudo o resto, e o endereço da página guarda a análise para a partilhar.',
    'A lista "A investigar" aponta os desvios maiores. O separador da variação divide a diferença em volume, mix, preço e desconto, com uma soma que bate certo ao cêntimo, e mostra que lojas e produtos mais pesaram.',
    'Quem quiser outra resposta monta uma tabela dinâmica e exporta-a, ou escreve a própria consulta em SQL.',
  ],
  decisoes: [
    { titulo: 'Base de dados analítica no navegador', texto: 'O DuckDB corre em WebAssembly num processo à parte. As 505 mil linhas são consultadas localmente, sem servidor nem custos, e a página não bloqueia. O preço é uma transferência de cerca de 8 MB na primeira visita, com progresso à vista.' },
    { titulo: 'Modelo em estrela', texto: 'Uma tabela de vendas e quatro de contexto (lojas, produtos, vendedores e calendário). As consultas ficam curtas e um nome corrigido muda num só sítio.' },
    { titulo: 'Decomposição que fecha', texto: 'Os efeitos são calculados por par de loja e produto e somados. O arredondamento é repartido pelo maior resto, para que as parcelas somem exatamente a diferença. Os testes confirmam-no com os dados da demonstração e com centenas de conjuntos ao acaso.' },
    { titulo: 'Totais calculados pelo motor', texto: 'Na tabela dinâmica, a margem percentual do total não é a média das linhas. O CUBE do SQL calcula cada total a partir das vendas.' },
    { titulo: 'Editor SQL só de leitura', texto: 'A consulta é validada, metida dentro de um SELECT e executada numa transação só de leitura, com o acesso a ficheiros e à rede desligado, limite de linhas e botão para parar.' },
  ],
  limites: [
    'O período tem no máximo 12 meses, para não se sobrepor ao homólogo. Os limiares da lista "A investigar" são fixos e iguais para todas as lojas.',
    'Numa empresa, as vendas viriam do sistema de faturação, com carregamento diário, utilizadores e permissões por loja. Acima de alguns milhões de linhas, a base de dados deveria passar para um servidor.',
  ],
  tecnologias: ['DuckDB em WebAssembly', 'SQL', 'React', 'TypeScript', 'SVG', 'Vitest', 'Playwright'],
  dados: 'Lojas, pessoas, produtos e vendas são fictícios, gerados no seu navegador. Incluem de propósito alguns problemas para a análise encontrar.',
}
