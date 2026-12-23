export type Slug = 'crm' | 'aprovacoes' | 'vendas' | 'garantias' | 'excel' | 'conciliacao' | 'saft' | 'stock' | 'escalas' | 'rotas'
export type Area = 'Gestão e processos' | 'Dados' | 'Finanças' | 'Operações'

export interface Projeto {
  slug: Slug
  nome: string
  /** O que resolve para a empresa, em uma frase. */
  resumo: string
  area: Area
  /** Tecnologia que este projeto põe à prova. */
  ferramenta: string
}

/** Os quatro primeiros aparecem em destaque na página inicial. */
export const projetos: Projeto[] = [
  { slug: 'crm', nome: 'CRM para várias empresas', area: 'Gestão e processos', ferramenta: 'PostgreSQL com segurança por linha', resumo: 'Clientes, propostas e equipa comercial de várias empresas na mesma base de dados, sem que uma veja os dados da outra.' },
  { slug: 'vendas', nome: 'Análise de vendas', area: 'Dados', ferramenta: 'SQL com DuckDB', resumo: 'Explora centenas de milhares de vendas por loja, produto e período, e mostra o que mudou e porquê.' },
  { slug: 'aprovacoes', nome: 'Fluxos de aprovação', area: 'Gestão e processos', ferramenta: 'React Flow e máquina de estados', resumo: 'Desenha o percurso de um pedido, com limites de valor, prazos e substitutos, e regista quem decidiu o quê.' },
  { slug: 'garantias', nome: 'Gestão de garantias', area: 'Gestão e processos', ferramenta: 'Regras de elegibilidade e PDF', resumo: 'Acompanha pedidos de garantia da oficina à marca: valida a cobertura, controla prazos e gera o processo em PDF.' },
  { slug: 'excel', nome: 'Limpeza de ficheiros Excel', area: 'Dados', ferramenta: 'ExcelJS e deteção de duplicados', resumo: 'Lê uma lista de clientes desorganizada, corrige formatos, junta duplicados e devolve o Excel pronto a usar.' },
  { slug: 'stock', nome: 'Previsão de stock', area: 'Dados', ferramenta: 'Séries temporais e Observable Plot', resumo: 'Prevê a procura de cada artigo e indica quando encomendar e quanto, segundo o nível de serviço pretendido.' },
  { slug: 'conciliacao', nome: 'Conciliação bancária', area: 'Finanças', ferramenta: 'Leitura de OFX e correspondência ótima', resumo: 'Cruza o extrato do banco com as faturas em aberto, incluindo pagamentos agrupados, e explica cada correspondência.' },
  { slug: 'saft', nome: 'Auditoria de SAF-T', area: 'Finanças', ferramenta: 'XML em fluxo com Web Workers', resumo: 'Examina o ficheiro SAF-T de faturação antes da entrega: totais, IVA, NIF e falhas de numeração.' },
  { slug: 'escalas', nome: 'Escalas de equipa', area: 'Operações', ferramenta: 'Otimização linear com HiGHS', resumo: 'Monta a escala da semana com descanso, contratos e preferências, e diz o que falta quando não há solução.' },
  { slug: 'rotas', nome: 'Rotas de entrega', area: 'Operações', ferramenta: 'MapLibre e otimização de rotas', resumo: 'Distribui entregas por carrinhas, respeita capacidade e horários e compara com a ordem original.' },
]
export const projeto = (slug: Slug) => projetos.find((p) => p.slug === slug)!
