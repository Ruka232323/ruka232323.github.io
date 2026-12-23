import { semAcentos } from './tipos'

/** Jaro-Winkler: 1 para textos iguais; favorece os que começam da mesma forma. */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return a ? 1 : 0
  if (!a || !b) return 0
  const janela = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const usadoA = new Array<boolean>(a.length).fill(false), usadoB = new Array<boolean>(b.length).fill(false)
  let comuns = 0
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - janela); j < Math.min(b.length, i + janela + 1); j++) {
      if (usadoB[j] || a[i] !== b[j]) continue
      usadoA[i] = usadoB[j] = true
      comuns++
      break
    }
  }
  if (!comuns) return 0
  let trocas = 0, k = 0
  for (let i = 0; i < a.length; i++) {
    if (!usadoA[i]) continue
    while (!usadoB[k]) k++
    if (a[i] !== b[k]) trocas++
    k++
  }
  const jaro = (comuns / a.length + comuns / b.length + (comuns - trocas / 2) / comuns) / 3
  let prefixo = 0
  while (prefixo < 4 && prefixo < a.length && prefixo < b.length && a[prefixo] === b[prefixo]) prefixo++
  return jaro + prefixo * 0.1 * (1 - jaro)
}

/** Verdadeiro se um texto passa a outro com uma troca, falta, sobra ou inversão de um carácter. */
export function umaGralha(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  let j = 0
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++
  const ra = a.slice(i, a.length - j), rb = b.slice(i, b.length - j)
  return (ra.length <= 1 && rb.length <= 1) || (ra.length === 2 && rb.length === 2 && ra[0] === rb[1] && ra[1] === rb[0])
}

const SEM_PESO = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'd', 'lda', 'limitada', 'sa', 'unipessoal', 'sr', 'sra', 'dr', 'dra', 'eng'])
/** Palavras de um nome, sem acentos, partículas, títulos nem forma jurídica. "Silva, Ana" passa a "ana silva". */
export function palavras(nome: string): string[] {
  const s = semAcentos(nome).toLowerCase()
  const partes = s.split(',')
  const direito = partes.length === 2 && /[a-z]/.test(partes[1]!) && !/^\s*(lda|limitada|s\.?\s?a|unipessoal)\b/.test(partes[1]!) ? `${partes[1]} ${partes[0]}` : s
  return direito.replace(/\bs\.\s?a\.?(?=\s|$)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((p) => p && !SEM_PESO.has(p))
}

/**
 * Chave fonética simples para português: junta grafias que soam igual
 * (Luís e Luiz, Sousa e Souza, Baptista e Batista, Teresa e Thereza).
 */
export function fonetica(palavra: string): string {
  return semAcentos(palavra.toLowerCase().replaceAll('ç', 'ss')).replace(/[^a-z]/g, '')
    .replace(/ph/g, 'f').replace(/lh/g, '1').replace(/nh/g, '2').replace(/ch/g, 'x').replace(/sh/g, 'x').replace(/h/g, '')
    .replace(/y/g, 'i').replace(/w/g, 'v').replace(/qu(?=[ei])/g, 'k').replace(/gu(?=[ei])/g, '3').replace(/g(?=[ei])/g, 'j').replace(/3/g, 'g')
    .replace(/sc(?=[ei])/g, 'ss').replace(/c(?=[ei])/g, 'ss').replace(/[cq]/g, 'k').replace(/p(?=t)/g, '').replace(/k(?=t)/g, '')
    .replace(/(?<=[aeiou])s(?=[aeiou])/g, 'z').replace(/ss/g, 's').replace(/z$/, 's').replace(/ou/g, 'o').replace(/n(?=[^aeiou])/g, 'm').replace(/n$/, 'm')
    .replace(/(.)\1+/g, '$1')
}
