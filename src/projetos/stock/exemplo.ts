import { semente } from '../../comum/ui'
import { segunda, somarSemanas, type Dados, type Evento, type Fornecedor } from './tipos'

const SEMANAS = 156
const fornecedores: Fornecedor[] = [
  { id: 'serra', nome: 'Ferragens Serra Alta', minimo: 250 },
  { id: 'verde', nome: 'Campo Verde Distribuição', minimo: 900 },
  { id: 'clima', nome: 'Climavento', minimo: 900 },
  { id: 'cor', nome: 'Tintas Ria Mansa', minimo: 750 },
  { id: 'luz', nome: 'Eletro Farol', minimo: 200 },
]
type Perfil = { t: 'regular' } | { t: 'sazonal'; pico: number; largura: number; fora: number } | { t: 'subida'; fator: number } | { t: 'intermitente'; prob: number } | { t: 'queda'; fator: number }
const R: Perfil = { t: 'regular' }
const S = (pico: number, largura: number, fora = 0.15): Perfil => ({ t: 'sazonal', pico, largura, fora })
const U = (fator: number): Perfil => ({ t: 'subida', fator })
const Q = (fator: number): Perfil => ({ t: 'queda', fator })
const I = (prob: number): Perfil => ({ t: 'intermitente', prob })
/** Código, nome, fornecedor, custo, prazo em dias, mínimo, múltiplo, vendas médias por semana, perfil, stock em semanas além do prazo. */
const LISTA: [string, string, string, number, number, number, number, number, Perfil, number][] = [
  ['FE-101', 'Parafuso para madeira 4x40, caixa de 200', 'serra', 3.9, 7, 20, 10, 46, R, 2.6],
  ['FE-104', 'Bucha de nylon 8 mm, caixa de 100', 'serra', 2.45, 7, 20, 10, 38, R, 0.6],
  ['FE-118', 'Fechadura de embutir', 'serra', 14.8, 14, 5, 5, 7, R, 6],
  ['FE-122', 'Cadeado 40 mm', 'serra', 5.6, 14, 12, 12, 13, R, 1.9],
  ['FE-131', 'Dobradiça de latão, par', 'serra', 2.9, 14, 24, 12, 19, Q(0.42), 26],
  ['FE-140', 'Caixa de correio exterior', 'serra', 17.5, 21, 4, 2, 1.1, I(0.32), 9],
  ['FE-155', 'Mola de porta hidráulica', 'serra', 31, 21, 2, 1, 0.9, I(0.28), 3],
  ['FE-162', 'Fita métrica 5 m', 'serra', 3.2, 7, 12, 12, 16, R, 3.4],
  ['JA-201', 'Mangueira de jardim 25 m', 'verde', 13.4, 21, 6, 6, 21, S(26, 8), 5],
  ['JA-204', 'Aspersor oscilante', 'verde', 8.7, 21, 6, 6, 13, S(27, 7), 24],
  ['JA-210', 'Substrato universal 50 l', 'verde', 4.6, 10, 40, 20, 62, S(16, 7, 0.3), 2],
  ['JA-215', 'Adubo para relva 5 kg', 'verde', 7.9, 14, 10, 10, 18, S(14, 6, 0.2), 4],
  ['JA-222', 'Tesoura de poda', 'verde', 9.8, 21, 6, 6, 10, S(6, 6, 0.35), 0.5],
  ['JA-230', 'Vaso de barro 30 cm', 'verde', 4.1, 14, 20, 10, 24, S(18, 9, 0.35), 8],
  ['JA-238', 'Saco de lenha 15 kg', 'verde', 3.3, 7, 50, 25, 85, S(1, 8, 0.05), 0.8],
  ['JA-244', 'Rede de sombra 2x5 m', 'verde', 11.2, 28, 5, 5, 6, S(25, 6, 0.05), 30],
  ['JA-251', 'Bomba para lago', 'verde', 46, 28, 2, 1, 0.8, I(0.26), 5],
  ['CL-301', 'Ventoinha de pé', 'clima', 24.5, 35, 10, 5, 19, S(29, 6, 0.04), 7],
  ['CL-305', 'Aquecedor a óleo 2000 W', 'clima', 41, 35, 5, 5, 14, S(1, 7, 0.04), 0.4],
  ['CL-309', 'Desumidificador 12 l', 'clima', 98, 35, 2, 1, 5.5, S(50, 9, 0.12), 2.2],
  ['CL-314', 'Termoventilador', 'clima', 15.9, 28, 10, 10, 22, S(2, 7, 0.06), 1],
  ['CL-320', 'Filtro para ar condicionado', 'clima', 7.4, 21, 10, 10, 15, U(2.3), 1.2],
  ['CL-327', 'Termóstato programável', 'clima', 29, 28, 5, 1, 4.2, U(1.9), 4],
  ['CL-333', 'Comando universal de climatização', 'clima', 8.8, 28, 6, 6, 1.6, I(0.38), 12],
  ['CO-401', 'Tinta plástica branca 15 l', 'cor', 28.5, 10, 6, 6, 27, S(22, 12, 0.6), 1.4],
  ['CO-404', 'Tinta para exterior 5 l', 'cor', 22.4, 10, 6, 6, 14, S(28, 9, 0.3), 5],
  ['CO-409', 'Rolo antigota 22 cm', 'cor', 3.75, 7, 24, 12, 33, R, 0.9],
  ['CO-413', 'Pincel 50 mm', 'cor', 1.95, 7, 24, 12, 41, R, 5.5],
  ['CO-418', 'Fita de pintor 48 mm', 'cor', 1.6, 7, 36, 36, 58, U(1.4), 2.4],
  ['CO-425', 'Massa de reparação 1 kg', 'cor', 3.1, 10, 12, 12, 22, R, 3],
  ['CO-431', 'Verniz marítimo 750 ml', 'cor', 12.9, 14, 6, 6, 8, S(20, 8, 0.25), 11],
  ['CO-440', 'Tinta para piscina 4 l', 'cor', 54, 21, 2, 2, 1.2, I(0.24), 7],
  ['EL-501', 'Lâmpada LED E27 9 W', 'luz', 1.45, 10, 50, 50, 96, U(1.3), 0.7],
  ['EL-505', 'Lâmpada fluorescente compacta', 'luz', 2.2, 10, 20, 20, 30, Q(0.16), 38],
  ['EL-509', 'Extensão tripla 3 m', 'luz', 4.9, 14, 10, 10, 20, R, 3.6],
  ['EL-514', 'Projetor LED 30 W', 'luz', 11.6, 14, 6, 6, 12, U(1.8), 2],
  ['EL-520', 'Tomada inteligente', 'luz', 9.3, 21, 10, 5, 11, U(3.2), 0.3],
  ['EL-526', 'Pilhas AA, embalagem de 8', 'luz', 2.75, 7, 24, 24, 52, S(51, 5, 0.7), 1.6],
  ['EL-533', 'Quadro elétrico de 12 módulos', 'luz', 18.7, 21, 2, 1, 1.4, I(0.36), 2],
  ['EL-540', 'Detetor de fumo', 'luz', 8.1, 21, 5, 5, 6, R, 14],
]
const PROMOCOES = ['FE-162', 'CO-401', 'EL-501', 'CO-409', 'JA-210', 'EL-526', 'EL-514', 'FE-122']

/** Vendas inventadas, terminadas na última semana completa. A época segue o calendário real. */
export function criarExemplo(hoje: string): { dados: Dados; eventos: Evento[] } {
  const inicio = somarSemanas(segunda(hoje), -SEMANAS)
  const eventos: Evento[] = []
  const artigos = LISTA.map(([id, nome, fornecedor, custo, prazoDias, minimo, multiplo, media, perfil, folga], k) => {
    const r = semente(7000 + k * 131)
    const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
    const poisson = (m: number) => { if (m > 40) return Math.max(0, Math.round(m + Math.sqrt(m) * normal())); const l = Math.exp(-m); let n = 0; for (let p = r(); p > l; p *= r()) n++; return n }
    const promos = PROMOCOES.includes(id) ? [18, 41, 70, 93, 122, 145].map((s) => s + Math.floor(r() * 5) - 2) : []
    for (const i of promos) eventos.push({ artigo: id, semana: somarSemanas(inicio, i), tipo: 'promocao', efeito: 1.8 })
    let desvio = 0
    const esperado = (i: number) => {
      const d = new Date(`${somarSemanas(inicio, i)}T00:00:00Z`), semana = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 6048e5
      if (perfil.t === 'sazonal') { const x = Math.abs(((semana - perfil.pico + 78.2) % 52.18) - 26); return media * (perfil.fora + (1 - perfil.fora) * 2.2 * Math.exp(-0.5 * (x / perfil.largura) ** 2)) * (1 + i / 1500) }
      if (perfil.t === 'subida' || perfil.t === 'queda') return media * perfil.fator ** ((i - 78) / 156)
      return media
    }
    const vendas = Array.from({ length: SEMANAS }, (_, i) => {
      if (perfil.t === 'intermitente') return r() < perfil.prob ? 1 + poisson(media / perfil.prob - 1) : 0
      desvio = 0.55 * desvio + 0.07 * normal()
      return poisson(esperado(i) * Math.exp(desvio) * (promos.includes(i) ? 1.6 + r() * 0.5 : 1))
    })
    let stock = 0
    const semanas = prazoDias / 7 + 1 + folga
    for (let i = 0; i < semanas; i++) stock += esperado(SEMANAS + i) * Math.min(1, semanas - i)
    const encomendado = k % 9 === 3 ? Math.ceil(Math.max(minimo, media * 2) / multiplo) * multiplo : 0
    return { id, nome, fornecedor, custo, prazoDias, minimo, multiplo, stock: Math.max(0, Math.round(stock) - encomendado), encomendado, vendas }
  })
  return { dados: { inicio, artigos, fornecedores }, eventos }
}
