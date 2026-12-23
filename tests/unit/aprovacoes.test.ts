import { describe, expect, test } from 'vitest'
import * as arq from '../../src/projetos/aprovacoes/arquivo'
import { diaISO, diaUtil, maisDiasUteis, pascoa } from '../../src/projetos/aprovacoes/calendario'
import { alterar, arrumar, desligar, igual, inserir, ligar, retirar } from '../../src/projetos/aprovacoes/desenho'
import { criarExemplo, PESSOAS } from '../../src/projetos/aprovacoes/exemplo'
import { executar, passarTempo, pendentes, reconstruir, simular } from '../../src/projetos/aprovacoes/motor'
import type { Ausencia, Dados, Desenho, Evento, No, Organizacao } from '../../src/projetos/aprovacoes/modelo'
import { ciclo, validar } from '../../src/projetos/aprovacoes/validar'

const AGORA = new Date(2026, 9, 14, 10) // quarta-feira
const org = (...ausencias: Ausencia[]): Organizacao => ({ pessoas: PESSOAS, ausencias })
const dados = (valor: number, extra: Partial<Dados> = {}): Dados => ({ titulo: 'Bancada de trabalho', justificacao: '', valor, departamento: 'Operações', categoria: 'Equipamento', ...extra })
const exemplo = criarExemplo(AGORA)
const [compras, deslocacoes, contratos] = exemplo.fluxos.map((f) => f.rascunho) as [Desenho, Desenho, Desenho]

/** Um pedido de brincar na mão: guarda os acontecimentos e deixa agir por nome. */
function pedido(d: Desenho, por: string, valor: number, o = org(), quando = AGORA, extra: Partial<Dados> = {}) {
  let eventos: Evento[] = executar([], { tipo: 'submeter', pedido: 'P1', fluxo: 'x', versao: 1, por, dados: dados(valor, extra) }, d, o, quando)
  let agora = quando
  return {
    get p() { return reconstruir(eventos) },
    get eventos() { return eventos },
    com: () => pendentes(reconstruir(eventos)).map((t) => t.pessoa),
    decidir(quem: string, decisao: 'aprovar' | 'recusar' | 'devolver' = 'aprovar', comentario = 'Motivo') {
      const p = reconstruir(eventos)
      const t = pendentes(p).find((x) => x.pessoa === quem) ?? pendentes(p)[0] ?? p.tarefas.at(-1)!
      eventos = [...eventos, ...executar(eventos, { tipo: 'decidir', tarefa: t.id, por: quem, decisao, comentario }, d, o, agora)]
      return this
    },
    reenviar(quem: string, valor2: number) { eventos = [...eventos, ...executar(eventos, { tipo: 'reenviar', por: quem, dados: dados(valor2) }, d, o, agora)]; return this },
    esperar(ate: Date, novo = o) { eventos = [...eventos, ...passarTempo(eventos, d, novo, agora, ate)]; agora = ate; o = novo; return this },
  }
}

describe('percurso', () => {
  test('até ao limite basta o superior; acima passa por compras, controlo e administração', () => {
    const pequeno = pedido(compras, 'lara', 1000).decidir('ines')
    expect(pequeno.p).toMatchObject({ situacao: 'aprovado', percurso: ['n1', 'n2', 'n3', 'n7', 'n8'] })
    const grande = pedido(compras, 'lara', 10000.01).decidir('ines')
    expect(grande.com()).toEqual(['tiago', 'marta'])
    grande.decidir('marta')
    expect(grande.com()).toEqual(['tiago'])
    grande.decidir('tiago')
    expect(grande.com()).toEqual(['helena'])
    expect(grande.decidir('helena').p.situacao).toBe('aprovado')
  })
  test('quando basta um, a primeira aprovação dispensa os outros e uma recusa isolada não encerra', () => {
    const a = pedido(deslocacoes, 'lara', 900).decidir('ines').decidir('rui')
    expect(a.p.situacao).toBe('aprovado')
    expect(a.p.tarefas.find((t) => t.pessoa === 'marta')!.situacao).toBe('dispensada')
    const b = pedido(deslocacoes, 'lara', 900).decidir('ines').decidir('rui', 'recusar')
    expect(b.p.situacao).toBe('em_curso')
    expect(b.decidir('marta', 'recusar').p.situacao).toBe('recusado')
  })
  test('quando todos têm de aprovar, uma recusa encerra', () => {
    const a = pedido(compras, 'lara', 5000).decidir('ines').decidir('tiago', 'recusar')
    expect(a.p.situacao).toBe('recusado')
    expect(a.com()).toEqual([])
  })
  test('devolver para correção recomeça o percurso com os dados novos', () => {
    const a = pedido(compras, 'lara', 5000).decidir('ines').decidir('tiago', 'devolver')
    expect(a.p.situacao).toBe('devolvido')
    expect(() => a.reenviar('ines', 900)).toThrow('Só quem fez o pedido')
    a.reenviar('lara', 900)
    expect(a.p).toMatchObject({ situacao: 'em_curso', volta: 2, dados: { valor: 900 } })
    expect(a.decidir('ines').p.situacao).toBe('aprovado')
  })
})

describe('quem decide', () => {
  test('ninguém aprova o próprio pedido, em nenhum fluxo e para nenhum valor', () => {
    for (const d of [compras, deslocacoes, contratos]) for (const q of PESSOAS) for (const valor of [40, 900, 5000, 20000]) for (const categoria of ['Software', 'Equipamento']) {
      const s = simular(d, org(), q.id, dados(valor, { categoria }), AGORA)
      expect(s.passos.flatMap((p) => p.decisores.map((x) => x.pessoa))).not.toContain(q.id)
      expect(s.bloqueado).toBeNull()
    }
  })
  test('só decide quem tem a tarefa, uma vez, e a recusa exige motivo', () => {
    const a = pedido(compras, 'lara', 500)
    expect(() => a.decidir('tiago')).toThrow('Esta decisão está com Inês Carmo.')
    expect(() => a.decidir('lara')).toThrow('Ninguém pode decidir o seu próprio pedido.')
    expect(() => a.decidir('ines', 'recusar', ' ')).toThrow('Explique o motivo')
    a.decidir('ines')
    expect(() => a.decidir('ines')).toThrow('já não está à espera')
  })
  test('ausência passa a decisão ao delegado, segue cadeias e não anda em círculos', () => {
    const aus = (pessoa: string, delegado: string): Ausencia => ({ pessoa, delegado, de: '2026-10-12', ate: '2026-10-16' })
    expect(pedido(compras, 'lara', 500, org(aus('ines', 'vasco'))).p.tarefas[0]).toMatchObject({ pessoa: 'vasco', titular: 'ines', motivo: 'delegacao' })
    expect(pedido(compras, 'lara', 500, org(aus('ines', 'vasco'), aus('vasco', 'tiago'))).com()).toEqual(['tiago'])
    // Delegação circular: cai no substituto do desenho, a direção financeira.
    expect(pedido(compras, 'lara', 500, org(aus('ines', 'vasco'), aus('vasco', 'ines'))).p.tarefas[0]).toMatchObject({ pessoa: 'rui', motivo: 'substituto' })
    // O delegado é quem fez o pedido: não pode decidir.
    expect(pedido(compras, 'lara', 500, org(aus('ines', 'lara'))).com()).toEqual(['rui'])
  })
  test('em paralelo, a mesma pessoa não conta por duas funções', () => {
    const o = org({ pessoa: 'marta', delegado: 'tiago', de: '2026-10-12', ate: '2026-10-16' })
    const com = pedido(compras, 'lara', 5000, o).decidir('ines').com()
    expect(com[0]).toBe('tiago')
    expect(new Set(com).size).toBe(2)
  })
  test('sem ninguém disponível o pedido fica bloqueado e retoma sozinho', () => {
    const so: Desenho = { nos: compras.nos.map((n) => (n.id === 'n2' ? { ...n, substituto: '' } as No : n)), ligacoes: compras.ligacoes }
    const o = org({ pessoa: 'ines', delegado: 'lara', de: '2026-10-12', ate: '2026-10-16' }, { pessoa: 'helena', delegado: 'lara', de: '2026-10-12', ate: '2026-10-15' })
    const a = pedido(so, 'lara', 500, o)
    expect(a.p.situacao).toBe('bloqueado')
    a.esperar(new Date(2026, 9, 16, 9))
    expect(a.p.situacao).toBe('em_curso')
    expect(a.com()).toEqual(['helena'])
  })
})

describe('prazos', () => {
  test('dias úteis saltam fins de semana e feriados portugueses', () => {
    expect(diaISO(pascoa(2026))).toBe('2026-04-05')
    expect(diaUtil(new Date(2026, 3, 3))).toBe(false) // Sexta-feira Santa
    expect(diaUtil(new Date(2026, 5, 4))).toBe(false) // Corpo de Deus
    expect(diaISO(maisDiasUteis(new Date(2026, 9, 2, 10), 1))).toBe('2026-10-06') // sexta, fim de semana, 5 de outubro
  })
  test('um prazo vencido sobe na hierarquia, com data do vencimento, até ao topo', () => {
    const a = pedido(compras, 'lara', 500).esperar(new Date(2026, 9, 30, 18))
    const passagens = a.eventos.filter((e) => e.tipo === 'venceu' || e.tipo === 'passou').map((e) => [e.tipo, diaISO(new Date(e.em))])
    expect(passagens).toEqual([['venceu', '2026-10-16'], ['passou', '2026-10-16'], ['venceu', '2026-10-20']])
    expect(a.p.tarefas[0]).toMatchObject({ pessoa: 'helena', vencida: true, motivo: 'escalada' })
    expect(() => a.decidir('ines')).toThrow('Esta decisão está com Helena Prates.')
    expect(a.decidir('helena').p.situacao).toBe('aprovado')
  })
  test('avançar de uma vez ou dia a dia dá exatamente o mesmo registo', () => {
    const o = org({ pessoa: 'ines', delegado: 'vasco', de: '2026-10-15', ate: '2026-10-20' })
    const fim = new Date(2026, 10, 6, 10)
    const deUmaVez = pedido(compras, 'lara', 5000, o).esperar(fim)
    const aosPoucos = pedido(compras, 'lara', 5000, o)
    for (let d = new Date(AGORA); d <= fim; d = new Date(d.getTime() + 5 * 3_600_000)) aosPoucos.esperar(d)
    expect(aosPoucos.esperar(fim).eventos).toEqual(deUmaVez.eventos)
    expect(deUmaVez.eventos.some((e) => e.tipo === 'passou' && e.razao === 'ausencia')).toBe(true)
  })
  test('uma ausência marcada agora passa logo o que estava pendente', () => {
    const a = arq.mudarAusencias({ ...exemplo, org: org() }, [{ pessoa: 'vasco', delegado: 'ines', de: '2026-10-14', ate: '2026-10-20' }])
    expect(a.pedidos.map(reconstruir).find((p) => p.dados.titulo.startsWith('Tablets'))!.tarefas[0]!.pessoa).toBe('ines')
  })
})

describe('versões', () => {
  test('um pedido em curso continua no desenho em que foi submetido', () => {
    let a = arq.submeter(exemplo, 'compras', 'lara', dados(1500)).arquivo
    const id = reconstruir(a.pedidos.at(-1)!).id
    const novo = alterar(a.fluxos[0]!.rascunho, { ...(a.fluxos[0]!.rascunho.nos.find((n) => n.id === 'n3') as Extract<No, { tipo: 'condicao' }>), valor: '9000' })
    a = arq.publicar(arq.guardarRascunho(a, 'compras', novo), 'compras')
    expect(a.fluxos[0]!.versoes.map((v) => v.numero)).toEqual([1, 2, 3])
    const agir = (arquivo: arq.Arquivo, pedido: string) => arq.agir(arquivo, pedido, { tipo: 'decidir', tarefa: pendentes(reconstruir(arquivo.pedidos.find((e) => reconstruir(e).id === pedido)!))[0]!.id, por: 'ines', decisao: 'aprovar', comentario: '' })
    expect(reconstruir(agir(a, id).pedidos.at(-1)!)).toMatchObject({ versao: 2, no: 'n4' })
    const outro = arq.submeter(a, 'compras', 'lara', dados(1500))
    expect(reconstruir(agir(outro.arquivo, outro.pedido).pedidos.at(-1)!)).toMatchObject({ versao: 3, situacao: 'aprovado' })
    expect(a.fluxos[0]!.versoes[1]!.nos.find((n) => n.id === 'n3')).toMatchObject({ valor: '1000' })
  })
  test('o registo só cresce: nenhuma ação altera o que já lá estava', () => {
    const antes = JSON.stringify(exemplo.pedidos)
    const depois = arq.avancar(exemplo, new Date(2026, 10, 20))
    expect(JSON.stringify(exemplo.pedidos)).toBe(antes)
    exemplo.pedidos.forEach((e, i) => expect(depois.pedidos[i]!.slice(0, e.length)).toEqual(e))
  })
})

describe('validação do desenho', () => {
  const textos = (d: Desenho) => validar(d, org(), AGORA).map((p) => `${p.nivel} ${p.no ?? ''} ${p.texto}`)
  test('os três modelos não têm erros nem avisos por resolver', () => {
    expect(textos(compras)).toEqual([])
    expect(textos(contratos)).toEqual([])
    expect(textos(deslocacoes)).toEqual([expect.stringContaining('sem nenhuma aprovação')])
  })
  test('ciclo, ramo sem saída, condição sem alternativa e passo inacessível apontam o passo certo', () => {
    const roda = { ...compras, ligacoes: compras.ligacoes.map((l) => (l.de === 'n6' ? { ...l, para: 'n4' } : l)) }
    expect(ciclo(roda)).toEqual(['n4', 'n5', 'n6'])
    expect(textos(roda)).toEqual([expect.stringMatching(/^erro n6 O fluxo anda em círculo/)])
    expect(textos(desligar(compras, 'n6', 'seguinte'))).toEqual([expect.stringMatching(/^erro n6 Depois de "Administração"/)])
    expect(textos(desligar(compras, 'n3', 'nao'))).toEqual([expect.stringMatching(/^erro n3 .*quando não se verifica/)])
    const solto = inserir(compras, 'notificacao').desenho
    expect(textos(solto)).toEqual([expect.stringMatching(/^erro n9 Depois de/), expect.stringMatching(/^erro n9 Nenhum caminho/)])
  })
  test('avisa de ramos impossíveis e de pedidos que ficariam sem decisor', () => {
    const n5 = compras.nos.find((n) => n.id === 'n5') as Extract<No, { tipo: 'condicao' }>
    expect(textos(alterar(compras, { ...n5, valor: '800' }))).toEqual([expect.stringMatching(/^aviso n5 A saída "Se não".*nunca acontece/)])
    const n2 = compras.nos.find((n) => n.id === 'n2') as Extract<No, { tipo: 'aprovacao' }>
    expect(textos(alterar(compras, { ...n2, substituto: '' }))).toEqual([expect.stringMatching(/^aviso n2 Num pedido de Helena Prates/)])
  })
  test('um desenho com erros não se publica', () => {
    const a = arq.guardarRascunho(exemplo, 'compras', desligar(compras, 'n6', 'seguinte'))
    expect(() => arq.publicar(a, 'compras')).toThrow('Corrija os erros')
  })
})

describe('edição do desenho', () => {
  test('inserir a meio e retirar volta ao mesmo desenho', () => {
    const { desenho, id } = inserir(compras, 'aprovacao', 'n4')
    expect(desenho.ligacoes).toContainEqual({ de: id, saida: 'seguinte', para: 'n5' })
    expect(validar(desenho, org(), AGORA).filter((p) => p.nivel === 'erro')).toEqual([])
    expect(igual(retirar(desenho, id), compras)).toBe(true)
  })
  test('ligações inválidas são ignoradas e cada saída tem um só destino', () => {
    expect(ligar(compras, { de: 'n2', saida: 'seguinte', para: 'n1' })).toBe(compras)
    expect(ligar(compras, { de: 'n2', saida: 'sim', para: 'n4' })).toBe(compras)
    const d = ligar(compras, { de: 'n2', saida: 'seguinte', para: 'n4' })
    expect(d.ligacoes.filter((l) => l.de === 'n2')).toEqual([{ de: 'n2', saida: 'seguinte', para: 'n4' }])
  })
  test('arrumar não sobrepõe passos e põe cada um abaixo dos anteriores', () => {
    for (const d of [compras, deslocacoes, contratos]) {
      const a = arrumar(d)
      const pos = new Map(a.nos.map((n) => [n.id, n]))
      for (const l of a.ligacoes) expect(pos.get(l.para)!.y).toBeGreaterThan(pos.get(l.de)!.y)
      for (const m of a.nos) for (const n of a.nos) if (m !== n && m.y === n.y) expect(Math.abs(m.x - n.x)).toBeGreaterThanOrEqual(264)
    }
  })
})

test('os dados de exemplo mostram as situações principais em qualquer dia do ano', () => {
  for (let i = 0; i < 366; i += 13) {
    const a = criarExemplo(new Date(2026, 0, 1 + i, 15))
    const s = a.pedidos.map(reconstruir)
    expect(new Set(s.map((p) => p.situacao))).toEqual(new Set(['aprovado', 'recusado', 'devolvido', 'em_curso']))
    expect(s.some((p) => p.fluxo === 'compras' && p.versao === 1 && p.situacao === 'em_curso')).toBe(true)
    expect(a.pedidos.flat().some((e) => e.tipo === 'passou' && e.razao === 'prazo')).toBe(true)
  }
})
