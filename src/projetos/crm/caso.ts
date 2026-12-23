import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Um grupo com várias empresas acaba muitas vezes com um programa de clientes para cada uma, ou com uma folha partilhada onde toda a gente vê tudo. No primeiro caso paga-se e mantém-se o mesmo sistema três vezes. No segundo, basta um filtro esquecido para um comercial abrir a carteira de clientes de outra empresa.',
    'Enquanto isso, a direção pergunta quanto se vai faturar este mês e a resposta vem de memória, porque o valor das propostas, a probabilidade e a data de fecho estão em sítios diferentes.',
  ],
  solucao: [
    'Todas as empresas usam a mesma base de dados, mas cada pessoa só vê o que o seu perfil permite: o comercial vê os seus negócios, o chefe de vendas vê a equipa e a direção vê a empresa e decide as condições comerciais. A troca de utilizador no topo mostra essa diferença na hora.',
    'O dia a dia faz-se no funil: mover negócios, registar chamadas, justificar as perdas. A previsão do mês sai desses mesmos dados e cada alteração fica registada com autor e hora.',
    'O separador Segurança tenta furar o isolamento à frente de quem está a ver, com consultas verdadeiras, e mostra a resposta da base de dados.',
  ],
  decisoes: [
    { titulo: 'O isolamento vive na base de dados', texto: 'Cada tabela tem políticas de segurança por linha do PostgreSQL. Se um ecrã se esquecer do filtro por empresa, a consulta devolve na mesma só as linhas permitidas. O programa trabalha com um papel que não é dono das tabelas, e as políticas aplicam-se até ao dono.' },
    { titulo: 'Identidade válida só durante a transação', texto: 'A empresa e o utilizador são definidos no início de cada transação e desaparecem no fim, para uma ligação reutilizada nunca herdar a identidade do pedido anterior. O perfil é lido da tabela de utilizadores e não vem do programa.' },
    { titulo: 'Chaves compostas entre tabelas', texto: 'A verificação de chaves estrangeiras não passa pelas políticas de segurança. Por isso todas as chaves começam pela empresa: um negócio não pode apontar para o cliente de outra, mesmo que se saiba o número dele.' },
    { titulo: 'Os testes percorrem o catálogo', texto: 'O teste de acesso cruzado pergunta ao PostgreSQL que tabelas existem e tenta ler, alterar, apagar e escrever em cada uma, com cada utilizador. Uma tabela nova sem políticas faz falhar os testes sem ninguém ter de se lembrar dela.' },
    { titulo: 'PostgreSQL a correr no navegador', texto: 'A demonstração usa o PGlite, o PostgreSQL compilado para WebAssembly, com as mesmas migrações em SQL que correriam num servidor. Fica guardado neste navegador e corre fora da página, para não prender o ecrã.' },
  ],
  limites: [
    'Aqui não há entrada com palavra-passe: escolhe-se a pessoa numa lista. Num sistema real, o servidor define a identidade depois da autenticação e ninguém envia SQL a partir do navegador. Quem pudesse escolher ao mesmo tempo a empresa e o utilizador da sessão faria passar-se por essa pessoa, e é por isso que essa escolha tem de ficar no servidor.',
    'Como a base está no computador de quem a usa, o administrador é sempre essa pessoa. As políticas são reais, mas a proteção completa só existe com a base num servidor.',
    'Falta o que uma empresa pediria a seguir: importar clientes, ligar ao correio eletrónico e apagar dados pessoais a pedido.',
  ],
  tecnologias: ['PostgreSQL com segurança por linha', 'PGlite', 'SQL', 'TypeScript', 'React', 'Web Workers', 'IndexedDB', 'Vitest', 'Playwright'],
  dados: 'As três empresas, as pessoas e os clientes são fictícios. O que escrever fica guardado apenas neste navegador.',
}
