import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { projetos } from '../../src/data/projetos'

test.beforeEach(async ({ page }) => { await page.goto('/') })

test('mostra o nome e o título da página', async ({ page }) => {
  await expect(page).toHaveTitle(/^Willyam Victor/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Willyam Victor')
})

test('os seis projetos têm links corretos na lista e no mapa', async ({ page }) => {
  expect(projetos).toHaveLength(6)
  await expect(page.getByRole('article')).toHaveCount(6)
  const mapa = page.getByRole('navigation', { name: 'Projetos no mapa' })
  await expect(mapa.getByRole('link')).toHaveCount(6)
  for (const p of projetos) {
    const destino = `/projetos/${p.slug}/`
    const item = page.getByRole('article', { name: p.nome.pt })
    await expect(item.getByRole('link', { name: `Abrir ${p.nome.pt}` })).toHaveAttribute('href', destino)
    await expect(item.getByRole('link', { name: `Ver o código de ${p.nome.pt}` })).toHaveAttribute('href', p.slug === 'api' ? /\/server$/ : new RegExp(`/src/projects/${p.slug}$`))
    await expect(mapa.getByRole('link', { name: p.nome.pt, exact: true })).toHaveAttribute('href', destino)
  }
})

test('os pontos do mapa ficam dentro da tela e os rótulos não se sobrepõem', async ({ page }) => {
  for (const largura of [320, 768, 1440]) {
    await page.setViewportSize({ width: largura, height: 800 })
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => page.evaluate(() => {
      const r = [...document.querySelectorAll('.ponto span')].map((e) => e.getBoundingClientRect())
      const fora = r.filter((a) => a.left < 0 || a.right > innerWidth).length
      const juntos = r.filter((a, i) => r.some((b, k) => k > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length
      return { fora, juntos }
    }), { message: `largura ${largura}` }).toEqual({ fora: 0, juntos: 0 })
  }
})

test('focar um ponto do mapa realça o projeto e Enter abre a página', async ({ page }) => {
  const ponto = page.getByRole('navigation', { name: 'Projetos no mapa' }).getByRole('link', { name: 'Quadro', exact: true })
  await ponto.focus()
  await expect(ponto).toHaveAttribute('data-ativo', 'true')
  await ponto.press('Enter')
  await expect(page).toHaveURL(/\/projetos\/quadro\/$/)
})

test('troca de idioma e lembra a escolha', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Projetos', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible()
})

test('não rola para o lado em 320px, nos dois idiomas', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const idioma of ['Português', 'English']) {
    await page.getByRole('button', { name: idioma }).click()
    // `clip` esconderia o excesso da medida da página: confere também cada elemento de texto.
    const passa = await page.evaluate(() => ({
      pagina: document.documentElement.scrollWidth,
      itens: [...document.querySelectorAll('.topo *, h1 span, h2, h3, p, a, dt, dd')].filter((e) => e.getBoundingClientRect().right > 320.5).map((e) => e.textContent),
    }))
    expect(passa).toEqual({ pagina: 320, itens: [] })
  }
})

test('sem WebGL, mostra o mapa estático com os mesmos pontos', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
      return String(a[0]).startsWith('webgl') ? null : original.apply(this, a)
    } as typeof HTMLCanvasElement.prototype.getContext
  })
  await page.reload()
  await expect(page.locator('.mapa-estatico')).toBeVisible()
  await expect(page.locator('.ponto')).toHaveCount(6)
})

test('com movimento reduzido o relevo fica parado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('.mapa')).not.toHaveAttribute('data-modo', 'carregando')
  await expect(page.locator('.mapa')).toHaveAttribute('data-gira', 'false')
})

test('axe não encontra violações sérias', async ({ page }) => {
  await expect(page.locator('.mapa')).not.toHaveAttribute('data-modo', 'carregando')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
})

test('a página 404 leva de volta ao início', async ({ page }) => {
  await page.goto('/404.html')
  await page.getByRole('link', { name: 'Voltar ao portfólio' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Willyam Victor')
})
