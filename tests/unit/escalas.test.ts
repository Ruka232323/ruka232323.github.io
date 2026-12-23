import iniciar, { type Highs } from 'highs'
import { beforeAll, describe, expect, it } from 'vitest'
import { semente } from '../../src/comum/ui'
import { avaliar, cobertura, explicarFaltas, repartir } from '../../src/projetos/escalas/avaliacao'
import { celula, escalaCsv } from '../../src/projetos/escalas/csv'
import { cenario, deLinhas, otimizadaNormal, rascunho } from '../../src/projetos/escalas/dados'
import { PESO_FALTA } from '../../src/projetos/escalas/modelo'
import { otimizar } from '../../src/projetos/escalas/otimizador'
import { FUNCOES, SEMANA, TURNOS, chave, type Escala, type Pessoa, type Problema, type Turno } from '../../src/projetos/escalas/tipos'
import { conflitosDosFixos, verificar, verificarPessoa } from '../../src/projetos/escalas/verificador'

let highs: Highs
beforeAll(async () => { highs = await iniciar() })
const SEM = new Set<string>()
const pessoa = (x: Partial<Pessoa> = {}): Pessoa => ({ id: 'a', nome: 'Ana', contrato: 40, mensal: 1040, competencias: [], ausente: [], indisponivel: [], prefere: null, folgaPedida: [], anterior: { turnoDomingo: null, diasSeguidos: 0 }, ...x })
const REGRAS = { maxSeguidos: 5, turnoSoMudaAposFolga: false, horasExtra: true } as const
const linha = (s: string) => deLinhas({ a: s }).a!
const regras = (s: string, p = pessoa(), r: Problema['regras'] = REGRAS) => verificarPessoa(p, linha(s), r).map((v) => v.regra)
const faltaPesada = (pr: Problema, e: Escala) => cobertura(pr, e).reduce((s, c) => s + FUNCOES.reduce((t, f) => t + c.falta[f] * PESO_FALTA[f], 0), 0)

describe('verificador de regras', () => {
  it('aceita uma semana normal', () => expect(regras('MMMMM..')).toEqual([]))
  it('exige 11 horas entre dias', () => {
    expect(regras('FM.....')).toEqual(['descanso-diario'])
    expect(regras('FT.....')).toEqual([])
    expect(regras('M......', pessoa({ anterior: { turnoDomingo: 'fecho', diasSeguidos: 1 } }))).toEqual(['descanso-diario'])
  })
  it('exige uma folga com 35 horas seguidas', () => {
    expect(regras('TTTTTTT', pessoa(), { ...REGRAS, maxSeguidos: 6 })).toContain('descanso-semanal')
    // Fecho até às 22h, um dia livre e entrada às 8h: são só 34 horas.
    expect(regras('TTFFF.M')).toEqual(['descanso-semanal'])
    expect(regras('TTFFF.T')).toEqual([])
  })
  it('conta os dias seguidos da semana anterior', () => {
    const p = pessoa({ anterior: { turnoDomingo: 'manha', diasSeguidos: 3 } })
    expect(regras('MM.MM..', p)).toEqual([])
    expect(regras('MMM.M..', p)).toEqual(['dias-seguidos'])
  })
  it('só deixa mudar de turno depois da folga, quando a regra se aplica', () => {
    const r = { ...REGRAS, turnoSoMudaAposFolga: true }
    expect(regras('MMTT...', pessoa(), r)).toEqual(['mudanca-turno'])
    expect(regras('MM.TT..', pessoa(), r)).toEqual([])
  })
  it('respeita ausências, indisponibilidades e trabalho suplementar', () => {
    expect(regras('M......', pessoa({ ausente: [0] }))).toEqual(['ausente'])
    expect(regras('F......', pessoa({ indisponivel: [{ dia: 0, turno: 'fecho' }] }))).toEqual(['indisponivel'])
    expect(regras('MMMM.MM', pessoa(), { ...REGRAS, horasExtra: false })).toEqual(['suplementar'])
  })
  it('tirar um turno nunca cria uma violação nova', () => {
    const r = semente(5)
    for (let n = 0; n < 3000; n++) {
      const p = pessoa({ contrato: [40, 30, 20][Math.floor(r() * 3)] as 40, anterior: r() < 0.5 ? { turnoDomingo: TURNOS[Math.floor(r() * 3)]!, diasSeguidos: 1 + Math.floor(r() * 5) } : { turnoDomingo: null, diasSeguidos: 0 } })
      const l = SEMANA.map((): Turno | null => (r() < 0.3 ? null : TURNOS[Math.floor(r() * 3)]!))
      const reg = { maxSeguidos: r() < 0.5 ? 5 : 6, turnoSoMudaAposFolga: r() < 0.5, horasExtra: r() < 0.5 } as const
      if (verificarPessoa(p, l, reg).length) continue
      for (const d of SEMANA) expect(verificarPessoa(p, l.map((t, i) => (i === d ? null : t)), reg)).toEqual([])
    }
  })
})

describe('cobertura por função', () => {
  it('troca quem tem duas competências para preencher mais um lugar', () => {
    const a = pessoa({ id: 'a', competencias: ['responsavel', 'caixa'] }), b = pessoa({ id: 'b', competencias: ['responsavel'] })
    expect(repartir([a, b], { responsavel: 1, caixa: 1, atendimento: 0 })).toEqual({ falta: { responsavel: 0, caixa: 0, atendimento: 0 }, funcoes: { a: 'caixa', b: 'responsavel' } })
  })
  it('explica a falta com a função, o turno e o motivo de cada pessoa', () => {
    const pr = cenario('normal')
    const e = structuredClone(otimizadaNormal)
    for (const p of pr.equipa) if (p.competencias.includes('responsavel') && e[p.id]![5] === 'fecho') e[p.id]![5] = null
    const f = explicarFaltas(pr, e).find((x) => x.funcao === 'responsavel')!
    expect(f.texto).toBe('Falta 1 responsável no fecho de sábado')
    expect(f.porque.length).toBeGreaterThan(0)
  })
})

describe('otimizador', () => {
  it('a escala com que a página abre cumpre tudo, e o rascunho não', () => {
    const pr = cenario('normal')
    expect(verificar(pr, otimizadaNormal)).toEqual([])
    expect(avaliar(pr, otimizadaNormal)).toMatchObject({ faltas: 0, horasExtra: 0 })
    expect(verificar(pr, rascunho).length).toBeGreaterThan(5)
  })

  it.each([['normal', false], ['baixas', false], ['promocao', false], ['baixas', true]] as const)('cenário %s: passa no verificador e os pontos do modelo são os da avaliação', (nome, turnos) => {
    const pr = cenario(nome)
    pr.regras.turnoSoMudaAposFolga = turnos
    const r = otimizar(highs, pr, rascunho, SEM, 12)!
    expect(verificar(pr, r.escala)).toEqual([])
    expect(faltaPesada(pr, r.escala)).toBe(r.faltas)
    expect(avaliar(pr, r.escala).pontos).toBeCloseTo(r.pontos, 4)
    if (nome === 'baixas') expect(explicarFaltas(pr, r.escala).filter((f) => f.funcao === 'responsavel').length).toBe(2)
  }, 20_000)

  it('não encontra melhor do que a escala com que a página abre', () => {
    const pr = cenario('normal'), r = otimizar(highs, pr, otimizadaNormal, SEM, 30)!
    expect(r.pontos).toBe(avaliar(pr, otimizadaNormal).pontos)
  }, 45_000)

  it('mantém os turnos fixados e recusa fixos que violam regras', () => {
    const pr = cenario('normal')
    pr.regras.turnoSoMudaAposFolga = false
    const e = { ...otimizadaNormal, p01: linha('F......') }
    const r = otimizar(highs, pr, e, new Set([chave('p01', 0), chave('p01', 2)]), 12)!
    expect(r.escala.p01![0]).toBe('fecho')
    expect(r.escala.p01![2]).toBeNull()
    expect(verificar(pr, r.escala)).toEqual([])
    const mau = { ...otimizadaNormal, p01: linha('FM.....') }, fixos = new Set([chave('p01', 0), chave('p01', 1)])
    expect(conflitosDosFixos(pr, mau, fixos).map((v) => v.regra)).toEqual(['descanso-diario'])
    expect(otimizar(highs, pr, mau, fixos, 12)).toBeNull()
  }, 20_000)

  it('iguala a pesquisa de todas as combinações em problemas pequenos', () => {
    const r = semente(11)
    for (let caso = 0; caso < 25; caso++) {
      const dias = [0, 1, 2], fora = [3, 4, 5, 6]
      const equipa = ['a', 'b'].map((id) => pessoa({
        id, nome: id, contrato: [40, 30, 20][Math.floor(r() * 3)] as 40, competencias: r() < 0.6 ? ['responsavel'] : ['caixa'], ausente: fora, prefere: TURNOS[Math.floor(r() * 3)]!,
        folgaPedida: r() < 0.5 ? [Math.floor(r() * 3)] : [], anterior: r() < 0.6 ? { turnoDomingo: TURNOS[Math.floor(r() * 3)]!, diasSeguidos: 1 + Math.floor(r() * 5) } : { turnoDomingo: null, diasSeguidos: 0 },
      }))
      const pr: Problema = {
        ...cenario('normal'), equipa, regras: { maxSeguidos: r() < 0.5 ? 5 : 6, turnoSoMudaAposFolga: r() < 0.5, horasExtra: r() < 0.7 },
        necessidade: SEMANA.map((d) => Object.fromEntries(TURNOS.map((t) => [t, { responsavel: d < 3 && r() < 0.35 ? 1 : 0, caixa: d < 3 && r() < 0.3 ? 1 : 0, atendimento: d < 3 && r() < 0.3 ? 1 : 0 }])) as Problema['necessidade'][number]),
      }
      const semanas = Array.from({ length: 4 ** dias.length }, (_, n) => SEMANA.map((d) => (d < 3 ? ([null, ...TURNOS] as const)[Math.floor(n / 4 ** d) % 4]! : null)))
      const [as, bs] = equipa.map((p) => semanas.filter((l) => !verificarPessoa(p, l, pr.regras).length)) as [(Turno | null)[][], (Turno | null)[][]]
      let melhor = [Infinity, Infinity]
      for (const a of as) for (const b of bs) {
        const e = { a, b }, f = faltaPesada(pr, e)
        if (f > melhor[0]!) continue
        const q = avaliar(pr, e).pontos
        if (f < melhor[0]! || q < melhor[1]!) melhor = [f, q]
      }
      const s = otimizar(highs, pr, { a: linha('.......'), b: linha('.......') }, SEM, 10)!
      expect([s.faltas, avaliar(pr, s.escala).pontos], `caso ${caso}`).toEqual(melhor)
      expect(verificar(pr, s.escala)).toEqual([])
    }
  }, 50_000)
})

describe('exportação', () => {
  it('neutraliza fórmulas e escapa separadores', () => {
    expect(celula('=1+1')).toBe("'=1+1")
    expect(celula('a;b')).toBe('"a;b"')
    const pr = cenario('normal')
    pr.equipa[0]!.nome = '@soma'
    const csv = escalaCsv(pr, otimizadaNormal, avaliar(pr, otimizadaNormal))
    expect(csv.split('\r\n')).toHaveLength(16)
    expect(csv).toContain("'@soma;40;")
    expect(csv).toContain('08:00 às 17:00')
  })
})
