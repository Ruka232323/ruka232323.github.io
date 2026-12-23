/**
 * Verifica uma escala contra as regras, a partir das horas reais de entrada e saída.
 * Não partilha nada com o modelo de otimização de propósito: se um dos dois tiver um erro, os testes apanham-no.
 */
import { DIAS, HORARIOS, NOME_TURNO, chave, horasDia, type Escala, type Fixos, type Pessoa, type Problema } from './tipos'

export type Regra = 'descanso-diario' | 'descanso-semanal' | 'dias-seguidos' | 'mudanca-turno' | 'ausente' | 'indisponivel' | 'horas-semana' | 'suplementar'
export const REGRAS: Record<Regra, { nome: string; base: string }> = {
  'descanso-diario': { nome: 'Descanso de 11 horas entre dias', base: 'Código do Trabalho, artigo 214.º' },
  'descanso-semanal': { nome: 'Folga semanal com 35 horas seguidas', base: 'Código do Trabalho, artigos 232.º e 233.º' },
  'mudanca-turno': { nome: 'Mudar de turno só depois da folga', base: 'Código do Trabalho, artigo 221.º, n.º 4' },
  'horas-semana': { nome: 'Máximo de 48 horas com trabalho suplementar', base: 'Código do Trabalho, artigos 203.º e 211.º' },
  ausente: { nome: 'Férias e baixas', base: 'Código do Trabalho, artigos 237.º e 248.º' },
  indisponivel: { nome: 'Indisponibilidade combinada', base: 'Acordo com a pessoa' },
  'dias-seguidos': { nome: 'Máximo de dias seguidos', base: 'Regra da empresa' },
  suplementar: { nome: 'Sem trabalho suplementar', base: 'Regra da empresa' },
}
export interface Violacao { regra: Regra; pessoa: string; dia: number; texto: string }

interface Periodo { dia: number; entrada: number; saida: number }

export function verificarPessoa(p: Pessoa, linha: Escala[string], regras: Problema['regras']): Violacao[] {
  const v: Violacao[] = []
  const acusa = (regra: Regra, dia: number, texto: string) => v.push({ regra, pessoa: p.id, dia, texto })
  const duracao = horasDia(p.contrato)
  // Horas contadas desde a meia-noite de segunda-feira; o domingo anterior fica com valores negativos.
  const periodo = (dia: number, t: NonNullable<(typeof linha)[number]>): Periodo => ({ dia, entrada: dia * 24 + HORARIOS[t][duracao][0], saida: dia * 24 + HORARIOS[t][duracao][1] })
  const periodos: Periodo[] = []
  if (p.anterior.turnoDomingo) periodos.push(periodo(-1, p.anterior.turnoDomingo))
  linha.forEach((t, d) => { if (t) periodos.push(periodo(d, t)) })
  const nesta = periodos.filter((x) => x.dia >= 0)

  for (const { dia } of nesta) {
    if (p.ausente.includes(dia)) acusa('ausente', dia, `${p.nome} está de férias ou baixa ${noDia(dia)}.`)
    const t = linha[dia]!
    if (p.indisponivel.some((i) => i.dia === dia && i.turno === t)) acusa('indisponivel', dia, `${p.nome} não pode fazer ${NOME_TURNO[t].toLowerCase()} ${noDia(dia)}.`)
  }
  for (let i = 1; i < periodos.length; i++) {
    const a = periodos[i - 1]!, b = periodos[i]!
    const descanso = b.entrada - a.saida
    if (descanso < 11) acusa('descanso-diario', b.dia, `${p.nome} descansa ${descanso} horas antes de entrar ${noDia(b.dia)}. O mínimo são 11.`)
    const antes = a.dia < 0 ? p.anterior.turnoDomingo : linha[a.dia]
    if (regras.turnoSoMudaAposFolga && b.dia === a.dia + 1 && antes !== linha[b.dia]) acusa('mudanca-turno', b.dia, `${p.nome} muda de ${NOME_TURNO[antes!].toLowerCase()} para ${NOME_TURNO[linha[b.dia]!].toLowerCase()} ${noDia(b.dia)} sem uma folga pelo meio.`)
  }

  // Descanso semanal: um dia inteiro livre, ligado às 11 horas do descanso diário.
  let maior = 0
  for (let d = 0; d < 7; d++) {
    if (linha[d]) continue
    const antes = periodos.filter((x) => x.dia < d).at(-1)
    const depois = periodos.find((x) => x.dia > d)
    maior = Math.max(maior, (depois?.entrada ?? Infinity) - (antes?.saida ?? -Infinity))
  }
  if (maior === 0) acusa('descanso-semanal', 6, `${p.nome} trabalha os sete dias, sem folga.`)
  else if (maior < 35) acusa('descanso-semanal', linha.indexOf(null), `A folga de ${p.nome} tem ${maior} horas seguidas de descanso. São precisas 35: o dia de folga mais as 11 horas diárias.`)

  let seguidos = p.anterior.diasSeguidos
  linha.forEach((t, d) => {
    seguidos = t ? seguidos + 1 : 0
    if (seguidos === regras.maxSeguidos + 1) acusa('dias-seguidos', d, `${p.nome} chega ao ${seguidos}.º dia seguido de trabalho ${noDia(d)}. O máximo definido é ${regras.maxSeguidos}.`)
  })

  const horas = nesta.length * duracao
  if (horas > 48) acusa('horas-semana', nesta.at(-1)!.dia, `${p.nome} fica com ${horas} horas na semana. O máximo são 48.`)
  const previstos = Math.max(0, 5 - p.ausente.length)
  if (!regras.horasExtra && nesta.length > previstos) acusa('suplementar', nesta.at(-1)!.dia, `${p.nome} trabalha ${nesta.length} dias e o contrato prevê ${previstos}. O trabalho suplementar está desligado.`)
  else if (nesta.length > previstos + 1) acusa('suplementar', nesta.at(-1)!.dia, `${p.nome} tem mais do que um dia de trabalho suplementar na semana.`)
  return v
}

export const noDia = (d: number) => `${d >= 5 ? 'no' : 'na'} ${DIAS[d]}`
export const verificar = (pr: Problema, e: Escala): Violacao[] => pr.equipa.flatMap((p) => verificarPessoa(p, e[p.id]!, pr.regras))

/**
 * Todas as regras rígidas têm a mesma propriedade: tirar um turno nunca cria uma violação.
 * Por isso basta verificar só os turnos fixados para saber se é possível respeitá-los.
 */
export function conflitosDosFixos(pr: Problema, e: Escala, fixos: Fixos): Violacao[] {
  return pr.equipa.flatMap((p) => verificarPessoa(p, e[p.id]!.map((t, d) => (fixos.has(chave(p.id, d)) ? t : null)), pr.regras))
}
