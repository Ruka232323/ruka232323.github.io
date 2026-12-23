import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { projetos } from '../../src/dados/projetos'

const paginas = ['/', ...projetos.map((p) => `/projetos/${p.slug}/`)]
for (const caminho of paginas) {
  test(`${caminho} sem erros, acessível e sem deslocamento lateral`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await page.route('https://tiles.openfreemap.org/**', (r) => r.abort())
    await page.goto(caminho)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (caminho !== '/') await expect(page.locator('.caso-demo .app').first()).toBeVisible({ timeout: 20_000 })
    await page.waitForTimeout(2500)
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' | ')}`)).toEqual([])
    await page.setViewportSize({ width: 320, height: 640 })
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    expect(erros).toEqual([])
  })
}

test('a página inicial leva aos dez projetos e mostra as imagens deles', async ({ page }) => {
  await page.goto('/')
  for (const p of projetos) await expect(page.getByRole('heading', { name: p.nome, exact: true }).getByRole('link')).toHaveAttribute('href', `/projetos/${p.slug}/`)
  const partidas = await page.evaluate(async () => {
    const r = await Promise.all([...document.images].map(async (i) => ((await fetch(i.src)).headers.get('content-type')?.startsWith('image/') ? '' : i.src)))
    return r.filter(Boolean)
  })
  expect(partidas).toEqual([])
})
