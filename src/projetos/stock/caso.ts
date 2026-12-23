import type { Caso } from '../../comum/Pagina'

export const caso: Caso = {
  problema: [
    'Encomendar cedo demais prende dinheiro na prateleira; encomendar tarde perde vendas. Com dezenas de artigos, prazos diferentes e épocas altas, a decisão acaba feita de memória ou pela média do último mês.',
    'A média engana: não vê que os aquecedores vão disparar em novembro, conta uma promoção como procura normal e não diz quanto pode falhar.',
  ],
  solucao: [
    'A ferramenta testa vários métodos de previsão em cada artigo e fica com o que errou menos no passado. A partir dos erros que esse método cometeu, calcula a reserva, o ponto de encomenda e a quantidade.',
    'A lista abre pelo que é urgente e explica cada sugestão em duas frases. O nível de serviço e o prazo mudam o resultado no momento. No fim sai uma proposta por fornecedor, com mínimos e múltiplos respeitados.',
  ],
  decisoes: [
    { titulo: 'Validação sem ver o futuro', texto: 'Cada artigo passa por até 40 ensaios em datas diferentes, sempre só com as vendas anteriores. Os parâmetros são reajustados em cada ensaio, e as semanas que escolhem o modelo não são as que o põem à prova.' },
    { titulo: 'Comparação com o método mais simples', texto: 'O erro é medido face a repetir o ano anterior. Quando nenhum modelo ganha, o ecrã diz isso e usa o método simples.' },
    { titulo: 'Reserva a partir de erros reais', texto: 'O stock de segurança não assume uma curva normal: usa a distribuição dos erros acumulados durante o prazo do fornecedor. Os erros são ajustados ao volume, para uma falha no pico do verão não inflacionar a reserva de inverno.' },
    { titulo: 'Simulação que confere a conta', texto: 'Um ano de vendas é repetido 600 vezes com semente fixa, para comparar o serviço obtido com o pedido e medir o dinheiro parado. Quando não bate certo, a diferença é mostrada.' },
    { titulo: 'Cálculo fora do ecrã', texto: 'Os ajustes correm num Web Worker, um artigo de cada vez. Mudar o nível de serviço não volta a treinar modelos: reaproveita os erros já guardados.' },
  ],
  limites: [
    'Com três anos de vendas, só há dois ou três exemplos de cada época. Nos artigos muito sazonais, a dimensão do pico continua incerta e o intervalo mostra isso.',
    'Prazos de entrega são tratados como certos; um fornecedor irregular exigiria mais reserva. Não há relação entre artigos que se substituem.',
    'A simulação sorteia os mesmos erros usados no cálculo. Confirma as contas, não garante que o futuro se comporte como o passado.',
    'O custo de cada encomenda (12 €) e o custo anual do stock (20%) são valores assumidos. As alterações não ficam guardadas ao sair da página.',
  ],
  tecnologias: ['React', 'TypeScript', 'Web Workers', 'Observable Plot', 'Vitest', 'Playwright'],
  dados: 'Os 40 artigos, as vendas, os custos e os fornecedores são fictícios. As datas são relativas ao dia de hoje. Os ficheiros que abrir são lidos no navegador e não são enviados.',
}
