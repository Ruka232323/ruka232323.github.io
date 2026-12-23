import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'A lista de clientes passou por vários programas e várias pessoas. Há nomes em maiúsculas, telefones escritos de cinco maneiras, datas que o Excel não reconhece como datas e o mesmo cliente em duas ou três linhas.',
    'Limpar isto à mão ocupa horas, e no fim ninguém sabe dizer o que foi mudado. Quando a lista serve para faturar ou enviar cartas, os erros chegam ao cliente.',
  ],
  solucao: [
    'A ferramenta lê o ficheiro, reconhece o que cada coluna contém e aplica regras que se podem ligar, desligar ou desfazer célula a célula, sempre com o antes e o depois à vista. O que não tem correção segura fica assinalado para uma pessoa resolver.',
    'Os possíveis duplicados aparecem lado a lado, com a explicação da semelhança em cada campo. A pessoa decide se junta e que valor fica.',
    'O Excel final traz os dados limpos, o registo de todas as alterações e as linhas rejeitadas com o motivo.',
  ],
  decisoes: [
    { titulo: 'Tudo é recalculado do original', texto: 'As regras não alteram os dados guardados: o resultado é sempre calculado a partir do ficheiro de origem e da lista de decisões. Desfazer é retirar uma decisão, sem histórico para gerir, e o registo de alterações não pode ficar incompleto.' },
    { titulo: 'Comparar só o que pode ser igual', texto: 'Comparar 1200 fichas todas entre si daria 719 400 comparações. As fichas são agrupadas por chaves (NIF, telefone, e-mail, som do nome) e só se comparam dentro de cada grupo, o que baixa o número para poucas centenas.' },
    { titulo: 'Pontuação que se explica', texto: 'Cada campo dá pontos a favor ou contra: Jaro-Winkler e uma chave fonética para português no nome, gralhas de um algarismo no NIF. Dois NIF válidos e diferentes nunca ficam no mesmo grupo.' },
    { titulo: 'Medido com verdade conhecida', texto: 'Os dados de exemplo são gerados com duplicados identificados. Em cinco conjuntos de 1200 linhas, os testes encontram 97% a 100% dos pares repetidos, e entre 98% e 100% dos pares propostos estão certos.' },
    { titulo: 'O ficheiro criado é aberto de novo', texto: 'Antes de descarregar, o Excel é lido outra vez e as contagens das três folhas são confirmadas. O trabalho corre num Web Worker, para o ecrã não bloquear.' },
  ],
  limites: [
    'Lê .xlsx e texto separado (.csv), até 10 MB e 20 000 linhas. Fórmulas são lidas pelo último resultado guardado, e a formatação do ficheiro de origem não é mantida.',
    'O NIF é validado pelo algarismo de controlo, o que não garante que exista. As localidades são comparadas com uma lista de concelhos, não com todas as localidades do país. Os pesos dos duplicados foram afinados com dados fictícios e deveriam ser revistos com listas reais.',
  ],
  tecnologias: ['ExcelJS', 'Web Workers', 'React', 'TypeScript', 'Vitest', 'Playwright'],
  dados: 'As pessoas, empresas e contactos do exemplo são fictícios. O ficheiro que abrir é tratado só no seu navegador.',
}
