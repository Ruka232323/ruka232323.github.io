/** Valida o algarismo de controlo de um NIF português (módulo 11). */
export function nifValido(nif: string): boolean {
  if (!/^[1-35689]\d{8}$/.test(nif) && !/^45\d{7}$/.test(nif) && !/^7\d{8}$/.test(nif)) return false
  const soma = [...nif.slice(0, 8)].reduce((s, c, i) => s + Number(c) * (9 - i), 0)
  const r = soma % 11
  return Number(nif[8]) === (r < 2 ? 0 : 11 - r)
}
/** Completa oito algarismos com o de controlo. Só para gerar dados fictícios. */
export function comControlo(oito: string): string {
  const r = [...oito].reduce((s, c, i) => s + Number(c) * (9 - i), 0) % 11
  return oito + (r < 2 ? 0 : 11 - r)
}
