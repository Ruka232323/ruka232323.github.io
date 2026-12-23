import { comControlo } from '../../comum/nif'
import { comoUtilizador, type Base } from './base'
import { mover } from './consultas'
import { ETAPAS, MOTIVOS, diaISO, maisDias, probabilidadeDe, type Etapa, type Perfil } from './modelo'

/** Gerador determinístico: a mesma semente dá sempre os mesmos dados. */
function gerador(n: number) {
  let a = n
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Pessoa = [nome: string, perfil: Perfil, chefe: number | null, objetivo: number]
interface Empresa { id: number; nome: string; setor: string; pessoas: Pessoa[]; clientes: [nome: string, setor: string, localidade: string][]; negocios: string[]; valores: [number, number]; quantos: number }

const EMPRESAS: Empresa[] = [
  {
    id: 1, nome: 'Quadrilume Iluminação', setor: 'Iluminação para edifícios', valores: [2800, 34000], quantos: 34,
    pessoas: [['Teresa Vilar', 'direcao', null, 0], ['Nuno Salgado', 'chefe', 1, 14000], ['Carla Mendes', 'chefe', 1, 9000], ['André Pinho', 'comercial', 2, 24000], ['Joana Freitas', 'comercial', 2, 28000], ['Rita Antunes', 'comercial', 3, 26000], ['Hugo Barros', 'comercial', 3, 18000]],
    clientes: [['Hotel Miradouro da Barra', 'Hotelaria', 'Aveiro'], ['Colégio Pinhal Novo', 'Ensino', 'Leiria'], ['Clínica Santa Eufémia', 'Saúde', 'Coimbra'], ['Condomínio Torre Azul', 'Condomínios', 'Porto'], ['Oficinas Rodavante', 'Automóvel', 'Braga'], ['Armazéns Cais Norte', 'Logística', 'Matosinhos'], ['Residencial Quinta do Lago Seco', 'Condomínios', 'Viseu'], ['Padarias Trigo Alto', 'Alimentar', 'Coimbra'], ['Ginásio Pulso Forte', 'Desporto', 'Figueira da Foz'], ['Museu do Sal e do Mar', 'Cultura', 'Figueira da Foz'], ['Têxteis Linha Fina', 'Indústria', 'Guimarães'], ['Livraria Página Dobrada', 'Comércio', 'Lisboa'], ['Centro Empresarial Mondego', 'Escritórios', 'Coimbra'], ['Restaurante Casa da Ria', 'Restauração', 'Aveiro'], ['Laboratório Veraluz', 'Saúde', 'Lisboa'], ['Estaleiros Vento Sul', 'Indústria', 'Setúbal']],
    negocios: ['Iluminação dos quartos', 'Substituição por LED', 'Luz de emergência', 'Fachada exterior', 'Sala de reuniões', 'Parque de estacionamento', 'Sensores de presença', 'Contrato de manutenção', 'Receção e corredores', 'Projeto de iluminação', 'Zona de produção', 'Renovação da loja'],
  },
  {
    id: 2, nome: 'Betulaço Estruturas', setor: 'Estruturas metálicas', valores: [9000, 120000], quantos: 24,
    pessoas: [['Álvaro Queirós', 'direcao', null, 0], ['Sílvia Rebelo', 'chefe', 1, 60000], ['Tomás Leitão', 'comercial', 2, 95000], ['Marta Sequeira', 'comercial', 2, 90000], ['Diogo Falcão', 'comercial', 2, 80000]],
    clientes: [['Agrícola Vale Fundeiro', 'Agricultura', 'Santarém'], ['Construções Pedra Lisa', 'Construção', 'Leiria'], ['Adega Monte Rolo', 'Vinhos', 'Viseu'], ['Pavilhões Rio Torto', 'Construção', 'Guarda'], ['Frutas Pomar da Encosta', 'Alimentar', 'Alcobaça'], ['Serração Pinho Bravo', 'Indústria', 'Pombal'], ['Transportes Curva Larga', 'Logística', 'Coimbra'], ['Cerâmica Barro Fino', 'Indústria', 'Aveiro'], ['Clube Náutico da Foz', 'Desporto', 'Figueira da Foz'], ['Reciclagem Ciclo Claro', 'Ambiente', 'Porto']],
    negocios: ['Pavilhão de armazenagem', 'Cobertura metálica', 'Escada de emergência', 'Ampliação da nave', 'Plataforma elevada', 'Reforço da estrutura', 'Portões industriais', 'Passadiço exterior', 'Telheiro de cargas'],
  },
  {
    id: 3, nome: 'Nortâmbar Embalagens', setor: 'Embalagem à medida', valores: [900, 16000], quantos: 22,
    pessoas: [['Beatriz Lousã', 'direcao', null, 0], ['Ricardo Moura', 'chefe', 1, 12000], ['Sara Amorim', 'comercial', 2, 16000], ['Paulo Vieira', 'comercial', 2, 15000]],
    clientes: [['Conservas Maré Cheia', 'Alimentar', 'Matosinhos'], ['Sabonetes Flor de Urze', 'Cosmética', 'Porto'], ['Doces da Avó Celeste', 'Alimentar', 'Aveiro'], ['Mel Encosta Brava', 'Alimentar', 'Bragança'], ['Calçado Passo Certo', 'Moda', 'Felgueiras'], ['Velas Pavio Lento', 'Decoração', 'Braga'], ['Chás Folha Serena', 'Alimentar', 'Viana do Castelo'], ['Azeites Lagar Velho', 'Alimentar', 'Mirandela'], ['Joias Prata Miúda', 'Moda', 'Gondomar']],
    negocios: ['Caixas para envio', 'Rótulos da nova gama', 'Embalagem de oferta', 'Sacos em papel', 'Caixas com impressão', 'Expositores de balcão', 'Reposição trimestral'],
  },
]
const NOMES = ['Ana Teles', 'Bruno Rocha', 'Catarina Lemos', 'Daniel Couto', 'Elsa Marinho', 'Filipe Neves', 'Graça Pires', 'Henrique Dias', 'Isabel Mota', 'Jorge Simões', 'Luísa Cabral', 'Miguel Torres', 'Paula Ramos', 'Raquel Duarte', 'Sérgio Lima', 'Vera Cardoso']
const CARGOS = ['Gerência', 'Compras', 'Direção financeira', 'Manutenção', 'Administração', 'Operações']
const NOTAS: [string, string][] = [
  ['chamada', 'Confirmou o interesse e pediu prazos de entrega.'], ['chamada', 'Sem disponibilidade esta semana. Ligar na próxima segunda-feira.'],
  ['reuniao', 'Visita ao local e levantamento de medidas.'], ['reuniao', 'Apresentação da proposta à gerência.'], ['email', 'Enviada a proposta com duas alternativas de preço.'],
  ['email', 'Enviadas fichas técnicas e referências.'], ['nota', 'O orçamento tem de ser aprovado até ao fim do trimestre.'], ['nota', 'Prefere pagamento a 60 dias. Falar com a direção.'], ['chamada', 'Pediu para rever as quantidades.'],
]
const slug = (s: string) => s.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()

/** Número único em toda a base: a mesma pessoa não existe em duas empresas. */
const pessoaId = (e: Empresa, i: number) => e.id * 100 + i + 1

const inserir = (db: Base, tabela: string, linhas: object[]) =>
  db.query(`insert into crm.${tabela} select * from jsonb_populate_recordset(null::crm.${tabela}, $1::jsonb)`, [JSON.stringify(linhas)])

/** Carrega três empresas fictícias, com datas relativas a hoje para o mês corrente ter sempre movimento. */
export async function semear(db: Base, hoje: Date) {
  const r = gerador(20)
  const um = <T,>(v: readonly T[]) => v[Math.floor(r() * v.length)]!
  const entre = (a: number, b: number) => Math.floor(a + r() * (b - a + 1))
  const instante = (dias: number) => {
    const d = maisDias(hoje, dias)
    d.setHours(entre(9, 17), um([0, 10, 15, 30, 45]), 0, 0)
    return (d > hoje ? hoje : d).toISOString()
  }
  const gatilhos = (acao: 'disable' | 'enable') => db.exec(['clientes', 'contactos', 'condicoes', 'oportunidades'].map((t) => `alter table crm.${t} ${acao} trigger user;`).join('\n'))

  await inserir(db, 'empresas', EMPRESAS.map((e) => ({ id: e.id, nome: e.nome, setor: e.setor, objetivo_mensal: e.pessoas.reduce((s, p) => s + p[3], 0) })))
  await inserir(db, 'utilizadores', EMPRESAS.flatMap((e) => e.pessoas.map(([nome, perfil, chefe, objetivo_mensal], i) => ({ empresa_id: e.id, id: pessoaId(e, i), nome, perfil, chefe_id: chefe && pessoaId(e, chefe - 1), objetivo_mensal, ativo: true }))))

  const clientes: Record<string, unknown>[] = [], condicoes: object[] = [], contactos: object[] = [], oportunidades: Record<string, unknown>[] = [], atividades: object[] = []
  const passos: { empresaId: number; utilizadorId: number; id: number; etapa: Etapa; quando: string }[] = []
  let idC = 0, idK = 0, idO = 0, idA = 0
  for (const e of EMPRESAS) {
    const vendedores = e.pessoas.map((p, i) => ({ id: pessoaId(e, i), perfil: p[1] })).filter((p) => p.perfil !== 'direcao')
    const comerciais = vendedores.filter((p) => p.perfil === 'comercial')
    const daEmpresa = e.clientes.map(([nome, setor, localidade], i) => {
      const id = ++idC, responsavel_id = i % 6 === 5 ? um(vendedores).id : comerciais[i % comerciais.length]!.id
      clientes.push({ empresa_id: e.id, id, nome, nif: comControlo(`5999${String(1000 + id * 37)}`), setor, localidade, responsavel_id, criado_em: instante(-entre(60, 700)) })
      condicoes.push({ empresa_id: e.id, cliente_id: id, prazo_pagamento: um([0, 30, 30, 45, 60]), desconto_maximo: um([5, 5, 7.5, 10, 12]), limite_credito: um([5000, 10000, 15000, 25000, 40000]) })
      const dominio = `${slug(nome).slice(0, 18)}.example`
      for (let k = 0; k < entre(1, 3); k++) {
        const pessoa = NOMES[(id * 3 + k * 5) % NOMES.length]!
        contactos.push({ empresa_id: e.id, id: ++idK, cliente_id: id, nome: pessoa, cargo: CARGOS[(id + k * 2) % CARGOS.length], email: `${slug(pessoa.split(' ')[0]!)}@${dominio}`, telefone: `+351 900 000 ${String(100 + idK)}` })
      }
      return { id, responsavel_id }
    })
    for (let i = 0; i < e.quantos; i++) {
      const cliente = daEmpresa[(i * 5 + Math.floor(i / daEmpresa.length)) % daEmpresa.length]!
      const sorte = i / e.quantos
      const etapa: Etapa = sorte < 0.2 ? 'contacto' : sorte < 0.38 ? 'qualificada' : sorte < 0.56 ? 'proposta' : sorte < 0.7 ? 'negociacao' : sorte < 0.86 ? 'ganha' : 'perdida'
      const fechada = etapa === 'ganha' || etapa === 'perdida'
      const id = ++idO
      const fecho = fechada ? (i % 3 === 0 ? -entre(35, 150) : -entre(0, Math.max(0, hoje.getDate() - 1))) : etapa === 'negociacao' ? entre(-4, 14) : etapa === 'proposta' ? entre(-6, 35) : entre(12, 95)
      const valor = Math.round((e.valores[0] + (e.valores[1] - e.valores[0]) * r() ** 2) / 50) * 50
      const movida = !fechada && etapa !== 'contacto' && i % 2 === 0
      const inicial = movida ? ETAPAS[ETAPAS.findIndex((x) => x.id === etapa) - 1]!.id : etapa
      const parada = -entre(1, 24)
      oportunidades.push({
        empresa_id: e.id, id, cliente_id: cliente.id, titulo: e.negocios[(i * 5 + e.id) % e.negocios.length], valor, etapa: inicial, probabilidade: probabilidadeDe(inicial),
        fecho_previsto: diaISO(maisDias(hoje, fecho)), responsavel_id: cliente.responsavel_id, motivo_perda: etapa === 'perdida' ? um(MOTIVOS) : null,
        criada_em: instante(Math.min(fecho, 0) - entre(25, 60)), atualizada_em: instante(fechada ? fecho : parada), fechada_em: fechada ? instante(fecho) : null, versao: 1,
      })
      if (movida) passos.push({ empresaId: e.id, utilizadorId: cliente.responsavel_id, id, etapa, quando: instante(-entre(0, 12)) })
      for (let k = 0; k < entre(1, 3); k++) {
        const [tipo, resumo] = um(NOTAS)
        atividades.push({ empresa_id: e.id, id: ++idA, cliente_id: cliente.id, oportunidade_id: k === 0 || r() < 0.6 ? id : null, tipo, resumo, autor_id: cliente.responsavel_id, quando: instante(Math.min(fecho, 0) - entre(1, 30)) })
      }
    }
  }
  await gatilhos('disable')
  await inserir(db, 'clientes', clientes)
  await inserir(db, 'condicoes', condicoes)
  await inserir(db, 'contactos', contactos)
  await inserir(db, 'oportunidades', oportunidades)
  await inserir(db, 'atividades', atividades)
  for (const [t, n] of [['clientes', idC], ['contactos', idK], ['oportunidades', idO], ['atividades', idA]] as const) await db.query(`select setval(pg_get_serial_sequence('crm.${t}', 'id'), $1)`, [n])
  await gatilhos('enable')

  // O histórico inicial não é inventado: cada passo é uma alteração verdadeira, feita com o perfil de quem a fez.
  passos.sort((a, b) => a.quando.localeCompare(b.quando))
  for (const p of passos) await comoUtilizador(db, p, (tx) => mover(tx, { id: p.id, versao: 1 }, p.etapa))
  await gatilhos('disable')
  await db.query(`update crm.registo r set quando = (p.v ->> 'quando')::timestamptz from jsonb_array_elements($1::jsonb) p(v) where r.tabela = 'oportunidades' and r.linha_id = (p.v ->> 'id')::integer`, [JSON.stringify(passos)])
  await db.query(`update crm.oportunidades o set atualizada_em = (p.v ->> 'quando')::timestamptz from jsonb_array_elements($1::jsonb) p(v) where o.id = (p.v ->> 'id')::integer`, [JSON.stringify(passos)])
  await gatilhos('enable')
}
