import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Fazer a escala de uma loja ou de uma receção demora horas todas as semanas. Há contratos de 40, 30 e 20 horas, férias, pessoas que não podem fechar, turnos que precisam de um responsável e regras de descanso que não se podem falhar. Uma troca à quinta-feira pode estragar o domingo.',
    'Quando falta gente, a folha de cálculo não avisa. O problema aparece no dia, com o turno a descoberto ou com alguém a descansar menos do que a lei exige.',
  ],
  solucao: [
    'A ferramenta recebe a equipa, a necessidade de cada turno e as regras, e calcula a semana inteira. As regras de descanso nunca são quebradas. Preferências, fins de semana e fechos têm pontos de penalização, e vê-se quantos pontos custa cada desvio e a quem.',
    'Pode trocar um turno à mão: antes de escolher, cada opção mostra se cumpre as regras e o que muda na cobertura. O turno escolhido fica fixo e a otimização refaz o resto à volta dele.',
    'Se a equipa não chega, a resposta não é "impossível". A ferramenta preenche o máximo, diz que falta, por exemplo, um responsável no fecho de sábado, e explica porque é que cada pessoa com essa função não pode ir.',
  ],
  decisoes: [
    { titulo: 'Modelo inteiro misto resolvido no navegador', texto: 'A escala é um problema com cerca de 270 decisões de sim ou não e mais de mil restrições. É resolvido pelo HiGHS, compilado para WebAssembly, num Web Worker, por isso o ecrã nunca bloqueia e os dados da equipa não saem do computador. O ficheiro do motor é servido por este site.' },
    { titulo: 'Duas fases em vez de um único objetivo', texto: 'Primeiro procura-se o menor número de lugares vazios que as regras permitem. Só depois, sem aumentar esse número, se reduzem as penalizações. Há sempre uma resposta útil, e nenhuma preferência deixa um turno a descoberto.' },
    { titulo: 'O verificador não conhece o modelo', texto: 'As regras são confirmadas por outro código, que calcula os descansos a partir das horas de entrada e saída. Os testes passam todas as soluções do otimizador por esse verificador e comparam casos pequenos com a pesquisa de todas as combinações.' },
    { titulo: 'Regras gerais do Código do Trabalho', texto: 'Descanso de 11 horas entre dias (artigo 214.º), um dia de descanso por semana (artigo 232.º) ligado às 11 horas diárias, o que dá 35 horas seguidas (artigo 233.º), mudança de turno só depois do descanso semanal (artigo 221.º, n.º 4), 40 horas semanais (artigo 203.º) e, com trabalho suplementar, 48 (artigo 211.º, aqui aplicadas a cada semana e não à média). O trabalho no dia extra é pago com mais 50% (artigo 268.º). Os contratos coletivos podem prever regras diferentes.' },
    { titulo: 'Prova de que não há melhor', texto: 'Quando o cálculo termina, o resultado é ótimo para os pontos definidos, não apenas bom. Se for parado antes, a mensagem diz que falta essa prova.' },
  ],
  limites: [
    'Planeia uma semana de cada vez. Conhece o domingo e os dias seguidos da semana anterior, mas não equilibra fins de semana e fechos ao longo do mês, nem controla os limites anuais de trabalho suplementar.',
    'Qualquer dia de folga conta para mudar de turno; a lei fala do dia de descanso semanal, e a empresa pode querer uma leitura mais estrita. Feriados, trabalho noturno, isenção de horário e regras de contratos coletivos não estão incluídos. O custo não inclui os encargos da empresa com a Segurança Social.',
    'As alterações perdem-se ao fechar a página. Para uso real faltariam contas de utilizador, uma base de dados, histórico por pessoa e validação por quem conhece o contrato coletivo aplicável.',
  ],
  tecnologias: ['TypeScript', 'React', 'HiGHS em WebAssembly', 'Web Workers', 'Vitest', 'Playwright'],
  dados: 'Equipa, retribuições e necessidades fictícias. O cálculo é feito no seu navegador e nada é enviado.',
}
