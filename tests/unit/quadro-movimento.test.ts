import { describe, expect, it } from 'vitest'
import type { Coluna, Tarefa } from '../../server/esquemas'
import { alvoEm, passo, planejar } from '../../src/projects/quadro/movimento'

const t = (id: string, coluna: Coluna, ordem: number): Tarefa => ({ id, coluna, ordem, titulo: id, descricao: '', prioridade: 'media', criadaEm: '', atualizadaEm: '', versao: 1 })
const lista = [t('a', 'afazer', 10), t('b', 'afazer', 20), t('c', 'afazer', 30), t('d', 'feito', 5)]

describe('planejar', () => {
  it('põe entre vizinhos com um número intermediário', () => {
    expect(planejar(lista, 'c', { coluna: 'afazer', antesDe: 'b' })).toEqual([{ id: 'c', mudanca: { ordem: 15 } }])
  })
  it('põe no começo e no fim, trocando de coluna', () => {
    const [ini] = planejar(lista, 'd', { coluna: 'afazer', antesDe: 'a' })
    expect(ini!.mudanca.coluna).toBe('afazer')
    expect(ini!.mudanca.ordem).toBeLessThan(10)
    expect(planejar(lista, 'd', { coluna: 'afazer', antesDe: null })[0]!.mudanca.ordem).toBeGreaterThan(30)
    expect(planejar(lista, 'a', { coluna: 'fazendo', antesDe: null })).toHaveLength(1)
  })
  it('não gera mudança quando fica no mesmo lugar', () => {
    expect(planejar(lista, 'b', { coluna: 'afazer', antesDe: 'c' })).toEqual([])
    expect(planejar(lista, 'b', { coluna: 'afazer', antesDe: 'b' })).toEqual([])
    expect(planejar(lista, 'c', { coluna: 'afazer', antesDe: null })).toEqual([])
  })
  it('vizinho que sumiu equivale ao fim', () => {
    expect(planejar(lista, 'a', { coluna: 'afazer', antesDe: 'zz' })[0]!.mudanca.ordem).toBeGreaterThan(30)
  })
  it.each([[1, 1], [1, 1 + Number.EPSILON], [1e9 - 1, 1e9]])('renumera a coluna quando não há número livre entre %d e %d', (x, y) => {
    const cheia = [t('a', 'afazer', x), t('b', 'afazer', y), t('c', 'feito', 1)]
    for (const antesDe of ['b', null]) {
      const plano = planejar(cheia, 'c', { coluna: 'afazer', antesDe })
      const depois = cheia.map((k) => ({ ...k, ...plano.find((p) => p.id === k.id)?.mudanca }))
      const ids = depois.filter((k) => k.coluna === 'afazer').sort((p, q) => p.ordem - q.ordem).map((k) => k.id)
      expect(ids).toEqual(antesDe ? ['a', 'c', 'b'] : ['a', 'b', 'c'])
      if (antesDe) expect(new Set(depois.map((k) => `${k.coluna}${k.ordem}`)).size).toBe(3)
      expect(Math.max(...depois.map((k) => k.ordem))).toBeLessThanOrEqual(1e9)
    }
  })
  it('aguenta cem inserções no mesmo ponto', () => {
    let atual = [t('a', 'afazer', 1), t('b', 'afazer', 2)]
    for (let i = 0; i < 100; i++) {
      atual.push(t(`n${i}`, 'feito', i))
      const plano = planejar(atual, `n${i}`, { coluna: 'afazer', antesDe: 'b' })
      atual = atual.map((k) => ({ ...k, ...plano.find((p) => p.id === k.id)?.mudanca }))
    }
    const ids = [...atual].sort((p, q) => p.ordem - q.ordem).map((k) => k.id)
    expect(ids).toEqual(['a', ...Array.from({ length: 100 }, (_, i) => `n${i}`), 'b'])
  })
})

describe('passo do teclado', () => {
  it('sobe, desce e para nas pontas', () => {
    expect(passo(lista, 'b', { coluna: 'afazer', antesDe: 'c' }, 'cima')).toEqual({ coluna: 'afazer', antesDe: 'a' })
    expect(passo(lista, 'b', { coluna: 'afazer', antesDe: 'c' }, 'baixo')).toEqual({ coluna: 'afazer', antesDe: null })
    expect(passo(lista, 'b', { coluna: 'afazer', antesDe: null }, 'baixo')).toBeNull()
    expect(passo(lista, 'a', { coluna: 'afazer', antesDe: 'b' }, 'cima')).toBeNull()
  })
  it('troca de coluna mantendo a altura possível', () => {
    expect(passo(lista, 'c', { coluna: 'afazer', antesDe: null }, 'direita')).toEqual({ coluna: 'fazendo', antesDe: null })
    expect(passo(lista, 'a', { coluna: 'fazendo', antesDe: null }, 'direita')).toEqual({ coluna: 'feito', antesDe: 'd' })
    expect(passo(lista, 'a', { coluna: 'afazer', antesDe: 'b' }, 'esquerda')).toBeNull()
  })
})

it('alvoEm escolhe a primeira tarefa cujo meio está abaixo do ponteiro', () => {
  const caixas = [{ id: 'a', meio: 50 }, { id: 'b', meio: 150 }]
  expect(alvoEm(10, caixas)).toBe('a')
  expect(alvoEm(60, caixas)).toBe('b')
  expect(alvoEm(200, caixas)).toBeNull()
})
