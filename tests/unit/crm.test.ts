import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { comoUtilizador, migrar, preparar, repor, type Base, type Sessao } from '../../src/projetos/crm/base'
import * as c from '../../src/projetos/crm/consultas'
import { diaISO, type Utilizador } from '../../src/projetos/crm/modelo'
import { auditarIsolamento, citar, linhasVisiveis, provar, provas } from '../../src/projetos/crm/isolamento'
import { nifValido } from '../../src/comum/nif'

const pasta = resolve(import.meta.dirname, '../../src/projetos/crm/migracoes')
const migracoes = readdirSync(pasta).map((nome) => ({ nome, sql: readFileSync(resolve(pasta, nome), 'utf8') }))
const HOJE = new Date(2026, 9, 14, 10)
const hoje = diaISO(HOJE)
let db: Base & { close(): Promise<void> }
let pessoas: Utilizador[]
const sessao = (nome: string): Sessao => {
  const u = pessoas.find((p) => p.nome === nome)!
  return { empresaId: u.empresa_id, utilizadorId: u.id }
}
const contar = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0]!.n
/** Corre e desfaz, para cada teste partir da mesma base. */
const experimentar = <T,>(s: Sessao, fn: Parameters<typeof comoUtilizador<T>>[2]) => comoUtilizador(db, s, async (tx) => {
  const r = await fn(tx)
  await tx.rollback()
  return r
})

beforeAll(async () => {
  db = new PGlite() as unknown as typeof db
  await preparar(db, migracoes, HOJE)
  pessoas = await c.utilizadores(db)
}, 60_000)
afterAll(() => db.close())

describe('isolamento em todas as tabelas do catálogo', () => {
  test('nenhuma tabela sem segurança por linha, sem política ou sem chave por empresa', async () => {
    const t = await auditarIsolamento(db)
    expect(t.length).toBeGreaterThanOrEqual(8)
    expect(t.flatMap((x) => x.problemas.map((p) => `${x.tabela}: ${p}`))).toEqual([])
  })
  test('uma tabela nova sem políticas é apanhada', async () => {
    await db.exec('create table crm.notas_soltas (id integer primary key)')
    const nova = (await auditarIsolamento(db)).find((t) => t.tabela === 'notas_soltas')!
    await db.exec('drop table crm.notas_soltas')
    expect(nova.problemas).toHaveLength(4)
  })
  test('a aplicação não tem papel de administrador nem ignora as políticas', async () => {
    expect((await db.query("select rolsuper, rolbypassrls, rolcreaterole from pg_roles where rolname in ('crm_app', 'crm_dono', 'crm_identidade')")).rows).toEqual(Array(3).fill({ rolsuper: false, rolbypassrls: false, rolcreaterole: false }))
  })
  test('nenhum utilizador lê, altera, apaga ou escreve linhas de outra empresa', async () => {
    const tabelas = (await auditarIsolamento(db)).map((t) => t.tabela)
    for (const u of pessoas) {
      const s = { empresaId: u.empresa_id, utilizadorId: u.id }
      for (const t of tabelas) {
        const chave = t === 'empresas' ? 'id' : 'empresa_id'
        const alheia = (await db.query<{ l: unknown }>(`select to_jsonb(x) as l from crm.${citar(t)} x where ${chave} <> $1 limit 1`, [s.empresaId])).rows[0]
        expect(alheia, `${t} precisa de dados de exemplo em mais do que uma empresa`).toBeDefined()
        const ler = await experimentar(s, (tx) => tx.query(`select 1 from crm.${citar(t)} where ${chave} <> $1`, [s.empresaId]))
        expect(ler.rows, `${u.nome} leu ${t}`).toHaveLength(0)
        for (const sql of [`update crm.${citar(t)} set ${chave} = ${chave} where ${chave} <> ${s.empresaId}`, `delete from crm.${citar(t)} where ${chave} <> ${s.empresaId}`]) {
          const n = await experimentar(s, (tx) => tx.query(sql)).then((r) => r.affectedRows ?? 0, (e) => { expect(e.code).toBe('42501'); return 0 })
          expect(n, `${u.nome}: ${sql}`).toBe(0)
        }
        await expect(experimentar(s, (tx) => tx.query(`insert into crm.${citar(t)} select * from jsonb_populate_record(null::crm.${citar(t)}, $1::jsonb)`, [JSON.stringify(alheia!.l)])), `${u.nome} escreveu em ${t}`).rejects.toMatchObject({ code: '42501' })
      }
    }
  }, 60_000)
  test('sem identidade, ou com identidade inventada, não se vê nada', async () => {
    const tabelas = (await auditarIsolamento(db)).map((t) => t.tabela)
    for (const s of [{ empresaId: 1, utilizadorId: 9999 }, { empresaId: 77, utilizadorId: 101 }, { empresaId: 2, utilizadorId: 101 }]) expect(Object.values(await linhasVisiveis(db, s, tabelas)).every((n) => n === 0)).toBe(true)
    const r = await db.transaction(async (tx) => { await tx.exec('set local role crm_app'); return tx.query('select 1 from crm.clientes') })
    expect(r.rows).toHaveLength(0)
  })
  test('a identidade termina com a transação', async () => {
    await comoUtilizador(db, sessao('Teresa Vilar'), (tx) => tx.query('select 1'))
    const r = (await db.query<{ papel: string; empresa: string | null }>("select current_user as papel, current_setting('app.empresa_id', true) as empresa")).rows[0]!
    expect(r.papel).toBe('postgres')
    expect(r.empresa || null).toBeNull()
  })
  test('um utilizador desativado perde o acesso de imediato', async () => {
    await db.exec("update crm.utilizadores set ativo = false where nome = 'André Pinho'")
    const r = await comoUtilizador(db, sessao('André Pinho'), (tx) => c.clientes(tx))
    await db.exec("update crm.utilizadores set ativo = true where nome = 'André Pinho'")
    expect(r).toHaveLength(0)
  })
})

describe('perfis dentro da empresa', () => {
  const responsaveis = async (nome: string) => [...new Set((await comoUtilizador(db, sessao(nome), (tx) => tx.query<{ r: number }>('select responsavel_id as r from crm.oportunidades'))).rows.map((x) => x.r))].sort()
  test('comercial vê só o seu, chefe vê a equipa, direção vê tudo', async () => {
    expect(await responsaveis('André Pinho')).toEqual([104])
    const equipa = await responsaveis('Nuno Salgado')
    expect(equipa.every((r) => [102, 104, 105].includes(r))).toBe(true)
    expect(equipa).toContain(105)
    expect((await responsaveis('Teresa Vilar')).length).toBeGreaterThan(equipa.length)
  })
  test('o comercial não passa um negócio para um colega; o chefe passa dentro da equipa', async () => {
    const o = (await comoUtilizador(db, sessao('André Pinho'), (tx) => c.funil(tx, hoje)))[0]!
    const passar = (nome: string, para: number) => experimentar(sessao(nome), (tx) => c.guardarOportunidade(tx, { ...o, responsavel_id: para }))
    await expect(passar('André Pinho', 105)).rejects.toMatchObject({ code: '42501' })
    await expect(passar('Nuno Salgado', 105)).resolves.toBe(o.id)
    await expect(passar('Nuno Salgado', 106)).rejects.toMatchObject({ code: '42501' })
  })
  test('só a direção altera condições', async () => {
    const nova = { prazo_pagamento: 60, desconto_maximo: 12, limite_credito: 9000 }
    for (const nome of ['André Pinho', 'Nuno Salgado']) await expect(experimentar(sessao(nome), (tx) => c.guardarCondicoes(tx, 1, nova))).rejects.toThrow('Só a direção')
    await expect(experimentar(sessao('Teresa Vilar'), async (tx) => { await c.guardarCondicoes(tx, 1, nova); return (await c.ficha(tx, 1, hoje))!.condicoes })).resolves.toEqual(nova)
  })
  test('uma nota sobre um negócio alheio não aparece ao colega', async () => {
    const a = (await db.query<{ id: number; responsavel_id: number; cliente_id: number }>('select a.id, o.responsavel_id, a.cliente_id from crm.atividades a join crm.oportunidades o on o.id = a.oportunidade_id where a.empresa_id = 1 and o.responsavel_id = 105 limit 1')).rows[0]!
    const ve = (nome: string) => comoUtilizador(db, sessao(nome), async (tx) => (await c.ficha(tx, a.cliente_id, hoje))!.atividades.some((x) => x.id === a.id))
    expect(await ve('Joana Freitas')).toBe(true)
    expect(await ve('André Pinho')).toBe(false)
  })
})

describe('funil e regras', () => {
  test('perder exige motivo, também por SQL direto', async () => {
    const s = sessao('Teresa Vilar')
    const o = (await comoUtilizador(db, s, (tx) => c.funil(tx, hoje))).find((x) => x.etapa === 'proposta')!
    const erro = await experimentar(s, (tx) => c.mover(tx, o, 'perdida')).catch((e) => e)
    expect(c.frase(erro)).toBe('Indique o motivo da perda.')
    const depois = await experimentar(s, async (tx) => { await c.mover(tx, o, 'perdida', 'Preço: 8% acima'); return (await c.funil(tx, hoje)).find((x) => x.id === o.id)! })
    expect(depois).toMatchObject({ etapa: 'perdida', probabilidade: 0, motivo_perda: 'Preço: 8% acima' })
  })
  test('duas pessoas a alterar a mesma oportunidade: a segunda é avisada', async () => {
    const s = sessao('Teresa Vilar')
    const o = (await comoUtilizador(db, s, (tx) => c.funil(tx, hoje))).find((x) => x.etapa === 'contacto')!
    await expect(experimentar(s, async (tx) => { await c.mover(tx, o, 'qualificada'); await c.mover(tx, o, 'proposta') })).rejects.toThrow('alterada entretanto')
  })
  test('cada alteração fica no registo com autor, e ninguém o altera', async () => {
    const s = sessao('Joana Freitas')
    const o = (await comoUtilizador(db, s, (tx) => c.funil(tx, hoje))).find((x) => x.etapa === 'qualificada' || x.etapa === 'contacto')!
    const r = await experimentar(s, async (tx) => { await c.mover(tx, o, 'negociacao'); return (await c.mudancas(tx, { tabela: 'oportunidades', linha: o.id }))[0]! })
    expect(r).toMatchObject({ operacao: 'UPDATE', autor: 'Joana Freitas', alvo: o.titulo })
    expect([r.antes!.etapa, r.depois!.etapa]).toEqual([o.etapa, 'negociacao'])
    for (const sql of ['delete from crm.registo', "update crm.registo set autor_id = 101", "insert into crm.registo (empresa_id, tabela, linha_id, operacao) values (1, 'x', 1, 'INSERT')"]) await expect(experimentar(sessao('Teresa Vilar'), (tx) => tx.query(sql))).rejects.toMatchObject({ code: '42501' })
  })
  test('a previsão pondera pela probabilidade e soma o mesmo por mês e por pessoa', async () => {
    const s = sessao('Teresa Vilar')
    const { p, f } = await comoUtilizador(db, s, async (tx) => ({ p: await c.previsao(tx, hoje), f: await c.funil(tx, hoje) }))
    const doMes = f.filter((o) => !['ganha', 'perdida'].includes(o.etapa) && o.fecho_previsto < '2026-11-01')
    const esperado = doMes.reduce((t, o) => t + (o.valor * o.probabilidade) / 100, 0)
    expect(esperado).toBeGreaterThan(0)
    expect(p.meses.map((m) => m.mes)).toEqual(['2026-10', '2026-11', '2026-12', '2027-01'])
    expect(p.meses[0]!.ponderado).toBeCloseTo(esperado, 2)
    expect(p.pessoas.reduce((t, x) => t + x.ponderado, 0)).toBeCloseTo(esperado, 2)
    expect(p.meses[0]!.ganho).toBeGreaterThan(0)
  })
  test('a pesquisa ignora acentos e procura nos contactos', async () => {
    const r = await comoUtilizador(db, sessao('Teresa Vilar'), async (tx) => [(await c.clientes(tx, 'TEXTEIS')).map((x) => x.nome), (await c.clientes(tx, '%')).length, (await c.clientes(tx, 'catarina')).length] as const)
    expect(r[0]).toEqual(['Têxteis Linha Fina'])
    expect(r[1]).toBe(0)
    expect(r[2]).toBeGreaterThan(0)
  })
  test('cliente novo: recebe condições normais; NIF repetido dá uma frase clara', async () => {
    const s = sessao('André Pinho')
    const novo = { nome: 'Cliente de teste', nif: '599990003', setor: '', localidade: 'Porto', responsavel_id: 104 }
    const r = await experimentar(s, async (tx) => (await c.ficha(tx, await c.guardarCliente(tx, novo), hoje))!.condicoes)
    expect(r).toEqual({ prazo_pagamento: 30, desconto_maximo: 5, limite_credito: 5000 })
    const nif = (await db.query<{ nif: string }>('select nif from crm.clientes where id = 1')).rows[0]!.nif
    expect(c.frase(await experimentar(s, (tx) => c.guardarCliente(tx, { ...novo, nif })).catch((e) => e))).toBe('Já existe um cliente com este NIF.')
  })
})

test('as provas do separador Segurança passam em todos os perfis e não deixam rasto', async () => {
  const antes = await contar('select count(*)::int as n from crm.registo')
  for (const u of pessoas) {
    const s = { empresaId: u.empresa_id, utilizadorId: u.id }
    for (const p of await provas(db, s, u.perfil)) {
      const r = await provar(db, s, p)
      expect(p.avaliar(r).ok, `${u.nome}, ${p.titulo}: ${JSON.stringify(r.erro ?? r.linhas)}`).toBe(true)
    }
  }
  expect(await contar('select count(*)::int as n from crm.registo')).toBe(antes)
}, 60_000)

test('os NIF de exemplo são válidos e repor devolve a base ao início', async () => {
  const nifs = (await db.query<{ nif: string }>('select nif from crm.clientes')).rows
  expect(nifs.every((x) => nifValido(x.nif))).toBe(true)
  const foto = async () => (await db.query('select id, titulo, valor, etapa from crm.oportunidades order by id')).rows
  const antes = await foto()
  await comoUtilizador(db, sessao('Teresa Vilar'), async (tx) => c.mover(tx, (await c.funil(tx, hoje)).find((o) => o.etapa === 'contacto')!, 'proposta'))
  expect(await foto()).not.toEqual(antes)
  await repor(db, migracoes, HOJE)
  expect(await foto()).toEqual(antes)
  await migrar(db, migracoes)
}, 60_000)
