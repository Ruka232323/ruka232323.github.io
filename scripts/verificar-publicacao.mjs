// Confere um site já publicado: node scripts/verificar-publicacao.mjs https://<conta>.github.io/
// O que se espera (páginas e títulos) vem dos HTML deste repositório.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const PRAZO = 50_000
const ESPERAS = [1000, 2000, 4000, 8000]
const TAMANHO_OG = [1200, 630]
const LIMITE_OG = 5 * 1024 * 1024 // limite do LinkedIn

if (!URL.canParse(process.argv[2] ?? '')) {
  console.error('Uso: node scripts/verificar-publicacao.mjs <url>')
  process.exit(2)
}
const base = new URL('/', process.argv[2])
const raiz = resolve(import.meta.dirname, '..')
const inicio = performance.now()
const prazo = AbortSignal.timeout(PRAZO)

const falhas = []
let conferidos = 0
const conferir = (ok, mensagem) => { conferidos++; if (!ok) falhas.push(mensagem) }

const desfazer = (s) => s.replace(/&amp;/g, '&')
const tituloDe = (html) => desfazer(/<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() ?? '')
const tituloLocal = (arquivo) => tituloDe(readFileSync(resolve(raiz, arquivo), 'utf8'))

/** Busca cada endereço uma vez só. Rede instável e 5xx têm novas tentativas; logo após publicar, o 404 também. */
const buscas = new Map()
function buscar(caminho, esperado = 200) {
  const url = new URL(caminho, base)
  url.hash = ''
  if (!buscas.has(url.href)) buscas.set(url.href, (async () => {
    for (let i = 0; ; i++) {
      let r
      try {
        const resposta = await fetch(url, { signal: prazo, cache: 'no-store' })
        r = {
          status: resposta.status, tipo: resposta.headers.get('content-type') ?? '', corpo: Buffer.from(await resposta.arrayBuffer()),
          redirecionado: resposta.redirected,
        }
      } catch (e) { r = { status: 0, tipo: '', corpo: Buffer.alloc(0), redirecionado: false, erro: e.cause?.code ?? e.name } }
      if (r.status === esperado || i === ESPERAS.length || prazo.aborted) return r
      await new Promise((ok) => setTimeout(ok, ESPERAS[i]))
    }
  })())
  return buscas.get(url.href)
}
const situacao = (r) => (r.erro ? `sem resposta (${r.erro})` : `status ${r.status}`)

/** Endereços do próprio site citados em um arquivo. */
function citados(texto, tipo, origem) {
  const achados = new Set()
  const somar = (ref) => {
    if (!URL.canParse(ref, origem)) return
    const u = new URL(ref, origem)
    // O HTML cita o endereço oficial; ao testar em outro lugar, vale a cópia de lá.
    if (u.origin === base.origin || u.origin === oficial) achados.add(u.pathname)
  }
  if (tipo.includes('html')) {
    for (const [, ref] of texto.matchAll(/<(?:a|link|script|img|source)\b[^>]*?\s(?:href|src)="([^"]+)"/g)) somar(desfazer(ref))
    for (const [, ref] of texto.matchAll(/<meta property="og:(?:image|url)" content="([^"]+)"/g)) somar(desfazer(ref))
  } else if (tipo.includes('css')) {
    for (const [, ref] of texto.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) if (!ref.startsWith('data:')) somar(ref)
  } else if (tipo.includes('javascript')) {
    // O Vite escreve "./nome-hash.js" nas importações e "assets/nome-hash.ext" no resto.
    for (const [, nome] of texto.matchAll(/["'`(](?:\.\/|\/?assets\/)([\w.-]+-[\w-]{8}\.\w{2,5})["'`)]/g)) somar(`/assets/${nome}`)
    for (const [, ref] of texto.matchAll(/["'`](\/projetos\/[a-z0-9-]+\/)["'`]/g)) somar(ref)
  }
  return achados
}

const paginas = new Map([['/', tituloLocal('index.html')]])
for (const slug of readdirSync(resolve(raiz, 'projetos'))) {
  const html = `projetos/${slug}/index.html`
  if (existsSync(resolve(raiz, html))) paginas.set(`/projetos/${slug}/`, tituloLocal(html))
}
// O endereço oficial é decidido no build; lê-se do próprio site.
const canonico = /rel="canonical" href="([^"]+)"/.exec((await buscar('/')).corpo.toString('utf8'))?.[1] ?? base.href
const oficial = new URL(canonico).origin
conferir(base.hostname === 'localhost' || oficial === base.origin, `endereço oficial ${oficial}, diferente de ${base.origin}`)

const vistos = new Set()
async function seguir(caminho, vindoDe) {
  if (vistos.has(caminho)) return
  vistos.add(caminho)
  const r = await buscar(caminho)
  conferir(r.status === 200, `${caminho}, citado em ${vindoDe}: ${situacao(r)}`)
  if (r.status !== 200) return
  const ehAsset = caminho.startsWith('/assets/')
  conferir(!ehAsset || (!r.tipo.includes('html') && r.corpo.length > 0), `${caminho}: vazio ou HTML no lugar do arquivo`)
  if (!/html|css|javascript/.test(r.tipo)) return
  await Promise.all([...citados(r.corpo.toString('utf8'), r.tipo, new URL(caminho, base))].map((c) => seguir(c, caminho)))
}

const tarefas = [
  ...readdirSync(resolve(raiz, 'projetos')).map((slug) => seguir(`/capturas/${slug}.webp`, 'página inicial')),
  ...[...paginas].map(async ([caminho, titulo]) => {
    const r = await buscar(caminho)
    if (r.status === 200) {
      conferir(r.tipo.startsWith('text/html'), `${caminho}: tipo ${r.tipo || 'ausente'}`)
      const veio = tituloDe(r.corpo.toString('utf8'))
      conferir(titulo !== '' && veio === titulo, `${caminho}: título "${veio}", esperado "${titulo}"`)
      conferir(!r.redirecionado, `${caminho}: houve redirecionamento`)
    }
    await seguir(caminho, 'lista de páginas')
  }),
  (async () => {
    const r = await buscar(`/pagina-que-nao-existe-${Date.now()}/`, 404)
    conferir(r.status === 404, `página inexistente: ${situacao(r)}, esperado 404`)
    conferir(tituloDe(r.corpo.toString('utf8')) === tituloLocal('404.html'), 'página inexistente: não veio o 404.html do site')
  })(),
  (async () => {
    const r = await buscar('/og.png')
    conferir(r.status === 200, `/og.png: ${situacao(r)}`)
    if (r.status !== 200) return
    const png = r.corpo.length > 24 && r.corpo.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    const lados = png ? [r.corpo.readUInt32BE(16), r.corpo.readUInt32BE(20)] : []
    conferir(r.tipo.startsWith('image/png'), `/og.png: tipo ${r.tipo || 'ausente'}`)
    conferir(lados.join() === TAMANHO_OG.join(), `/og.png: ${png ? lados.join(' x ') : 'não é PNG'}, esperado ${TAMANHO_OG.join(' x ')}`)
    conferir(r.corpo.length < LIMITE_OG, `/og.png: ${r.corpo.length} bytes, acima do limite`)
  })(),
  (async () => {
    const r = await buscar('/sw.js')
    conferir(r.status === 200 && /javascript/.test(r.tipo), `/sw.js: ${situacao(r)}, tipo ${r.tipo || 'ausente'}`)
    conferir(r.corpo.includes('addEventListener'), '/sw.js: conteúdo não parece um Service Worker')
  })(),
  (async () => {
    const r = await buscar('/sitemap.xml')
    conferir(r.status === 200 && /xml/.test(r.tipo), `/sitemap.xml: ${situacao(r)}, tipo ${r.tipo || 'ausente'}`)
    const locs = [...r.corpo.toString('utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()
    const esperados = [...paginas.keys()].map((p) => oficial + p).sort()
    conferir(locs.join() === esperados.join(), `/sitemap.xml: lista ${locs.length} endereços, diferente das ${esperados.length} páginas`)
  })(),
  (async () => {
    const r = await buscar('/robots.txt')
    const texto = r.corpo.toString('utf8')
    conferir(r.status === 200 && r.tipo.startsWith('text/plain'), `/robots.txt: ${situacao(r)}, tipo ${r.tipo || 'ausente'}`)
    conferir(texto.includes(`Sitemap: ${oficial}/sitemap.xml`) && !/^Disallow: \/\s*$/m.test(texto), '/robots.txt: falta o sitemap ou o site está bloqueado')
  })(),
]
await Promise.all(tarefas)

const tempo = ((performance.now() - inicio) / 1000).toFixed(1)
if (falhas.length) {
  console.error(`${falhas.length} de ${conferidos} conferências falharam em ${tempo} s:`)
  for (const f of falhas) console.error(`  - ${f}`)
  process.exitCode = 1
} else console.log(`${base.href}: ${conferidos} conferências, ${buscas.size} endereços, tudo certo em ${tempo} s.`)
