import { DIMENSOES, somarMeses, type Dimensao, type Estado, type Filtros, type Medida } from './estado'

/**
 * As consultas do painel. Só entram identificadores numéricos e datas já validados em estado.ts,
 * por isso o texto pode ser montado diretamente e mostrado tal como é executado.
 */
const COLUNA: Record<Dimensao, string> = { loja: 'v.loja_id', categoria: 'p.categoria_id', produto: 'v.produto_id', vendedor: 'v.vendedor_id', mes: 'month(v.data)' }
export const EXPRESSAO: Record<Medida, string> = { vendas: 'valor_liquido', margem: 'valor_liquido - custo' }

const primeiro = (m: string) => `DATE '${m}-01'`
const intervalo = (de: string, ate: string) => `v.data >= ${primeiro(de)} AND v.data < ${primeiro(somarMeses(ate, 1))}`
const condicoes = (f: Filtros, menos?: Dimensao) => DIMENSOES.filter((d) => d !== menos && f[d].length).map((d) => `    AND ${COLUNA[d]} IN (${f[d].join(', ')})`)

/** Vendas do período e do período homólogo, já filtradas. `menos` deixa de fora o filtro do próprio gráfico. */
function base(e: Estado, menos?: Dimensao): string {
  return `WITH vendas AS (
  SELECT v.*, p.produto, p.categoria_id, p.categoria,
    v.data >= ${primeiro(e.de)} AS atual
  FROM fct_venda v
  JOIN dim_produto p USING (produto_id)
  WHERE ((${intervalo(e.de, e.ate)})
     OR (${intervalo(somarMeses(e.de, -12), somarMeses(e.ate, -12))}))
${condicoes(e.filtros, menos).join('\n')}
)`.replace('\n\n)', '\n)')
}
const par = (expr: string, nome: string) => `  sum(${expr}) FILTER (atual) AS ${nome},\n  sum(${expr}) FILTER (NOT atual) AS ${nome}_homologo`

export const indicadores = (e: Estado) => `${base(e)}
SELECT
${par('valor_liquido', 'vendas')},
${par('valor_liquido - custo', 'margem')},
${par('quantidade', 'unidades')},
${par('valor_bruto', 'bruto')},
${par('valor_desconto', 'desconto')},
  count(*) FILTER (atual) AS linhas
FROM vendas`

export const evolucao = (e: Estado) => `${base(e, 'mes')}
SELECT month(data) AS mes,
${par(EXPRESSAO[e.medida], 'valor')}
FROM vendas
GROUP BY month(data)
ORDER BY mes`

const porDimensao = (e: Estado, d: Dimensao, id: string, nome: string, juncao = '', limite = '') => `${base(e, d)}
SELECT ${id} AS id, ${nome} AS nome,
${par(EXPRESSAO[e.medida], 'valor')},
  round(100 * (1 - sum(custo) FILTER (atual) / sum(valor_liquido) FILTER (atual)), 1) AS margem_pct,
  round(100 * (1 - sum(custo) FILTER (NOT atual) / sum(valor_liquido) FILTER (NOT atual)), 1) AS margem_pct_homologo
FROM vendas${juncao}
GROUP BY ALL
ORDER BY valor DESC NULLS LAST, id${limite}`

export const porLoja = (e: Estado) => porDimensao(e, 'loja', 'loja_id', 'loja', '\nJOIN dim_loja USING (loja_id)')
export const porCategoria = (e: Estado) => porDimensao(e, 'categoria', 'categoria_id', 'categoria')
export const porProduto = (e: Estado) => porDimensao(e, 'produto', 'produto_id', 'produto', '', '\nLIMIT 64')
export const porVendedor = (e: Estado) => porDimensao(e, 'vendedor', 'vendedor_id', 'vendedor', '\nJOIN dim_vendedor USING (vendedor_id)', '\nLIMIT 32')

/** Uma linha por loja e produto, com o que a decomposição precisa. */
export const paraDecompor = (e: Estado) => `${base(e)}
SELECT loja_id, produto_id,
  coalesce(sum(quantidade) FILTER (atual), 0) AS q1, coalesce(sum(quantidade) FILTER (NOT atual), 0) AS q0,
  coalesce(sum(valor_bruto) FILTER (atual), 0) AS b1, coalesce(sum(valor_bruto) FILTER (NOT atual), 0) AS b0,
  coalesce(sum(valor_liquido) FILTER (atual), 0) AS l1, coalesce(sum(valor_liquido) FILTER (NOT atual), 0) AS l0,
  coalesce(sum(custo) FILTER (atual), 0) AS c1, coalesce(sum(custo) FILTER (NOT atual), 0) AS c0
FROM vendas
GROUP BY loja_id, produto_id
ORDER BY loja_id, produto_id`

/** Vendedores que vendiam no homólogo e deixaram de vender antes do fim do período. */
export const vendedoresParados = (e: Estado) => `${base(e)}
SELECT vendedor_id AS id, vendedor AS nome, loja, max(data) AS ultima_venda,
  sum(valor_liquido) FILTER (NOT atual) AS vendas_homologo
FROM vendas
JOIN dim_vendedor USING (vendedor_id)
JOIN dim_loja ON dim_loja.loja_id = vendas.loja_id
GROUP BY ALL
HAVING max(data) < ${primeiro(e.ate)} AND count(*) FILTER (NOT atual) > 0
ORDER BY vendas_homologo DESC`

/** Artigos com meses em que as unidades caíram para menos de um quinto do homólogo. */
export const falhasDeProduto = (e: Estado) => `${base(e)},
meses AS (
  SELECT produto_id AS id, produto AS nome, month(data) AS mes,
    coalesce(sum(quantidade) FILTER (atual), 0) AS unidades,
    coalesce(sum(quantidade) FILTER (NOT atual), 0) AS unidades_homologo,
    coalesce(sum(valor_liquido) FILTER (atual), 0) - coalesce(sum(valor_liquido) FILTER (NOT atual), 0) AS diferenca
  FROM vendas
  GROUP BY ALL
)
SELECT id, nome, min(mes) AS primeiro_mes, max(mes) AS ultimo_mes, count(*) AS meses, sum(diferenca) AS diferenca
FROM meses
WHERE unidades_homologo >= 50 AND unidades < unidades_homologo * 0.2
GROUP BY ALL
ORDER BY diferenca`

export type Campo = 'loja' | 'regiao' | 'categoria' | 'produto' | 'vendedor' | 'ano' | 'trimestre' | 'mes' | 'dia_semana'
export type MedidaTabela = 'vendas' | 'margem' | 'margem_pct' | 'unidades' | 'desconto_pct' | 'preco_medio'
export const CAMPOS: Record<Campo, { nome: string; sql: string }> = {
  loja: { nome: 'Loja', sql: 'l.loja' },
  regiao: { nome: 'Região', sql: 'l.regiao' },
  categoria: { nome: 'Categoria', sql: 'p.categoria' },
  produto: { nome: 'Produto', sql: 'p.produto' },
  vendedor: { nome: 'Vendedor', sql: 's.vendedor' },
  ano: { nome: 'Ano', sql: 'd.ano::VARCHAR' },
  trimestre: { nome: 'Trimestre', sql: "d.ano || ' T' || d.trimestre" },
  mes: { nome: 'Mês', sql: 'd.ano_mes' },
  dia_semana: { nome: 'Dia da semana', sql: "d.dia_semana || ' ' || ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'][d.dia_semana]" },
}
export const MEDIDAS: Record<MedidaTabela, { nome: string; sql: string; tipo: 'euros' | 'pct' | 'numero' }> = {
  vendas: { nome: 'Vendas líquidas', sql: 'sum(v.valor_liquido)', tipo: 'euros' },
  margem: { nome: 'Margem', sql: 'sum(v.valor_liquido - v.custo)', tipo: 'euros' },
  margem_pct: { nome: 'Margem em percentagem', sql: '100 * (1 - sum(v.custo) / sum(v.valor_liquido))', tipo: 'pct' },
  unidades: { nome: 'Unidades', sql: 'sum(v.quantidade)', tipo: 'numero' },
  desconto_pct: { nome: 'Desconto médio', sql: '100 * sum(v.valor_desconto) / sum(v.valor_bruto)', tipo: 'pct' },
  preco_medio: { nome: 'Preço médio por unidade', sql: 'sum(v.valor_liquido) / sum(v.quantidade)', tipo: 'euros' },
}
/** Totais calculados pelo motor: somar percentagens de linhas daria um total errado. */
export function tabelaDinamica(e: Estado, linha: Campo, coluna: Campo | '', medida: MedidaTabela, historico: boolean): string {
  const c = coluna && coluna !== linha ? CAMPOS[coluna].sql : null
  const filtros = condicoes(e.filtros).map((x) => x.trim())
  const onde = historico ? filtros.join('\n  ').replace(/^AND /, '') : [intervalo(e.de, e.ate), ...filtros].join('\n  ')
  return `SELECT ${CAMPOS[linha].sql} AS linha${c ? `,\n  ${c} AS coluna` : ''},
  ${MEDIDAS[medida].sql} AS valor,
  grouping(${CAMPOS[linha].sql}) AS total_linha${c ? `,\n  grouping(${c}) AS total_coluna` : ''}
FROM fct_venda v
JOIN dim_data d USING (data)
JOIN dim_loja l USING (loja_id)
JOIN dim_produto p USING (produto_id)
JOIN dim_vendedor s ON s.vendedor_id = v.vendedor_id${onde ? `\nWHERE ${onde}` : ''}
GROUP BY ${c ? `CUBE (${CAMPOS[linha].sql}, ${c})` : `ROLLUP (${CAMPOS[linha].sql})`}
ORDER BY total_linha, linha${c ? ', total_coluna, coluna' : ''}`
}

export const prontas: { nome: string; sql: string }[] = [
  {
    nome: 'Vendas acumuladas no ano, por loja',
    sql: `SELECT l.loja, d.ano_mes, sum(v.valor_liquido) AS vendas,
  sum(sum(v.valor_liquido)) OVER (PARTITION BY l.loja, d.ano ORDER BY d.ano_mes) AS acumulado
FROM fct_venda v
JOIN dim_loja l USING (loja_id)
JOIN dim_data d USING (data)
WHERE d.ano = 2026
GROUP BY l.loja, d.ano, d.ano_mes
ORDER BY l.loja, d.ano_mes`,
  },
  {
    nome: 'Produtos que fazem 80% das vendas',
    sql: `WITH por_produto AS (
  SELECT p.produto, p.categoria, sum(v.valor_liquido) AS vendas
  FROM fct_venda v JOIN dim_produto p USING (produto_id)
  WHERE v.data >= DATE '2026-01-01'
  GROUP BY ALL
), acumulado AS (
  SELECT *, 100 * sum(vendas) OVER (ORDER BY vendas DESC) / sum(vendas) OVER () AS acumulado_pct
  FROM por_produto
)
SELECT produto, categoria, vendas, round(acumulado_pct, 1) AS acumulado_pct
FROM acumulado
WHERE acumulado_pct - 100 * vendas / (SELECT sum(vendas) FROM por_produto) < 80
ORDER BY vendas DESC`,
  },
  {
    nome: 'Margem e desconto do têxtil-lar, mês a mês',
    sql: `SELECT d.ano_mes,
  round(100 * sum(v.valor_desconto) / sum(v.valor_bruto), 1) AS desconto_pct,
  round(100 * (1 - sum(v.custo) / sum(v.valor_liquido)), 1) AS margem_pct,
  sum(v.quantidade) AS unidades
FROM fct_venda v
JOIN dim_produto p USING (produto_id)
JOIN dim_data d USING (data)
WHERE p.categoria = 'Têxtil-lar' AND d.ano_mes >= '2025-09'
GROUP BY d.ano_mes
ORDER BY d.ano_mes`,
  },
  {
    nome: 'Vendas por metro quadrado',
    sql: `SELECT l.loja, l.area_m2, sum(v.valor_liquido) AS vendas,
  round(sum(v.valor_liquido) / l.area_m2, 0) AS vendas_por_m2
FROM fct_venda v JOIN dim_loja l USING (loja_id)
WHERE v.data >= DATE '2026-01-01'
GROUP BY l.loja, l.area_m2
ORDER BY vendas_por_m2 DESC`,
  },
  {
    nome: 'Melhor vendedor de cada loja no último trimestre',
    sql: `SELECT l.loja, s.vendedor, sum(v.valor_liquido) AS vendas, count(*) AS linhas
FROM fct_venda v
JOIN dim_loja l USING (loja_id)
JOIN dim_vendedor s ON s.vendedor_id = v.vendedor_id
WHERE v.data >= DATE '2026-09-01'
GROUP BY l.loja, s.vendedor
QUALIFY row_number() OVER (PARTITION BY l.loja ORDER BY sum(v.valor_liquido) DESC) = 1
ORDER BY vendas DESC`,
  },
]
