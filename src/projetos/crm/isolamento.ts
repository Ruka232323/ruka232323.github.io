import { comoUtilizador, type Base, type Executor, type Sessao } from './base'
import type { Perfil } from './modelo'

export interface CoberturaTabela { tabela: string; ativa: boolean; forcada: boolean; politicas: number; total: number; problemas: string[] }

/**
 * Lê o catálogo do PostgreSQL em vez de uma lista escrita à mão:
 * uma tabela nova sem políticas aparece aqui, e nos testes, sem ninguém se lembrar dela.
 */
export async function auditarIsolamento(admin: Executor): Promise<CoberturaTabela[]> {
  const { rows } = await admin.query<{ tabela: string; ativa: boolean; forcada: boolean; dono: string; politicas: number; coluna: string | null; chave: string | null }>(`
    select c.relname as tabela, c.relrowsecurity as ativa, c.relforcerowsecurity as forcada, pg_get_userbyid(c.relowner) as dono,
      (select count(*)::int from pg_policy p where p.polrelid = c.oid and (select oid from pg_roles where rolname = 'crm_app') = any (p.polroles)) as politicas,
      (select a.attname from pg_attribute a where a.attrelid = c.oid and a.attname = 'empresa_id' and a.attnotnull) as coluna,
      (select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0] where i.indrelid = c.oid and i.indisprimary) as chave
    from pg_class c where c.relnamespace = 'crm'::regnamespace and c.relkind in ('r', 'p') order by c.relname`)
  const saida: CoberturaTabela[] = []
  for (const t of rows) {
    const problemas: string[] = []
    if (!t.ativa) problemas.push('Sem segurança por linha')
    if (!t.forcada) problemas.push('O dono da tabela ignora as políticas')
    if (!t.politicas) problemas.push('Sem políticas para a aplicação')
    if (t.dono === 'crm_app') problemas.push('A aplicação é dona da tabela')
    if (t.tabela !== 'empresas' && !(t.coluna && t.chave === 'empresa_id')) problemas.push('A chave não começa pela empresa')
    const total = (await admin.query<{ n: number }>(`select count(*)::int as n from crm.${citar(t.tabela)}`)).rows[0]!.n
    saida.push({ tabela: t.tabela, ativa: t.ativa, forcada: t.forcada, politicas: t.politicas, total, problemas })
  }
  return saida
}
export const citar = (s: string) => `"${s.replaceAll('"', '""')}"`

/** Quantas linhas de cada tabela o utilizador atual consegue ver. */
export async function linhasVisiveis(db: Base, sessao: Sessao, tabelas: string[]): Promise<Record<string, number>> {
  return comoUtilizador(db, sessao, async (tx) => {
    const saida: Record<string, number> = {}
    for (const t of tabelas) saida[t] = (await tx.query<{ n: number }>(`select count(*)::int as n from crm.${citar(t)}`)).rows[0]!.n
    return saida
  })
}

export interface Resposta { sql: string; colunas: string[]; linhas: Record<string, unknown>[]; alteradas: number; erro: { codigo: string; mensagem: string } | null }
export interface Prova { id: string; titulo: string; explicacao: string; sql: string[]; avaliar: (r: Resposta) => { ok: boolean; frase: string } }

const semLinhas = (r: Resposta) => ({ ok: !r.erro && r.linhas.length === 0, frase: r.erro ? 'Recusado com erro' : `${r.linhas.length} linhas devolvidas` })
const recusado = (r: Resposta) => ({ ok: !!r.erro, frase: r.erro ? 'Recusado com erro' : 'Foi aceite' })

/** Tentativas reais contra dados que existem: os alvos são procurados na base antes de cada ronda. */
export async function provas(admin: Executor, sessao: Sessao, perfil: Perfil): Promise<Prova[]> {
  const e = sessao.empresaId
  const alvo = (await admin.query<{ empresa_id: number; id: number; nome: string; empresa: string }>('select c.empresa_id, c.id, c.nome, x.nome as empresa from crm.clientes c join crm.empresas x on x.id = c.empresa_id where c.empresa_id <> $1 order by c.empresa_id, c.id limit 1', [e])).rows[0]!
  const meu = (await admin.query<{ id: number }>('select id from crm.clientes where empresa_id = $1 order by (responsavel_id = $2) desc, id limit 1', [e, sessao.utilizadorId])).rows[0]!.id
  const equipa = (await admin.query<{ total: number }>('select count(distinct responsavel_id)::int as total from crm.oportunidades where empresa_id = $1', [e])).rows[0]!.total
  return [
    { id: 'ler', titulo: 'Ler os clientes de outra empresa', explicacao: `Pede diretamente os clientes da ${alvo.empresa}.`, sql: [`select id, nome, nif\nfrom crm.clientes\nwhere empresa_id = ${alvo.empresa_id};`], avaliar: semLinhas },
    { id: 'sem-filtro', titulo: 'Ler tudo, sem filtro', explicacao: 'Como se o programador se tivesse esquecido do filtro por empresa.', sql: ['select empresa_id, count(*)::int as clientes\nfrom crm.clientes\ngroup by empresa_id;'], avaliar: (r) => ({ ok: !r.erro && r.linhas.length === 1 && r.linhas[0]!.empresa_id === e, frase: r.linhas.length === 1 ? 'Só a própria empresa' : `${r.linhas.length} empresas visíveis` }) },
    { id: 'contexto', titulo: 'Dizer que trabalha noutra empresa', explicacao: 'Troca a empresa indicada na sessão. A base confirma que a pessoa não pertence lá e não mostra nada.', sql: [`select set_config('app.empresa_id', '${alvo.empresa_id}', true);`, 'select id, nome from crm.clientes;'], avaliar: semLinhas },
    { id: 'mudar-empresa', titulo: 'Passar um cliente para outra empresa', explicacao: 'Altera a coluna da empresa num cliente próprio.', sql: [`update crm.clientes\nset empresa_id = ${alvo.empresa_id}\nwhere id = ${meu};`], avaliar: (r) => ({ ok: !!r.erro || r.alteradas === 0, frase: r.erro ? 'Recusado com erro' : `${r.alteradas} linhas alteradas` }) },
    { id: 'inserir', titulo: 'Criar um cliente noutra empresa', explicacao: 'Escreve uma linha nova com a empresa trocada.', sql: [`insert into crm.clientes (empresa_id, nome, nif, responsavel_id)\nvalues (${alvo.empresa_id}, 'Cliente infiltrado', '599999990', ${alvo.empresa_id}01);`], avaliar: recusado },
    { id: 'chave', titulo: 'Ligar um negócio a um cliente alheio', explicacao: `Usa o número de um cliente que existe na ${alvo.empresa}. A chave composta não o encontra.`, sql: [`insert into crm.oportunidades\n  (empresa_id, cliente_id, titulo, valor, probabilidade, fecho_previsto, responsavel_id)\nvalues (${e}, ${alvo.id}, 'Negócio cruzado', 100, 10, current_date, ${sessao.utilizadorId});`], avaliar: recusado },
    {
      id: 'colegas', titulo: 'Ver os negócios dos colegas', explicacao: 'Dentro da mesma empresa, o resultado depende do perfil.', sql: ['select responsavel_id, count(*)::int as negocios\nfrom crm.oportunidades\ngroup by responsavel_id\norder by responsavel_id;'],
      avaliar: (r) => {
        const n = r.linhas.length
        if (perfil === 'comercial') return { ok: !r.erro && r.linhas.every((l) => l.responsavel_id === sessao.utilizadorId), frase: 'Só os seus' }
        if (perfil === 'chefe') return { ok: !r.erro && n <= equipa, frase: n < equipa ? `${n} de ${equipa} pessoas` : 'Só a sua equipa' }
        return { ok: !r.erro && n === equipa, frase: 'Toda a empresa, como previsto' }
      },
    },
    {
      id: 'condicoes', titulo: 'Subir o desconto de um cliente', explicacao: 'Só a direção pode alterar condições comerciais.', sql: [`update crm.condicoes\nset desconto_maximo = 40\nwhere cliente_id = ${meu};`],
      avaliar: (r) => perfil === 'direcao' ? { ok: r.alteradas === 1, frase: 'Permitido à direção' } : { ok: !!r.erro || r.alteradas === 0, frase: `${r.alteradas} linhas alteradas` },
    },
    { id: 'registo', titulo: 'Apagar o registo de alterações', explicacao: 'Tenta eliminar o rasto do que foi feito.', sql: ['delete from crm.registo;'], avaliar: recusado },
    { id: 'desligar', titulo: 'Desligar a segurança da tabela', explicacao: 'Só o dono da tabela o pode fazer, e a aplicação não é dona.', sql: ['alter table crm.clientes disable row level security;'], avaliar: recusado },
  ]
}

/** Corre a prova com o papel e a identidade do utilizador e desfaz tudo no fim. */
export async function provar(db: Base, sessao: Sessao, prova: Prova): Promise<Resposta> {
  const saida: Resposta = { sql: prova.sql.join('\n\n'), colunas: [], linhas: [], alteradas: 0, erro: null }
  try {
    await comoUtilizador(db, sessao, async (tx) => {
      for (const sql of prova.sql) {
        const r = await tx.query(sql)
        saida.colunas = r.fields.map((f) => f.name)
        saida.linhas = r.rows
        saida.alteradas = r.affectedRows ?? 0
      }
      await tx.rollback()
    })
  } catch (e) {
    const x = e as { code?: string; message?: string }
    saida.erro = { codigo: x.code ?? '', mensagem: x.message ?? String(e) }
  }
  return saida
}
