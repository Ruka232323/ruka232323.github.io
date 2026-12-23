/**
 * Modelo em estrela e geração dos dados fictícios, tudo em SQL.
 * Os números pseudoaleatórios vêm de hash(linha, sal): o mesmo motor produz sempre as mesmas vendas.
 */
export const INICIO = '2024-01'
export const FIM = '2026-11'
/** Linhas pretendidas antes de aplicar as quebras. */
const LINHAS = 511_000

export const lojas = [
  { id: 1, nome: 'Lisboa', regiao: 'Lisboa', area: 620, peso: 1.55 },
  { id: 2, nome: 'Porto', regiao: 'Norte', area: 560, peso: 1.35 },
  { id: 3, nome: 'Braga', regiao: 'Norte', area: 410, peso: 0.95 },
  { id: 4, nome: 'Coimbra', regiao: 'Centro', area: 430, peso: 1.05 },
  { id: 5, nome: 'Aveiro', regiao: 'Centro', area: 340, peso: 0.78 },
  { id: 6, nome: 'Setúbal', regiao: 'Lisboa', area: 360, peso: 0.82 },
  { id: 7, nome: 'Faro', regiao: 'Algarve', area: 330, peso: 0.74 },
] as const

/** Sazonalidade por mês (janeiro a dezembro), aumento de preço por ano e peso do custo no preço. */
export const categorias = [
  { id: 1, nome: 'Cozinha', custo: 0.55, aumento: [1, 1.02, 1.035], meses: [0.95, 0.85, 0.92, 0.95, 1, 0.95, 0.95, 0.85, 1, 1.02, 1.2, 1.6] },
  { id: 2, nome: 'Têxtil-lar', custo: 0.56, aumento: [1, 1.02, 1.03], meses: [1.25, 1, 0.9, 0.85, 0.85, 0.8, 0.85, 0.8, 1.05, 1.2, 1.25, 1.35] },
  { id: 3, nome: 'Iluminação', custo: 0.52, aumento: [1, 1.02, 1.03], meses: [1.05, 0.95, 0.9, 0.85, 0.8, 0.75, 0.75, 0.75, 1.05, 1.25, 1.3, 1.45] },
  { id: 4, nome: 'Arrumação', custo: 0.5, aumento: [1, 1.015, 1.03], meses: [1.4, 1.1, 1.05, 0.95, 0.9, 0.85, 0.8, 0.95, 1.3, 1, 0.95, 0.85] },
  { id: 5, nome: 'Decoração', custo: 0.47, aumento: [1, 1.02, 1.04], meses: [0.8, 0.85, 0.9, 0.95, 1, 0.9, 0.85, 0.8, 0.95, 1.05, 1.4, 1.9] },
  { id: 6, nome: 'Jardim e exterior', custo: 0.58, aumento: [1, 1.02, 1.035], meses: [0.35, 0.5, 1, 1.5, 1.9, 1.9, 1.6, 1.1, 0.6, 0.4, 0.3, 0.35] },
  { id: 7, nome: 'Eletrodomésticos', custo: 0.68, aumento: [1, 1.015, 1.08], meses: [0.95, 0.85, 0.85, 0.85, 0.9, 1, 1.05, 0.9, 0.95, 1, 1.45, 1.75] },
  { id: 8, nome: 'Casa de banho', custo: 0.51, aumento: [1, 1.02, 1.03], meses: [1.1, 1, 1, 0.95, 0.95, 0.95, 0.95, 0.9, 1.05, 1, 1, 1] },
] as const

/** [nome, preço base, procura relativa], oito por categoria e pela ordem das categorias. */
const artigos: [string, number, number][] = [
  ['Frigideira antiaderente 28 cm', 24.99, 1.5], ['Conjunto de 3 tachos', 69.9, 0.6], ['Tábua de corte em bambu', 14.99, 1.2], ['Faca de chef 20 cm', 19.99, 0.9], ['Caixas herméticas, 5 peças', 17.99, 1.4], ['Serviço de jantar, 18 peças', 59.9, 0.5], ['Copos de água, 6 unidades', 11.99, 1.3], ['Tabuleiro de forno', 12.99, 1.1],
  ['Jogo de lençóis em algodão', 39.9, 1.2], ['Toalha de banho 70x140', 12.99, 1.7], ['Edredão de inverno', 64.9, 0.7], ['Almofada viscoelástica', 29.9, 1], ['Manta de sofá', 24.9, 1.1], ['Cortinado opaco', 27.9, 0.8], ['Tapete de sala 160x230', 79.9, 0.4], ['Capa de edredão', 34.9, 0.9],
  ['Candeeiro de mesa', 29.9, 0.9], ['Candeeiro de teto', 54.9, 0.6], ['Lâmpadas LED, 4 unidades', 9.99, 2], ['Fita LED 5 m', 16.99, 1], ['Candeeiro de pé', 64.9, 0.5], ['Projetor LED exterior', 22.9, 0.7], ['Aplique de parede', 26.9, 0.6], ['Luz de presença', 7.99, 1.1],
  ['Caixa de arrumação 45 L', 12.99, 1.8], ['Estante de 5 prateleiras', 49.9, 0.7], ['Organizador de gavetas', 9.99, 1.3], ['Sapateira', 39.9, 0.7], ['Cabides, 20 unidades', 11.99, 1.4], ['Cesto da roupa', 22.9, 1], ['Sacos de vácuo, 6 unidades', 14.99, 0.9], ['Carrinho com rodas', 34.9, 0.6],
  ['Moldura 30x40', 9.99, 1.5], ['Espelho redondo 60 cm', 44.9, 0.6], ['Vela perfumada', 8.99, 2], ['Jarra em vidro', 15.99, 1], ['Planta artificial', 19.99, 0.9], ['Relógio de parede', 24.9, 0.7], ['Quadro em tela', 32.9, 0.6], ['Almofada decorativa', 13.99, 1.4],
  ['Mesa de exterior', 119, 0.4], ['Cadeira dobrável', 29.9, 1.2], ['Mangueira 20 m', 27.9, 0.9], ['Vaso em barro 30 cm', 14.99, 1.5], ['Grelhador a carvão', 74.9, 0.5], ['Guarda-sol 3 m', 59.9, 0.6], ['Kit de ferramentas de jardim', 21.9, 0.9], ['Terra universal 40 L', 6.99, 1.8],
  ['Fritadeira sem óleo 5 L', 89.9, 1.1], ['Chaleira elétrica', 27.9, 1.3], ['Torradeira', 29.9, 1.1], ['Varinha mágica', 34.9, 1], ['Aspirador vertical', 129, 0.6], ['Ventoinha de pé', 39.9, 0.8], ['Máquina de café', 99, 0.7], ['Ferro a vapor', 36.9, 0.8],
  ['Cortina de duche', 13.99, 1.2], ['Tapete de banho', 11.99, 1.4], ['Conjunto de acessórios, 4 peças', 18.99, 1], ['Armário de coluna', 69.9, 0.4], ['Chuveiro de mão', 21.9, 0.8], ['Balança digital', 19.99, 0.8], ['Porta-toalhas', 16.99, 0.8], ['Espelho com luz', 49.9, 0.5],
]
export const produtos = artigos.map(([nome, preco, procura], i) => ({ id: i + 1, nome, preco, procura, categoria: Math.floor(i / 8) + 1 }))
/** Artigo com falha de fornecimento em setembro e outubro de 2026. */
export const ARTIGO_EM_FALTA = 49

/** [nome, loja, parte das vendas da loja, último mês ao serviço] */
const equipa: [string, number, number, string?][] = [
  ['Marta Azevedo', 1, 0.2], ['Rui Pestana', 1, 0.18], ['Sílvia Morais', 1, 0.18], ['Tiago Fontes', 1, 0.16], ['Inês Caldeira', 1, 0.15], ['Paulo Serrano', 1, 0.13],
  ['Helena Queirós', 2, 0.24], ['Nuno Barreto', 2, 0.21], ['Carla Sampaio', 2, 0.2], ['Duarte Vilar', 2, 0.18], ['Lígia Amorim', 2, 0.17],
  ['Sandra Peixoto', 3, 0.3], ['Vítor Meireles', 3, 0.26], ['Joana Araújo', 3, 0.24], ['Hugo Brandão', 3, 0.2],
  ['Teresa Loureiro', 4, 0.27, '2026-04'], ['André Falcão', 4, 0.23, '2026-04'], ['Patrícia Seabra', 4, 0.19], ['Miguel Torres', 4, 0.17], ['Filipa Neves', 4, 0.14],
  ['Rita Valente', 5, 0.29], ['Jorge Lemos', 5, 0.27], ['Ana Bastos', 5, 0.24], ['Pedro Gouveia', 5, 0.2],
  ['Cláudia Ramos', 6, 0.28], ['Luís Carriço', 6, 0.27], ['Beatriz Moita', 6, 0.25], ['Fábio Costa', 6, 0.2],
  ['Raquel Viegas', 7, 0.3], ['Bruno Guerreiro', 7, 0.26], ['Sofia Cavaco', 7, 0.24], ['Diogo Mendonça', 7, 0.2],
]
export const vendedores = equipa.map(([nome, loja, parte, ultimo], i) => ({ id: i + 1, nome, loja, parte, ultimo: ultimo ?? null }))

const texto = (s: string) => `'${s.replaceAll("'", "''")}'`
const lista = (v: readonly number[]) => `[${v.join(', ')}]`
/** Número entre 0 e 1 que depende só da linha e do sal. */
const acaso = (id: string, sal: number) => `((hash(${id}, ${sal}) % 1000003) / 1000003.0)`

let acumulado = 0
let lojaAnterior = 0
const vendedoresSql = vendedores.map((v) => {
  if (v.loja !== lojaAnterior) { acumulado = 0; lojaAnterior = v.loja }
  const de = acumulado
  acumulado = Math.round((acumulado + v.parte) * 1000) / 1000
  const ultimo = vendedores[v.id]?.loja !== v.loja
  return `(${v.id}, ${texto(v.nome)}, ${v.loja}, ${de}, ${ultimo ? 1.1 : acumulado}, ${v.ultimo ? `DATE '${v.ultimo}-30'` : 'NULL'})`
})

export const passos: { nome: string; sql: string }[] = [
  {
    nome: 'Lojas, produtos e vendedores',
    sql: `
CREATE TABLE dim_loja (loja_id INTEGER PRIMARY KEY, loja VARCHAR, regiao VARCHAR, area_m2 INTEGER);
INSERT INTO dim_loja VALUES ${lojas.map((l) => `(${l.id}, ${texto(l.nome)}, ${texto(l.regiao)}, ${l.area})`).join(', ')};
CREATE TABLE dim_produto (produto_id INTEGER PRIMARY KEY, produto VARCHAR, categoria_id INTEGER, categoria VARCHAR, preco_base DECIMAL(9,2));
INSERT INTO dim_produto VALUES ${produtos.map((p) => `(${p.id}, ${texto(p.nome)}, ${p.categoria}, ${texto(categorias[p.categoria - 1]!.nome)}, ${p.preco})`).join(', ')};
CREATE TEMP TABLE t_vendedor (vendedor_id INTEGER, vendedor VARCHAR, loja_id INTEGER, de DOUBLE, ate DOUBLE, ultimo_dia DATE);
INSERT INTO t_vendedor VALUES ${vendedoresSql.join(', ')};
CREATE TABLE dim_vendedor AS SELECT vendedor_id, vendedor, loja_id FROM t_vendedor;
CREATE TABLE dim_data AS
  SELECT d::DATE AS data, year(d)::INTEGER AS ano, quarter(d)::INTEGER AS trimestre, month(d)::INTEGER AS mes,
         strftime(d, '%Y-%m') AS ano_mes, isodow(d)::INTEGER AS dia_semana
  FROM range(DATE '${INICIO}-01', DATE '${FIM}-01' + INTERVAL 1 MONTH, INTERVAL 1 DAY) t(d);`,
  },
  {
    nome: 'Procura por mês, loja e produto',
    sql: `
CREATE TEMP TABLE t_categoria (categoria_id INTEGER, custo DOUBLE, aumento DOUBLE[], meses DOUBLE[]);
INSERT INTO t_categoria VALUES ${categorias.map((c) => `(${c.id}, ${c.custo}, ${lista(c.aumento)}, ${lista(c.meses)})`).join(', ')};
CREATE TEMP TABLE t_loja_peso (loja_id INTEGER, peso DOUBLE);
INSERT INTO t_loja_peso VALUES ${lojas.map((l) => `(${l.id}, ${l.peso})`).join(', ')};
CREATE TEMP TABLE t_procura (produto_id INTEGER, procura DOUBLE);
INSERT INTO t_procura VALUES ${produtos.map((p) => `(${p.id}, ${p.procura})`).join(', ')};
CREATE TEMP TABLE t_celula AS
WITH pesos AS (
  SELECT m.mes_inicio, l.loja_id, p.produto_id, p.categoria_id,
    l.peso * d.procura * c.meses[month(m.mes_inicio)]
      * [1.0, 1.04, 1.06][year(m.mes_inicio) - 2023]
      * CASE WHEN l.loja_id = 7 AND month(m.mes_inicio) IN (6, 7, 8) THEN 1.35 ELSE 1 END
      * CASE WHEN l.loja_id = 3 AND m.mes_inicio >= DATE '2026-02-01' THEN 1.13 ELSE 1 END
      * CASE WHEN p.categoria_id = 2 AND m.mes_inicio >= DATE '2026-03-01' THEN 1.1 ELSE 1 END
      * CASE WHEN p.produto_id = ${ARTIGO_EM_FALTA} AND m.mes_inicio IN (DATE '2026-09-01', DATE '2026-10-01') THEN 0.04 ELSE 1 END
      * (0.88 + 0.24 * ${acaso('m.mes_inicio::VARCHAR || l.loja_id || p.produto_id', 1)}) AS peso
  FROM (SELECT DISTINCT date_trunc('month', data)::DATE AS mes_inicio FROM dim_data) m
  CROSS JOIN t_loja_peso l
  CROSS JOIN dim_produto p
  JOIN t_procura d USING (produto_id)
  JOIN t_categoria c USING (categoria_id)
)
SELECT *, floor(${LINHAS} * peso / sum(peso) OVER () + ${acaso('mes_inicio::VARCHAR || loja_id || produto_id', 2)})::INTEGER AS linhas FROM pesos;`,
  },
  {
    nome: 'Linhas de venda',
    sql: `
CREATE TEMP TABLE t_linha AS
WITH linhas AS (
  SELECT row_number() OVER (ORDER BY mes_inicio, loja_id, produto_id, k) AS id, mes_inicio, loja_id, produto_id, categoria_id
  FROM (SELECT *, unnest(range(linhas)) AS k FROM t_celula)
), dias AS (
  SELECT *, mes_inicio + floor(${acaso('id', 3)} * day(last_day(mes_inicio)))::INTEGER AS dia FROM linhas
)
SELECT id, loja_id, produto_id, categoria_id,
  -- Parte das vendas do início da semana passa para sexta e sábado.
  CASE WHEN isodow(dia) IN (1, 2) AND ${acaso('id', 4)} < 0.4 AND month(dia + 4) = month(dia) THEN dia + 4 ELSE dia END AS data,
  ${acaso('id', 5)} AS u_vendedor, ${acaso('id', 6)} AS u_quantidade, ${acaso('id', 7)} AS u_desconto, ${acaso('id', 8)} AS u_nivel, ${acaso('id', 9)} AS u_saida
FROM dias;`,
  },
  {
    nome: 'Preços, descontos e custos',
    sql: `
CREATE TABLE fct_venda AS
WITH detalhe AS (
  SELECT t.*, ano - 2023 AS n,
    CASE
      WHEN v.ultimo_dia < t.data THEN 18 + floor(t.u_nivel * 3000)::INTEGER % 3
      ELSE v.vendedor_id
    END AS vendedor_id,
    CASE
      WHEN t.categoria_id = 2 AND t.data >= DATE '2026-03-01' THEN CASE WHEN t.u_desconto < 0.82 THEN [20, 25, 30, 35][1 + floor(t.u_nivel * 4)::INTEGER] ELSE 0 END
      WHEN d.mes IN (1, 7, 11) THEN CASE WHEN t.u_desconto < 0.42 THEN [10, 15, 20, 30][1 + floor(t.u_nivel * 4)::INTEGER] ELSE 0 END
      ELSE CASE WHEN t.u_desconto < 0.14 THEN [5, 10, 15][1 + floor(t.u_nivel * 3)::INTEGER] ELSE 0 END
    END AS desconto_pct,
    CASE
      WHEN p.preco_base > 60 THEN CASE WHEN t.u_quantidade < 0.94 THEN 1 ELSE 2 END
      WHEN t.u_quantidade < 0.64 THEN 1 WHEN t.u_quantidade < 0.86 THEN 2 WHEN t.u_quantidade < 0.95 THEN 3 ELSE 4
    END AS quantidade,
    (round(p.preco_base * c.aumento[d.ano - 2023], 1) - 0.01)::DECIMAL(9,2) AS preco_unitario,
    (p.preco_base * c.custo * [1.0, 1.02, 1.035][d.ano - 2023])::DECIMAL(9,2) AS custo_unitario
  FROM t_linha t
  JOIN dim_data d USING (data)
  JOIN dim_produto p USING (produto_id)
  JOIN t_categoria c ON c.categoria_id = t.categoria_id
  JOIN t_vendedor v ON v.loja_id = t.loja_id AND t.u_vendedor >= v.de AND t.u_vendedor < v.ate
  -- Quem saiu levou consigo a maior parte das vendas; o resto ficou para os colegas.
  WHERE NOT (v.ultimo_dia IS NOT NULL AND t.data > v.ultimo_dia AND t.u_saida < 0.74)
), valores AS (
  SELECT *, (quantidade * preco_unitario)::DECIMAL(12,2) AS valor_bruto FROM detalhe
)
SELECT row_number() OVER (ORDER BY data, loja_id, id)::INTEGER AS venda_id, data, loja_id, vendedor_id::INTEGER AS vendedor_id, produto_id,
  quantidade::INTEGER AS quantidade, preco_unitario, desconto_pct::INTEGER AS desconto_pct, valor_bruto,
  round(valor_bruto * desconto_pct / 100, 2)::DECIMAL(12,2) AS valor_desconto,
  (valor_bruto - round(valor_bruto * desconto_pct / 100, 2))::DECIMAL(12,2) AS valor_liquido,
  (quantidade * custo_unitario)::DECIMAL(12,2) AS custo
FROM valores
ORDER BY data, loja_id, id;
DROP TABLE t_linha; DROP TABLE t_celula; DROP TABLE t_categoria; DROP TABLE t_loja_peso; DROP TABLE t_procura; DROP TABLE t_vendedor;`,
  },
]

/** Fecha o acesso a ficheiros e à rede antes de aceitar consultas escritas à mão. */
export const FECHAR = `
SET autoinstall_known_extensions = false;
SET autoload_known_extensions = false;
SET enable_external_access = false;
SET lock_configuration = true;`

export const TABELAS: { nome: string; descricao: string; colunas: string[] }[] = [
  { nome: 'fct_venda', descricao: 'Uma linha por artigo vendido', colunas: ['venda_id', 'data', 'loja_id', 'vendedor_id', 'produto_id', 'quantidade', 'preco_unitario', 'desconto_pct', 'valor_bruto', 'valor_desconto', 'valor_liquido', 'custo'] },
  { nome: 'dim_loja', descricao: 'Lojas', colunas: ['loja_id', 'loja', 'regiao', 'area_m2'] },
  { nome: 'dim_produto', descricao: 'Produtos e categorias', colunas: ['produto_id', 'produto', 'categoria_id', 'categoria', 'preco_base'] },
  { nome: 'dim_vendedor', descricao: 'Vendedores', colunas: ['vendedor_id', 'vendedor', 'loja_id'] },
  { nome: 'dim_data', descricao: 'Calendário', colunas: ['data', 'ano', 'trimestre', 'mes', 'ano_mes', 'dia_semana'] },
]
