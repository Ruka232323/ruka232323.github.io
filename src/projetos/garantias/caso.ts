import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Quando uma oficina repara uma mota em garantia, adianta as peças e as horas e só recupera o dinheiro se a marca aceitar o pedido. Basta uma revisão fora do plano, uma fotografia em falta ou uma submissão tardia para o pedido voltar para trás.',
    'Com os pedidos em folhas de cálculo e correio eletrónico, ninguém sabe ao certo quanto está por receber, o que vence esta semana e porque foi recusado o último.',
  ],
  solucao: [
    'A oficina regista o veículo, a avaria, as peças e as fotografias, e vê logo quanto está coberto e porquê. Cada regra aparece com o resultado e a explicação, antes de o pedido seguir.',
    'O pedido passa depois por estados com responsáveis e prazos em dias úteis. A marca pode aceitar a proposta das regras ou alterá-la com justificação. No fim, o processo completo sai em PDF e a lista em CSV.',
  ],
  decisoes: [
    { titulo: 'Regras escritas como dados', texto: 'As condições de garantia são uma lista de factos, comparações e efeitos, interpretada por um motor pequeno. Mudar um prazo não obriga a mexer no motor, e a explicação mostrada sai da mesma regra que decidiu.' },
    { titulo: 'Versões das condições', texto: 'Cada pedido usa a versão em vigor no dia em que a mota entrou na oficina. Uma alteração de política não muda decisões antigas.' },
    { titulo: 'Dispensas explícitas', texto: 'Uma campanha de recolha não apaga as outras regras: dispensa-as, e o ecrã mostra quais foram dispensadas e por que motivo.' },
    { titulo: 'Número de quadro verificado só quando faz sentido', texto: 'O nono carácter é algarismo de controlo obrigatório em veículos da América do Norte e da China, mas não na Europa. Rejeitar todos os que não conferem recusaria quadros europeus válidos.' },
    { titulo: 'Dias úteis portugueses calculados', texto: 'A Sexta-feira Santa, a Páscoa e o Corpo de Deus são calculados para cada ano, sem uma lista que alguém tenha de atualizar.' },
  ],
  limites: [
    'As condições de garantia são inventadas e não substituem a garantia legal. Os feriados municipais não contam.',
    'Os dados ficam só neste navegador. Para uso real faltariam contas de utilizador, uma base de dados comum às oficinas e à marca, e o registo de quem fez cada ação garantido pelo servidor.',
    'O PDF usa a letra incluída no formato, que cobre o português mas não outros alfabetos.',
  ],
  tecnologias: ['React', 'TypeScript', 'pdf-lib', 'Vitest', 'Playwright'],
  dados: 'A marca, os modelos, as oficinas, as pessoas e os 60 pedidos são fictícios. As datas são relativas ao dia de hoje. O que criar fica guardado apenas neste navegador.',
}
