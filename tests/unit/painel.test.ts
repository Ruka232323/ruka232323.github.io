import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { buscar, condicao, marcas } from '../../src/projects/painel/dados'

const esquema = z.object({ v: z.number() })
const armazem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
const responde = (corpo: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch

describe('Painel', () => {
  it('usa a última leitura guardada, com a data, quando a fonte cai', async () => {
    const a = armazem()
    const agora = () => new Date('2026-01-02T03:04:05Z')
    expect(await buscar('https://x/', esquema, { armazem: a, fetch: responde({ v: 1 }), agora })).toEqual({ dados: { v: 1 } })
    expect(await buscar('https://x/', esquema, { armazem: a, fetch: responde({}, 503) })).toEqual({ dados: { v: 1 }, salvoEm: '2026-01-02T03:04:05.000Z' })
  })
  it('recusa resposta fora do formato e não a guarda', async () => {
    const a = armazem()
    await expect(buscar('https://x/', esquema, { armazem: a, fetch: responde({ v: 'um' }) })).rejects.toThrow()
    await expect(buscar('https://x/', esquema, { armazem: a, fetch: responde({}, 500) })).rejects.toThrow('HTTP 500')
  })
  it('ignora cópia guardada corrompida', async () => {
    const a = armazem()
    a.setItem('painel:https://x/', '{"em":"ontem"')
    await expect(buscar('https://x/', esquema, { armazem: a, fetch: responde({}, 500) })).rejects.toThrow('HTTP 500')
  })
  it.each([[5.41, 5.93], [0.0061, 0.0069], [100, 100], [-3, 12]])('as marcas do eixo cobrem de %s a %s', (a, b) => {
    const m = marcas(a, b)
    expect(m[0]!).toBeLessThanOrEqual(a)
    expect(m.at(-1)!).toBeGreaterThanOrEqual(b)
    expect(m.length).toBeGreaterThanOrEqual(3)
    expect(m.length).toBeLessThanOrEqual(8)
  })
  it('traduz códigos de tempo', () => {
    expect(condicao(0).pt).toBe('Céu limpo')
    expect(condicao(95).en).toBe('Thunderstorms')
  })
})
