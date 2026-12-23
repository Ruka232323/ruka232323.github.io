export type Gravidade = 'erro' | 'aviso'

export interface Regra {
  gravidade: Gravidade
  grupo: 'Totais' | 'IVA' | 'Numeração' | 'Datas' | 'Clientes e artigos' | 'Certificação' | 'Estrutura'
  titulo: string
  /** Para quem não é técnico: o que está errado e porque importa. */
  explicacao: string
  corrigir: string
  /** Onde a regra está escrita. */
  fonte: string
}

const ANEXO = 'Portaria 302/2016, anexo I'
const regra = <T extends Record<string, Regra>>(r: T) => r

export const REGRAS = regra({
  'cab-registos': {
    gravidade: 'erro', grupo: 'Totais', titulo: 'Número de documentos diferente do cabeçalho', fonte: `${ANEXO}, campo 4.1.1`,
    explicacao: 'O ficheiro diz no início quantos documentos traz. A contagem real é outra, por isso faltam documentos ou o ficheiro foi alterado depois de gerado.',
    corrigir: 'Volte a exportar o ficheiro no programa de faturação, sem o editar à mão.',
  },
  'cab-total': {
    gravidade: 'erro', grupo: 'Totais', titulo: 'Total do cabeçalho não bate com os documentos', fonte: `${ANEXO}, campos 4.1.2 e 4.1.3`,
    explicacao: 'O total de controlo tem de ser igual à soma das linhas de todos os documentos, sem contar os anulados e os já faturados noutro documento.',
    corrigir: 'Volte a exportar o ficheiro. Se a diferença se mantiver, peça ao fornecedor do programa que reveja o cálculo do total.',
  },
  'anulados-totais': {
    gravidade: 'erro', grupo: 'Totais', titulo: 'Documentos anulados somados no total', fonte: `${ANEXO}, campos 4.1.2 e 4.1.3`,
    explicacao: 'A diferença no total de controlo é exatamente o valor dos documentos anulados. Eles têm de constar do ficheiro, mas não podem entrar na soma.',
    corrigir: 'Peça ao fornecedor do programa que retire os documentos nos estados A e F do total de controlo.',
  },
  'doc-liquido': {
    gravidade: 'erro', grupo: 'Totais', titulo: 'Total sem IVA diferente da soma das linhas', fonte: `${ANEXO}, campo 4.1.4.20.2`,
    explicacao: 'Somando as linhas do documento não se chega ao total sem imposto que ele declara.',
    corrigir: 'Compare o documento com o original. Pode faltar uma linha ou haver um desconto por refletir.',
  },
  'doc-iva': {
    gravidade: 'erro', grupo: 'IVA', titulo: 'IVA do documento diferente do calculado', fonte: `${ANEXO}, campo 4.1.4.20.1`,
    explicacao: 'Aplicando a taxa de cada linha ao seu valor, o imposto é diferente do que o documento declara. Já se desconta a folga normal dos arredondamentos.',
    corrigir: 'Confirme as taxas das linhas e o imposto do documento original.',
  },
  'doc-bruto': {
    gravidade: 'erro', grupo: 'Totais', titulo: 'Total com IVA não é a soma das parcelas', fonte: `${ANEXO}, campo 4.1.4.20.3`,
    explicacao: 'O total a pagar tem de ser o valor sem imposto mais o imposto. Neste documento a conta não fecha.',
    corrigir: 'Confirme se há uma retenção na fonte descontada neste campo: ela não deve entrar aqui.',
  },
  'linha-valor': {
    gravidade: 'aviso', grupo: 'Totais', titulo: 'Quantidade vezes preço não dá o valor da linha', fonte: `${ANEXO}, campos 4.1.4.19.5 a 4.1.4.19.14`,
    explicacao: 'O preço unitário já deve vir com os descontos. Multiplicado pela quantidade, devia dar o valor da linha.',
    corrigir: 'Verifique se o desconto foi aplicado ao valor da linha, mas não ao preço unitário.',
  },
  'iva-taxa': {
    gravidade: 'erro', grupo: 'IVA', titulo: 'Taxa de IVA errada para a região e a data', fonte: 'Código do IVA, artigo 18.º, e Ofício Circulado 25045/2024',
    explicacao: 'A percentagem da linha não é a que vigorava na data, para a região e o tipo de taxa indicados. Continente, Açores e Madeira têm taxas diferentes.',
    corrigir: 'Atualize a tabela de taxas do programa e corrija o documento com uma nota de crédito ou de débito.',
  },
  'isencao-falta': {
    gravidade: 'erro', grupo: 'IVA', titulo: 'Linha sem IVA e sem motivo de isenção', fonte: `${ANEXO}, campos 4.1.4.19.16 e 4.1.4.19.17`,
    explicacao: 'Quando uma linha não tem imposto, é obrigatório dizer porquê: o texto da lei e o código do motivo, os dois.',
    corrigir: 'Preencha o motivo de isenção na ficha do artigo ou do cliente.',
  },
  'isencao-codigo': {
    gravidade: 'aviso', grupo: 'IVA', titulo: 'Código de isenção fora da tabela em vigor', fonte: 'Tabela de códigos de motivo de isenção da AT, versão 4.0',
    explicacao: 'O código existe na linha, mas não consta da tabela atual da Autoridade Tributária. Alguns códigos antigos foram retirados em 2022.',
    corrigir: 'Escolha o código equivalente na tabela atual.',
  },
  'isencao-indevida': {
    gravidade: 'erro', grupo: 'IVA', titulo: 'Motivo de isenção numa linha com IVA', fonte: 'Esquema oficial (XSD) 1.04_01, validação das linhas',
    explicacao: 'A linha cobra imposto e, ao mesmo tempo, indica um motivo para não o cobrar. O validador oficial recusa o ficheiro.',
    corrigir: 'Retire o motivo de isenção ou corrija a taxa.',
  },
  'imposto-tabela': {
    gravidade: 'aviso', grupo: 'IVA', titulo: 'Taxa usada que não está na tabela de impostos', fonte: `${ANEXO}, tabela 2.5`,
    explicacao: 'O ficheiro traz uma lista das taxas usadas nos documentos. Esta combinação aparece nas linhas, mas falta na lista.',
    corrigir: 'Volte a exportar com a tabela de impostos completa.',
  },
  'nif-invalido': {
    gravidade: 'erro', grupo: 'Clientes e artigos', titulo: 'NIF inválido', fonte: `${ANEXO}, campos 1.3 e 2.2.3`,
    explicacao: 'O último algarismo do NIF é calculado a partir dos outros. Aqui não bate certo, por isso há pelo menos um algarismo trocado.',
    corrigir: 'Confirme o NIF com o cliente. Com o NIF errado, a fatura não chega à área dele no e-Fatura.',
  },
  'cliente-inexistente': {
    gravidade: 'erro', grupo: 'Clientes e artigos', titulo: 'Cliente que não está na tabela', fonte: `${ANEXO}, campo 4.1.4.14`,
    explicacao: 'O documento indica um cliente que não existe na lista de clientes do ficheiro.',
    corrigir: 'Volte a exportar com todos os clientes movimentados no período, mesmo os inativos.',
  },
  'artigo-inexistente': {
    gravidade: 'erro', grupo: 'Clientes e artigos', titulo: 'Artigo que não está na tabela', fonte: `${ANEXO}, campo 4.1.4.19.3`,
    explicacao: 'A linha indica um artigo que não existe na lista de produtos e serviços do ficheiro.',
    corrigir: 'Volte a exportar com todos os artigos usados no período, mesmo os descontinuados.',
  },
  'tabela-repetida': {
    gravidade: 'erro', grupo: 'Clientes e artigos', titulo: 'Código repetido numa tabela', fonte: `${ANEXO}, campos 2.2.1 e 2.4.2`,
    explicacao: 'Dois registos da lista de clientes ou de artigos têm o mesmo código, e não se sabe a qual deles os documentos se referem.',
    corrigir: 'Junte os registos repetidos no programa e volte a exportar.',
  },
  'numero-formato': {
    gravidade: 'erro', grupo: 'Numeração', titulo: 'Número de documento com formato errado', fonte: `${ANEXO}, campo 4.1.4.1`,
    explicacao: 'O número deve ter o código do tipo, um espaço, a série, uma barra e o número de ordem, como em FT A2026/15.',
    corrigir: 'Reveja a configuração das séries no programa.',
  },
  'numero-repetido': {
    gravidade: 'erro', grupo: 'Numeração', titulo: 'Número de documento repetido', fonte: `${ANEXO}, campo 4.1.4.1`,
    explicacao: 'Dois documentos têm o mesmo número na mesma série. Cada número só pode ser usado uma vez.',
    corrigir: 'Verifique se o documento foi exportado duas vezes ou se há dois postos a usar a mesma série.',
  },
  'numero-salto': {
    gravidade: 'erro', grupo: 'Numeração', titulo: 'Números em falta na série', fonte: `${ANEXO}, tabela 4.1`,
    explicacao: 'A numeração salta. Todos os documentos têm de constar do ficheiro, incluindo os anulados, para se poder confirmar a sequência.',
    corrigir: 'Procure os documentos em falta no programa. Se foram anulados, têm de sair no ficheiro com o estado A.',
  },
  'serie-tipo': {
    gravidade: 'erro', grupo: 'Numeração', titulo: 'Mesmo código em tipos de documento diferentes', fonte: `${ANEXO}, campo 4.1.4.1`,
    explicacao: 'O código antes da série não pode servir dois tipos de documento, por exemplo faturas e notas de crédito.',
    corrigir: 'Crie uma série própria para cada tipo de documento.',
  },
  'data-periodo': {
    gravidade: 'erro', grupo: 'Datas', titulo: 'Data fora do período do ficheiro', fonte: `${ANEXO}, campos 1.9 e 1.10`,
    explicacao: 'O documento tem uma data anterior ao início ou posterior ao fim do período que o ficheiro declara.',
    corrigir: 'Confirme a data do documento e o período escolhido na exportação.',
  },
  'data-ordem': {
    gravidade: 'aviso', grupo: 'Datas', titulo: 'Data fora de ordem na série', fonte: 'Despacho 8632/2014, pontos 1.6 e 3.2.1',
    explicacao: 'Dentro de uma série, um número maior não devia ter uma data anterior. Documentos integrados ou recuperados ficam de fora desta verificação.',
    corrigir: 'Confirme se a data do computador foi alterada ou se o documento foi emitido com data atrasada.',
  },
  'anulado-zerado': {
    gravidade: 'aviso', grupo: 'Estrutura', titulo: 'Documento anulado exportado a zeros', fonte: 'Perguntas frequentes da AT sobre SAF-T, questão 2798',
    explicacao: 'Um documento anulado deve sair com o conteúdo original. Só muda o estado. Este vem com os valores apagados.',
    corrigir: 'Peça ao fornecedor do programa que exporte os anulados com as linhas e os valores de origem.',
  },
  'sinal': {
    gravidade: 'aviso', grupo: 'Estrutura', titulo: 'Valor no lado errado', fonte: `${ANEXO}, campos 4.1.4.19.13 e 4.1.4.19.14`,
    explicacao: 'As vendas entram a crédito e as notas de crédito a débito. Trocado, o documento aumenta as vendas quando devia diminuí-las, ou o contrário.',
    corrigir: 'Confirme o tipo do documento no original.',
  },
  'nc-referencia': {
    gravidade: 'aviso', grupo: 'Estrutura', titulo: 'Nota de crédito sem fatura de origem', fonte: `${ANEXO}, campo 4.1.4.19.10`,
    explicacao: 'A nota de crédito não diz que fatura corrige.',
    corrigir: 'Indique a fatura de origem ao emitir a nota de crédito.',
  },
  'valor-invalido': {
    gravidade: 'erro', grupo: 'Estrutura', titulo: 'Valor negativo ou ilegível', fonte: `${ANEXO}, ponto 1, alínea l)`,
    explicacao: 'O ficheiro não aceita valores negativos nem texto onde devia estar um número. Uma redução indica-se do lado do débito.',
    corrigir: 'Peça ao fornecedor do programa que exporte o valor sem sinal, do lado certo.',
  },
  'atcud-formato': {
    gravidade: 'erro', grupo: 'Certificação', titulo: 'ATCUD em falta ou mal formado', fonte: 'Portaria 195/2020, artigo 3.º',
    explicacao: 'O código único do documento junta o código que a Autoridade Tributária deu à série, com pelo menos oito caracteres, um hífen e o número do documento.',
    corrigir: 'Comunique a série no Portal das Finanças e registe o código recebido no programa.',
  },
  'atcud-numero': {
    gravidade: 'erro', grupo: 'Certificação', titulo: 'ATCUD com o número de outro documento', fonte: 'Portaria 195/2020, artigo 3.º, n.º 3',
    explicacao: 'O número depois do hífen tem de ser igual ao número do documento depois da barra.',
    corrigir: 'Peça ao fornecedor do programa que reveja a criação do ATCUD.',
  },
  'atcud-serie': {
    gravidade: 'aviso', grupo: 'Certificação', titulo: 'Código de validação partilhado entre séries', fonte: 'Portaria 195/2020, artigos 2.º e 3.º',
    explicacao: 'Cada série recebe o seu próprio código. Aqui o mesmo código aparece em duas séries, ou a mesma série usa dois códigos.',
    corrigir: 'Compare os códigos do programa com os que constam no Portal das Finanças.',
  },
  'hash-formato': {
    gravidade: 'erro', grupo: 'Certificação', titulo: 'Assinatura em falta ou mal formada', fonte: `${ANEXO}, campo 4.1.4.4`,
    explicacao: 'Um programa certificado assina cada documento com um código de 172 caracteres. Aqui o código falta, está cortado ou tem caracteres impossíveis.',
    corrigir: 'Volte a exportar o ficheiro. Se o erro se mantiver, contacte o fornecedor do programa.',
  },
  'hash-controlo': {
    gravidade: 'erro', grupo: 'Certificação', titulo: 'Versão da chave mal preenchida', fonte: `${ANEXO}, campo 4.1.4.5, e esquema oficial (XSD)`,
    explicacao: 'O campo que indica a versão da chave de assinatura não segue nenhum dos formatos aceites.',
    corrigir: 'Contacte o fornecedor do programa.',
  },
  'versao': {
    gravidade: 'aviso', grupo: 'Estrutura', titulo: 'Versão diferente da 1.04_01', fonte: `${ANEXO}, campo 1.1`,
    explicacao: 'As regras aqui aplicadas são as da versão 1.04_01. Noutra versão, alguns resultados podem não fazer sentido.',
    corrigir: 'Exporte na versão 1.04_01, em vigor desde 1 de julho de 2017.',
  },
})

export type IdRegra = keyof typeof REGRAS
export const IDS_REGRA = Object.keys(REGRAS) as IdRegra[]
