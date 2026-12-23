import type { Workbook } from 'exceljs'
import { comControlo } from '../../../comum/nif'
import { semAcentos, type Celula } from './tipos'

/** Igual ao de comum/ui, repetido aqui para o Worker não carregar o React. */
function semente(n: number): () => number {
  let a = n
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const NOMES = 'Ana,António,Beatriz,Bruno,Carla,Carlos,Catarina,Cláudia,Cristina,Daniel,David,Diana,Diogo,Eduardo,Fernando,Filipa,Francisco,Gonçalo,Helena,Hugo,Inês,Isabel,João,Joana,Jorge,José,Leonor,Luís,Madalena,Manuel,Margarida,Maria,Mariana,Marta,Miguel,Mónica,Nuno,Patrícia,Paula,Paulo,Pedro,Raquel,Ricardo,Rita,Rosa,Rui,Sandra,Sara,Sílvia,Sofia,Susana,Teresa,Tiago,Vasco,Vera,Vítor'.split(',')
const MEIO = 'Alexandra,Alberto,Isabel,Manuel,Luísa,Filipe,Maria,Miguel,Cristina,José,de Fátima,Henrique'.split(',')
const APELIDOS = 'Abreu,Almeida,Alves,Amaral,Andrade,Antunes,Araújo,Azevedo,Baptista,Barbosa,Barros,Brito,Campos,Cardoso,Carvalho,Castro,Coelho,Correia,Costa,Cruz,Cunha,Dias,Domingues,Duarte,Esteves,Faria,Fernandes,Ferreira,Figueiredo,Fonseca,Freitas,Garcia,Gomes,Gonçalves,Guerreiro,Henriques,Leite,Lopes,Loureiro,Lourenço,Machado,Magalhães,Marques,Martins,Matias,Melo,Mendes,Miranda,Monteiro,Morais,Moreira,Mota,Moura,Nascimento,Neves,Nogueira,Nunes,Oliveira,Pacheco,Paiva,Pereira,Pinheiro,Pinto,Pires,Queirós,Ramos,Rebelo,Reis,Ribeiro,Rocha,Rodrigues,Sá,Salgado,Santos,Silva,Simões,Soares,Sousa,Tavares,Teixeira,Torres,Valente,Vaz,Vicente,Vieira,Xavier'.split(',')
const RUAS = 'das Flores,do Comércio,da Escola,Direita,do Moinho,da Fonte,dos Combatentes,da Igreja,do Forno,das Oliveiras,da Estação,do Pinhal,da Liberdade,do Rio,Nova,da Paz,do Mercado,das Amendoeiras'.split(',')
const TIPOS_RUA = ['Rua', 'Rua', 'Rua', 'Avenida', 'Travessa', 'Largo']
const LUGARES: [string, number][] = [['Coimbra', 3000], ['Coimbra', 3030], ['Figueira da Foz', 3080], ['Lisboa', 1100], ['Lisboa', 1500], ['Porto', 4100], ['Porto', 4200], ['Braga', 4700], ['Aveiro', 3800], ['Leiria', 2400], ['Viseu', 3500], ['Setúbal', 2900], ['Santarém', 2000], ['Évora', 7000], ['Faro', 8000], ['Guimarães', 4800], ['Vila Nova de Gaia', 4400], ['Matosinhos', 4450], ['Almada', 2800], ['Sintra', 2710], ['Covilhã', 6200], ['Pombal', 3100], ['Águeda', 3750]]
const NEGOCIO = ['Construções', 'Transportes', 'Serralharia', 'Padaria', 'Eletricidade', 'Contabilidade', 'Oficina', 'Papelaria']

export const CABECALHOS = ['Código', 'NOME DO CLIENTE', 'Contribuinte', 'Telef.', 'e-mail', 'Morada', 'Cód. Postal', 'Localidade', 'Cliente desde', 'Total compras']
interface Pessoa { nome: string; nif: string; telefone: string; email: string; morada: string; cp: string; localidade: string; data: string; total: number }
export interface Exemplo { cabecalhos: string[]; linhas: Celula[][]; /** Pessoa verdadeira de cada linha: só para medir nos testes. */ verdade: number[] }

export function gerarExemplo(n = 1200, sementeInicial = 2026): Exemplo {
  const u = semente(sementeInicial)
  const um = <T,>(v: readonly T[]) => v[Math.floor(u() * v.length)]!
  const sorte = (p: number) => u() < p
  const digitos = (k: number) => Array.from({ length: k }, () => Math.floor(u() * 10)).join('')
  const limpo = (s: string) => semAcentos(s).toLowerCase().replace(/[^a-z]/g, '')

  const novaPessoa = (): Pessoa => {
    const empresa = sorte(0.1)
    const [p, a, b] = [um(NOMES), um(APELIDOS), um(APELIDOS)]
    const nome = empresa ? `${um(NEGOCIO)} ${a} & ${b}, Lda.` : [p, sorte(0.3) ? um(MEIO) : '', sorte(0.75) ? a : '', sorte(0.15) ? 'da' : '', b].filter(Boolean).join(' ')
    const [localidade, cp] = um(LUGARES)
    const mes = 1 + Math.floor(u() * 12), dia = 1 + Math.floor(u() * 28)
    return {
      nome, localidade, nif: comControlo(empresa ? `51${digitos(6)}` : `2${digitos(7)}`), telefone: sorte(0.8) ? `9${um(['1', '2', '3', '6'])}${digitos(7)}` : `23${digitos(7)}`,
      email: empresa ? `geral@${limpo(a)}${limpo(b)}.example` : `${limpo(p)}.${limpo(b)}${sorte(0.6) ? Math.floor(u() * 99) : ''}@${um(['correio.example', 'mail.example', 'net.example'])}`,
      morada: `${um(TIPOS_RUA)} ${um(RUAS)}, ${1 + Math.floor(u() * 180)}${sorte(0.25) ? `, ${1 + Math.floor(u() * 6)}.º ${um(['Esq.', 'Dto.'])}` : ''}`,
      cp: `${cp + Math.floor(u() * 20)}-${digitos(3)}`, data: `${2012 + Math.floor(u() * 14)}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`, total: Math.round((20 + u() ** 3 * 9000) * 100) / 100,
    }
  }

  const gralha = (s: string) => {
    const i = 1 + Math.floor(u() * Math.max(1, s.length - 2))
    const r = u()
    if (r < 0.35) return s.slice(0, i) + s.slice(i + 1)
    if (r < 0.7 && s[i] !== ' ' && s[i + 1] && s[i + 1] !== ' ') return s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)
    return s.slice(0, i) + s[i] + s.slice(i)
  }
  /** Outra ficha da mesma pessoa, com outro nome escrito e alguns dados em falta ou diferentes. */
  const variante = (p: Pessoa): Pessoa => {
    const ps = p.nome.split(' ')
    let nome = p.nome
    const r = u()
    if (r < 0.22 && ps.length > 2) nome = `${ps[0]} ${ps.at(-1)}`
    else if (r < 0.42) nome = gralha(p.nome)
    else if (r < 0.55) nome = semAcentos(p.nome).replace('Sousa', 'Souza').replace('Luis', 'Luiz').replace('Baptista', 'Batista').replace('Teresa', 'Thereza').replace('Queiros', 'Queiroz')
    else if (r < 0.65 && !p.nome.includes('Lda')) nome = `${ps.at(-1)}, ${ps.slice(0, -1).join(' ')}`
    else if (r < 0.75 && ps.length > 2) nome = `${ps[0]} ${ps[1]![0]}. ${ps.at(-1)}`
    const nif = sorte(0.45) ? p.nif : sorte(0.25) ? p.nif.slice(0, 5) + ((Number(p.nif[5]) + 1) % 10) + p.nif.slice(6) : ''
    const mesmoTelefone = sorte(0.72), mesmoEmail = sorte(0.6)
    const outro = novaPessoa()
    const muda = sorte(0.25)
    return {
      ...p, nome, nif,
      telefone: mesmoTelefone || (!nif && !mesmoEmail) ? p.telefone : sorte(0.5) ? outro.telefone : '',
      email: mesmoEmail ? p.email : sorte(0.4) ? outro.email : '',
      morada: muda ? outro.morada : sorte(0.3) ? p.morada.replace('Rua', 'R.').replace('Avenida', 'Av.') : p.morada, cp: muda ? outro.cp : p.cp, localidade: muda ? outro.localidade : p.localidade,
      data: outro.data, total: outro.total,
    }
  }

  const fichas: { p: Pessoa; id: number }[] = []
  let id = 0
  const duplicados = Math.round(n * 0.09)
  while (fichas.length < n - duplicados) {
    const p = novaPessoa()
    fichas.push({ p, id: id++ })
    // Casos que parecem duplicados e não são.
    if (sorte(0.02)) { const o = novaPessoa(); fichas.push({ p: { ...o, nome: p.nome }, id: id++ }) } // mesmo nome, outra pessoa
    if (sorte(0.02) && !p.nome.includes('Lda')) { const o = novaPessoa(); fichas.push({ p: { ...p, nome: `${o.nome.split(' ')[0]} ${p.nome.split(' ').at(-1)}`, nif: sorte(0.6) ? o.nif : '', email: o.email }, id: id++ }) } // mesma casa e telefone
  }
  fichas.length = n - duplicados
  const originais = fichas.length
  while (fichas.length < n) {
    const o = fichas[Math.floor(u() * originais)]!
    fichas.push({ p: variante(o.p), id: o.id })
    if (sorte(0.15) && fichas.length < n) fichas.push({ p: variante(o.p), id: o.id })
  }
  for (let i = fichas.length - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [fichas[i], fichas[j]] = [fichas[j]!, fichas[i]!] }

  const telefone = (t: string): Celula => {
    if (!t) return sorte(0.3) ? '-' : null
    const r = u(), [a, b, c] = [t.slice(0, 3), t.slice(3, 6), t.slice(6)]
    if (r < 0.03) return t.slice(0, 8)
    return r < 0.35 ? `${a} ${b} ${c}` : r < 0.55 ? t : r < 0.68 ? `+351 ${t}` : r < 0.8 ? `${a}-${b}-${c}` : r < 0.9 ? `00351${t}` : Number(t)
  }
  const data = (iso: string): Celula => {
    const [a, m, d] = iso.split('-') as [string, string, string]
    const r = u()
    if (r < 0.45) return { iso }
    if (r < 0.65) return `${d}/${m}/${a}`
    if (r < 0.75) return `${d}-${m}-${a.slice(2)}`
    if (r < 0.85) return iso
    if (r < 0.92) return `${Number(d)} de ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(m) - 1]} de ${a}`
    return r < 0.985 ? Math.round((Date.UTC(+a, +m - 1, +d) - Date.UTC(1899, 11, 30)) / 864e5) : 'a confirmar'
  }
  const nome = (s: string): Celula => {
    const r = u()
    const t = r < 0.28 ? s.toUpperCase() : r < 0.36 ? s.toLowerCase() : s
    return sorte(0.12) ? `${t}  ` : sorte(0.06) ? ` ${t.replace(' ', '  ')}` : t
  }
  const linhas = fichas.map(({ p }, i): Celula[] => {
    const nif = !p.nif ? (sorte(0.2) ? 'N/A' : null) : sorte(0.025) ? p.nif.slice(0, 8) + ((Number(p.nif[8]) + 3) % 10) : sorte(0.12) ? `${p.nif.slice(0, 3)} ${p.nif.slice(3, 6)} ${p.nif.slice(6)}` : sorte(0.08) ? `PT${p.nif}` : sorte(0.4) ? Number(p.nif) : p.nif
    const email = !p.email ? null : sorte(0.05) ? p.email.replace('@', ' @') : sorte(0.04) ? p.email.toUpperCase() : sorte(0.02) ? p.email.replace('.example', ',example') : sorte(0.015) ? p.email.replace('@', '') : p.email
    const cp = sorte(0.12) ? p.cp.replace('-', '') : sorte(0.06) ? p.cp.replace('-', ' ') : sorte(0.03) ? Number(p.cp.replace('-', '')) : sorte(0.02) ? p.cp.slice(0, 4) : p.cp
    const l = p.localidade
    const localidade = sorte(0.14) ? l.toUpperCase() : sorte(0.08) ? semAcentos(l) : sorte(0.06) && l.length > 5 ? gralha(l) : sorte(0.1) && l === 'Vila Nova de Gaia' ? 'V. N. Gaia' : l
    const total = sorte(0.14) ? `${p.total.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ' ').replace('.', ',').replace(' ', '.')} €` : p.total
    return [`C${String(i + 1).padStart(4, '0')}`, sorte(0.004) ? null : nome(p.nome), nif, telefone(p.telefone), email, sorte(0.1) ? p.morada.toUpperCase() : p.morada, cp, localidade, data(p.data), total]
  })
  return { cabecalhos: CABECALHOS, linhas, verdade: fichas.map((f) => f.id) }
}

/** O ficheiro de exemplo tal como sairia de um programa antigo: título em cima, linha vazia e cabeçalho na terceira linha. */
export async function escreverExemplo(e: Exemplo, criar: () => Workbook): Promise<Uint8Array> {
  const livro = criar()
  const f = livro.addWorksheet('Clientes')
  f.addRow(['Lista de clientes, exportada a 15/12/2026'])
  f.addRow([])
  f.addRow(e.cabecalhos)
  for (const l of e.linhas) {
    const r = f.addRow(l.map((v) => (typeof v === 'object' && v ? new Date(`${v.iso}T00:00:00Z`) : v)))
    if (r.getCell(9).value instanceof Date) r.getCell(9).numFmt = 'dd/mm/yyyy'
  }
  return new Uint8Array(await livro.xlsx.writeBuffer())
}
