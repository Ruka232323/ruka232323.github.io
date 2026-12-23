import type { Executor } from './base'
import { probabilidadeDe, type Atividade, type Cliente, type Condicoes, type Contacto, type DadosCliente, type DadosOportunidade, type Etapa, type Ficha, type Mudanca, type Oportunidade, type Previsao, type TipoAtividade, type Utilizador } from './modelo'

/** Erro com uma frase que se pode mostrar a quem está a usar o programa. */
export class ErroDeUso extends Error {}

const OPORTUNIDADE = `
  select o.id, o.cliente_id, c.nome as cliente, o.titulo, o.valor::float8 as valor, o.etapa, o.probabilidade,
    to_char(o.fecho_previsto, 'YYYY-MM-DD') as fecho_previsto, o.responsavel_id, u.nome as responsavel, o.motivo_perda, o.versao,
    to_char(o.fechada_em, 'YYYY-MM-DD') as fechada_em,
    greatest(0, $1::date - greatest(o.atualizada_em, (select max(a.quando) from crm.atividades a where a.empresa_id = o.empresa_id and a.oportunidade_id = o.id))::date) as dias_parada
  from crm.oportunidades o
  join crm.clientes c on c.empresa_id = o.empresa_id and c.id = o.cliente_id
  join crm.utilizadores u on u.empresa_id = o.empresa_id and u.id = o.responsavel_id`

/** Em aberto, mais as que fecharam no mês corrente. */
export async function funil(tx: Executor, hoje: string): Promise<Oportunidade[]> {
  return (await tx.query<Oportunidade>(`${OPORTUNIDADE}
    where o.etapa not in ('ganha', 'perdida') or o.fechada_em >= date_trunc('month', $1::date)
    order by o.fecho_previsto, o.id`, [hoje])).rows
}

/** A direção pode agir sobre toda a empresa, o chefe sobre a equipa, o comercial sobre si. A regra vem da base. */
export async function equipa(tx: Executor): Promise<{ id: number; nome: string }[]> {
  return (await tx.query<{ id: number; nome: string }>('select id, nome from crm.utilizadores where ativo and id in (select crm.equipa_atual()) order by nome')).rows
}
export async function objetivoDoMes(tx: Executor): Promise<number> {
  return (await tx.query<{ v: number }>('select coalesce(sum(objetivo_mensal), 0)::float8 as v from crm.utilizadores where id in (select crm.equipa_atual())')).rows[0]!.v
}

async function conferirAlteracao(tx: Executor, linhas: number | undefined, id: number) {
  if (linhas) return
  const existe = (await tx.query('select 1 from crm.oportunidades where id = $1', [id])).rows.length
  throw new ErroDeUso(existe ? 'Esta oportunidade foi alterada entretanto por outra pessoa. Os dados foram atualizados: confirme e repita.' : 'Já não tem acesso a esta oportunidade.')
}

export async function mover(tx: Executor, o: { id: number; versao: number }, etapa: Etapa, motivo: string | null = null) {
  const r = await tx.query('update crm.oportunidades set etapa = $3, probabilidade = $4, motivo_perda = $5 where id = $1 and versao = $2', [o.id, o.versao, etapa, probabilidadeDe(etapa), motivo])
  await conferirAlteracao(tx, r.affectedRows, o.id)
}

export async function guardarOportunidade(tx: Executor, d: DadosOportunidade): Promise<number> {
  const campos = [d.cliente_id, d.titulo.trim(), d.valor, d.etapa, d.probabilidade, d.fecho_previsto, d.responsavel_id, d.motivo_perda]
  if (d.id === undefined) {
    const r = await tx.query<{ id: number }>(`insert into crm.oportunidades (empresa_id, cliente_id, titulo, valor, etapa, probabilidade, fecho_previsto, responsavel_id, motivo_perda)
      values (crm.empresa_atual(), $1, $2, $3, $4, $5, $6, $7, $8) returning id`, campos)
    return r.rows[0]!.id
  }
  const r = await tx.query(`update crm.oportunidades set cliente_id = $1, titulo = $2, valor = $3, etapa = $4, probabilidade = $5, fecho_previsto = $6, responsavel_id = $7, motivo_perda = $8
    where id = $9 and versao = $10`, [...campos, d.id, d.versao])
  await conferirAlteracao(tx, r.affectedRows, d.id)
  return d.id
}

const CLIENTE = `
  select c.id, c.nome, c.nif, c.setor, c.localidade, c.responsavel_id, u.nome as responsavel,
    coalesce((select sum(o.valor) from crm.oportunidades o where o.empresa_id = c.empresa_id and o.cliente_id = c.id and o.etapa not in ('ganha', 'perdida')), 0)::float8 as em_aberto,
    coalesce((select sum(o.valor) from crm.oportunidades o where o.empresa_id = c.empresa_id and o.cliente_id = c.id and o.etapa = 'ganha' and o.fechada_em >= now() - interval '1 year'), 0)::float8 as ganho_ano,
    (select to_char(max(a.quando), 'YYYY-MM-DD') from crm.atividades a where a.empresa_id = c.empresa_id and a.cliente_id = c.id) as ultimo_contacto
  from crm.clientes c join crm.utilizadores u on u.empresa_id = c.empresa_id and u.id = c.responsavel_id`

/** Procura no nome, no NIF, na localidade e nos contactos, sem distinguir acentos. */
export async function clientes(tx: Executor, texto = ''): Promise<Cliente[]> {
  return (await tx.query<Cliente>(`${CLIENTE}
    where $1 = '' or strpos(crm.simples(c.nome || ' ' || c.nif || ' ' || c.localidade || ' ' || c.setor), crm.simples($1)) > 0
      or exists (select 1 from crm.contactos k where k.empresa_id = c.empresa_id and k.cliente_id = c.id and strpos(crm.simples(k.nome || ' ' || k.email), crm.simples($1)) > 0)
    order by c.nome`, [texto.trim()])).rows
}

export async function ficha(tx: Executor, id: number, hoje: string): Promise<Ficha | null> {
  const cliente = (await tx.query<Cliente>(`${CLIENTE} where c.id = $1`, [id])).rows[0]
  if (!cliente) return null
  return {
    cliente,
    contactos: (await tx.query<Contacto>('select id, nome, cargo, email, telefone from crm.contactos where cliente_id = $1 order by nome', [id])).rows,
    oportunidades: (await tx.query<Oportunidade>(`${OPORTUNIDADE} where o.cliente_id = $2 order by o.fechada_em nulls first, o.fecho_previsto`, [hoje, id])).rows,
    atividades: (await tx.query<Atividade>(`select a.id, a.tipo, a.resumo, u.nome as autor, a.quando, o.titulo as oportunidade from crm.atividades a
      join crm.utilizadores u on u.empresa_id = a.empresa_id and u.id = a.autor_id
      left join crm.oportunidades o on o.empresa_id = a.empresa_id and o.id = a.oportunidade_id
      where a.cliente_id = $1 order by a.quando desc, a.id desc`, [id])).rows,
    condicoes: (await tx.query<Condicoes>('select prazo_pagamento, desconto_maximo::float8 as desconto_maximo, limite_credito::float8 as limite_credito from crm.condicoes where cliente_id = $1', [id])).rows[0]!,
  }
}

export async function guardarCliente(tx: Executor, d: DadosCliente): Promise<number> {
  const campos = [d.nome.trim(), d.nif, d.setor.trim(), d.localidade.trim(), d.responsavel_id]
  if (d.id === undefined) {
    return (await tx.query<{ id: number }>('insert into crm.clientes (empresa_id, nome, nif, setor, localidade, responsavel_id) values (crm.empresa_atual(), $1, $2, $3, $4, $5) returning id', campos)).rows[0]!.id
  }
  const r = await tx.query('update crm.clientes set nome = $1, nif = $2, setor = $3, localidade = $4, responsavel_id = $5 where id = $6', [...campos, d.id])
  if (!r.affectedRows) throw new ErroDeUso('Este cliente é acompanhado por outra pessoa. Só essa pessoa, o seu chefe ou a direção podem alterar os dados.')
  return d.id
}
export async function guardarCondicoes(tx: Executor, clienteId: number, c: Condicoes) {
  const r = await tx.query('update crm.condicoes set prazo_pagamento = $2, desconto_maximo = $3, limite_credito = $4 where cliente_id = $1', [clienteId, c.prazo_pagamento, c.desconto_maximo, c.limite_credito])
  if (!r.affectedRows) throw new ErroDeUso('Só a direção pode alterar as condições comerciais.')
}
export async function guardarContacto(tx: Executor, clienteId: number, c: Omit<Contacto, 'id'> & { id?: number }) {
  const campos = [c.nome.trim(), c.cargo.trim(), c.email.trim(), c.telefone.trim()]
  if (c.id === undefined) await tx.query('insert into crm.contactos (empresa_id, nome, cargo, email, telefone, cliente_id) values (crm.empresa_atual(), $1, $2, $3, $4, $5)', [...campos, clienteId])
  else await tx.query('update crm.contactos set nome = $1, cargo = $2, email = $3, telefone = $4 where id = $5', [...campos, c.id])
}
export async function eliminarContacto(tx: Executor, id: number) { await tx.query('delete from crm.contactos where id = $1', [id]) }

export async function registarAtividade(tx: Executor, d: { cliente_id: number; oportunidade_id: number | null; tipo: TipoAtividade; resumo: string }) {
  await tx.query('insert into crm.atividades (empresa_id, autor_id, cliente_id, oportunidade_id, tipo, resumo) values (crm.empresa_atual(), crm.utilizador_atual(), $1, $2, $3, $4)', [d.cliente_id, d.oportunidade_id, d.tipo, d.resumo.trim()])
}

/** Uma data de fecho já passada conta para o mês corrente: o negócio continua em aberto. */
export async function previsao(tx: Executor, hoje: string): Promise<Previsao> {
  const meses = (await tx.query<Previsao['meses'][number]>(`
    with m as (select generate_series(date_trunc('month', $1::date), date_trunc('month', $1::date) + interval '3 months', interval '1 month')::date as mes)
    select to_char(m.mes, 'YYYY-MM') as mes,
      coalesce(sum(o.valor) filter (where o.etapa = 'ganha'), 0)::float8 as ganho,
      coalesce(sum(o.valor) filter (where o.etapa not in ('ganha', 'perdida')), 0)::float8 as aberto,
      coalesce(sum(o.valor * o.probabilidade / 100) filter (where o.etapa not in ('ganha', 'perdida')), 0)::float8 as ponderado
    from m left join crm.oportunidades o on date_trunc('month', case when o.etapa in ('ganha', 'perdida') then o.fechada_em::date else greatest(o.fecho_previsto, $1::date) end)::date = m.mes
    group by m.mes order by m.mes`, [hoje])).rows
  const pessoas = (await tx.query<Previsao['pessoas'][number]>(`
    select u.id, u.nome, u.objetivo_mensal::float8 as objetivo,
      coalesce(sum(o.valor) filter (where o.etapa = 'ganha' and o.fechada_em >= date_trunc('month', $1::date)), 0)::float8 as ganho,
      coalesce(sum(o.valor) filter (where o.etapa not in ('ganha', 'perdida') and o.fecho_previsto < date_trunc('month', $1::date) + interval '1 month'), 0)::float8 as aberto,
      coalesce(sum(o.valor * o.probabilidade / 100) filter (where o.etapa not in ('ganha', 'perdida') and o.fecho_previsto < date_trunc('month', $1::date) + interval '1 month'), 0)::float8 as ponderado
    from crm.utilizadores u left join crm.oportunidades o on o.empresa_id = u.empresa_id and o.responsavel_id = u.id
    where u.id in (select crm.equipa_atual()) and u.objetivo_mensal > 0
    group by u.id, u.nome, u.objetivo_mensal order by u.nome`, [hoje])).rows
  const perdas = (await tx.query<Previsao['perdas'][number]>(`
    select split_part(motivo_perda, ':', 1) as motivo, count(*)::int as negocios, sum(valor)::float8 as valor
    from crm.oportunidades where etapa = 'perdida' and fechada_em >= $1::date - 180
    group by 1 order by sum(valor) desc`, [hoje])).rows
  return { meses, pessoas, perdas }
}

export async function mudancas(tx: Executor, filtro: { tabela?: string; linha?: number } = {}, limite = 100): Promise<Mudanca[]> {
  return (await tx.query<Mudanca>(`
    select r.id, r.tabela, r.linha_id, r.operacao, r.antes, r.depois, coalesce(u.nome, 'Sistema') as autor, r.quando,
      coalesce(r.depois ->> 'titulo', r.depois ->> 'nome', r.antes ->> 'nome',
        (select c.nome from crm.clientes c where c.empresa_id = r.empresa_id and c.id = r.linha_id and r.tabela = 'condicoes'), '') as alvo
    from crm.registo r left join crm.utilizadores u on u.empresa_id = r.empresa_id and u.id = r.autor_id
    where ($1::text is null or r.tabela = $1) and ($2::integer is null or r.linha_id = $2)
    order by r.quando desc, r.id desc limit $3`, [filtro.tabela ?? null, filtro.linha ?? null, limite])).rows
}

/** Lista para o seletor. Corre como administrador, no lugar do ecrã de entrada que um programa real teria. */
export async function utilizadores(db: Executor): Promise<Utilizador[]> {
  return (await db.query<Utilizador>(`select u.empresa_id, u.id, u.nome, u.perfil, u.chefe_id, e.nome as empresa from crm.utilizadores u join crm.empresas e on e.id = u.empresa_id
    where u.ativo order by e.id, case u.perfil when 'direcao' then 1 when 'chefe' then 2 else 3 end, u.nome`)).rows
}

const RESTRICOES: Record<string, string> = {
  motivo_da_perda: 'Indique o motivo da perda.',
  clientes_empresa_id_nif_key: 'Já existe um cliente com este NIF.',
  contactos_email_check: 'O e-mail do contacto não é válido.',
  oportunidades_valor_check: 'O valor tem de ser maior do que zero.',
  oportunidades_titulo_check: 'O título tem de ter entre 3 e 140 letras.',
  clientes_nif_check: 'O NIF tem de ter nove algarismos.',
  atividades_resumo_check: 'Escreva pelo menos três letras no resumo.',
}
/** Traduz o erro do PostgreSQL para uma frase. O que não for reconhecido mantém a mensagem original. */
export function frase(e: unknown): string {
  if (e instanceof ErroDeUso) return e.message
  const x = e as { code?: string; constraint?: string; message?: string }
  if (x.constraint && RESTRICOES[x.constraint]) return RESTRICOES[x.constraint]!
  if (x.code === '42501') return 'O seu perfil não permite esta alteração.'
  if (x.code === '22003') return 'O valor é demasiado grande.'
  return `Não foi possível concluir: ${x.message ?? String(e)}`
}
