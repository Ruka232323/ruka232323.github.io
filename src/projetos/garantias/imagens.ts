import type { Foto } from './pedido'
import type { Imagem } from './pdf'
import { peca, type Componente } from './catalogo'

const escapar = (t: string) => t.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)
const FORMAS: Partial<Record<Componente, string>> = {
  motor: '<path d="M150 210h100v-90l-12-30h-76l-12 30z"/><path d="M138 128h124M138 146h124M138 164h124M138 182h124"/><circle cx="200" cy="84" r="11"/>',
  transmissao: '<circle cx="160" cy="150" r="58"/><circle cx="160" cy="150" r="20"/><circle cx="268" cy="150" r="28"/><path d="M160 92l108 30M160 208l108-30"/>',
  eletrico: '<rect x="130" y="95" width="140" height="95" rx="8"/><path d="M130 118h140M130 142h140M130 166h140M165 190v30M200 190v30M235 190v30"/>',
  travagem: '<circle cx="200" cy="150" r="78"/><circle cx="200" cy="150" r="30"/><path d="M256 95l34 18v72l-34 18"/>',
  suspensao: '<path d="M200 60v36M200 204v36M170 96h60M170 204h60M170 110l60 14-60 14 60 14-60 14 60 14-60 14"/>',
  quadro: '<path d="M110 200L170 100h80l50 100M150 134h118M170 100l40 100"/>',
  bateria_12v: '<rect x="130" y="105" width="140" height="95"/><path d="M150 105v-14h22v14M228 105v-14h22v14M152 128h16M242 120v16M234 128h16"/>',
  bateria_tracao: '<rect x="110" y="90" width="180" height="115"/><path d="M146 90v115M182 90v115M218 90v115M254 90v115"/>',
  acabamentos: '<path d="M110 180c10-60 60-80 110-70 40 8 70 30 70 70z"/><circle cx="190" cy="118" r="10"/>',
}
/** Ilustração em vez de fotografia: os pedidos de exemplo não têm fotografias reais. */
export function desenhoSvg(f: Extract<Foto, { desenho: string }>): string {
  const corpo = f.desenho === 'quilometros'
    ? `<rect x="90" y="85" width="220" height="110" rx="10" fill="#16222c" stroke="none"/><text x="200" y="152" text-anchor="middle" font-family="Consolas,monospace" font-size="42" fill="#e3f0f3" stroke="none">${escapar(f.texto.padStart(6, '0'))}</text><text x="200" y="178" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#b9c6ce" stroke="none">km</text>`
    : `${FORMAS[peca(f.texto)?.componente ?? 'eletrico']}<text x="200" y="272" text-anchor="middle" font-family="Consolas,monospace" font-size="18" fill="#50606d" stroke="none">${escapar(f.texto)}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e9edf0"/><g fill="none" stroke="#50606d" stroke-width="4" stroke-linejoin="round">${corpo}</g></svg>`
}
export const enderecoFoto = (f: Foto) => 'url' in f ? f.url : `data:image/svg+xml,${encodeURIComponent(desenhoSvg(f))}`

const carregar = (url: string) => new Promise<HTMLImageElement>((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('Não foi possível ler esta imagem.')); i.src = url })
function tela(i: HTMLImageElement, maximo: number) {
  const e = Math.min(1, maximo / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(i.naturalWidth * e)); c.height = Math.max(1, Math.round(i.naturalHeight * e))
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height)
  return c
}
export async function paraPdf(f: Foto): Promise<Imagem> {
  const url = tela(await carregar(enderecoFoto(f)), 1000).toDataURL('image/jpeg', 0.85)
  return { legenda: 'desenho' in f ? `${f.legenda} (ilustração)` : f.legenda, tipo: 'jpg', bytes: Uint8Array.from(atob(url.split(',')[1]!), (c) => c.charCodeAt(0)) }
}
export const MAX_FOTOS = 6
/** Lê, reduz e volta a codificar no próprio navegador. A nova codificação também retira a localização gravada pelo telemóvel. */
export async function lerFoto(f: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) throw new Error(`${f.name}: use JPG, PNG ou WebP.`)
  if (f.size > 12e6) throw new Error(`${f.name}: tem mais de 12 MB.`)
  const url = URL.createObjectURL(f)
  try { return tela(await carregar(url), 1100).toDataURL('image/jpeg', 0.72) } catch { throw new Error(`${f.name}: a imagem está danificada.`) } finally { URL.revokeObjectURL(url) }
}
