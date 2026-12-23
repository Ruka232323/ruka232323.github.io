/**
 * Confirma um plano a partir das coordenadas, sem usar a matriz nem a simulação do otimizador.
 * Devolve a lista de problemas; vazia quer dizer que o plano é válido.
 */
import type { Problema, Rotas } from './tipos'

export function verificar(pr: Problema, rotas: Rotas): { erros: string[]; km: number; custo: number } {
  const erros: string[] = [], vistas = new Map<number, number>()
  const { fatorEstrada, pausa, maxSeguido, custoKm, custoHora } = pr.parametros
  const estrada = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    if (a === b) return 0
    // Ângulo entre dois vetores unitários: outra fórmula para a mesma distância.
    const v = ({ lat, lng }: typeof a) => { const f = (lat * Math.PI) / 180, l = (lng * Math.PI) / 180; return [Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)] as const }
    const p = v(a), q = v(b)
    const cruz = Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0])
    return Math.round(6371 * Math.atan2(cruz, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) * fatorEstrada * 10) / 10
  }
  const tempo = (km: number) => Math.ceil(km <= 5 ? km * 2 : km <= 25 ? 10 + ((km - 5) * 60) / 55 : 10 + 1200 / 55 + ((km - 25) * 3) / 4)
  let kmTotal = 0, custo = 0
  if (rotas.length > pr.carrinhas.length) erros.push('há mais rotas do que carrinhas')
  rotas.forEach((rota, v) => {
    if (!rota.length) return
    const c = pr.carrinhas[v]
    if (!c) return
    const paragens = rota.map((i) => pr.entregas[i])
    if (paragens.some((e) => !e)) { erros.push(`${c.nome}: entrega desconhecida`); return }
    for (const i of rota) {
      if (vistas.has(i)) erros.push(`entrega ${i} repetida`)
      vistas.set(i, v)
      const presa = pr.fixas[pr.entregas[i]!.id]
      if (presa !== undefined && presa !== v) erros.push(`entrega ${i} fora da carrinha a que está presa`)
    }
    if (paragens.reduce((s, e) => s + e!.peso, 0) > c.capacidade) erros.push(`${c.nome}: excesso de carga`)
    const saida = Math.max(c.inicio, paragens[0]!.abre - tempo(estrada(pr.armazem, paragens[0]!)))
    let relogio = saida, onde: { lat: number; lng: number } = pr.armazem, fezPausa = false, km = 0
    for (const [n, e] of paragens.entries()) {
      const d = estrada(onde, e!)
      km += d
      relogio += tempo(d)
      const seguinte = Math.max(relogio, e!.abre) + e!.descarga + tempo(estrada(e!, paragens[n + 1] ?? pr.armazem))
      if (!fezPausa && seguinte > saida + maxSeguido) { relogio += pausa; fezPausa = true }
      if (relogio < e!.abre) relogio = e!.abre
      if (relogio > e!.fecha) erros.push(`${c.nome}: ${e!.localidade} fora de horário`)
      relogio += e!.descarga
      onde = e!
    }
    const volta = estrada(onde, pr.armazem)
    km += volta
    relogio += tempo(volta)
    if (relogio > c.fim) erros.push(`${c.nome}: regressa depois do horário`)
    kmTotal += km
    custo += km * custoKm + ((relogio - saida) / 60) * custoHora
  })
  return { erros, km: kmTotal, custo }
}
