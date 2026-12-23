// Gera as imagens da página inicial a partir das demonstrações reais.
// Uso: node scripts/capturas.mjs http://localhost:4173 [slug...]
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

const [, , base, ...so] = process.argv
const slugs = so.length ? so : ['crm', 'vendas', 'aprovacoes', 'garantias', 'excel', 'stock', 'conciliacao', 'saft', 'escalas', 'rotas']
const b = await chromium.launch({ channel: process.env.CANAL ?? 'msedge' })
const emWebp = async (p, png) => Buffer.from(await p.evaluate(async (s) => {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob())
  const c = new OffscreenCanvas(img.width, img.height)
  c.getContext('2d').drawImage(img, 0, 0)
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer())
  let t = ''
  for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(t)
}, png.toString('base64')), 'base64')
for (let i = 0; i < slugs.length; i += 3) {
  await Promise.all(slugs.slice(i, i + 3).map(async (slug) => {
    const p = await b.newPage({ viewport: { width: 1360, height: 1100 }, deviceScaleFactor: 1.25, locale: 'pt-PT' })
    p.on('pageerror', (e) => console.log(slug, 'ERRO', e.message))
    await p.goto(`${base}/projetos/${slug}/`)
    await p.locator('.caso-demo .app').first().waitFor({ timeout: 25000 })
    await p.waitForTimeout(Number(process.env.ESPERA ?? 7000))
    // A imagem mostra a ferramenta, sem a margem da página.
    await p.addStyleTag({ content: '.caso-demo{padding:0!important;border:0!important}.caso-demo>div{padding:0!important;max-width:none!important}.caso-demo .app{border:0!important;border-radius:0!important}.topo,.caso-cab{display:none!important}' })
    await p.evaluate(() => scrollTo(0, 0))
    await p.waitForTimeout(700)
    writeFileSync(`public/capturas/${slug}.webp`, await emWebp(p, await p.screenshot({ clip: { x: 0, y: 0, width: 1360, height: 850 } })))
    console.log(slug, 'ok')
    await p.close()
  }))
}
await b.close()
