import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SLUGS = ['cinzas', 'relevo', 'painel', 'quadro', 'compasso', 'api']
const cotacoes = Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10), base: 'USD', quote: 'BRL', rate: 5 + i / 100 }))
const dias = Array.from({ length: 7 }, (_, i) => `2026-01-0${i + 1}`)
const tempo = { current: { time: '2026-01-01T12:00', temperature_2m: 25.2, apparent_temperature: 26, relative_humidity_2m: 60, wind_speed_10m: 8, weather_code: 2 }, daily: { time: dias, temperature_2m_max: dias.map(() => 28), temperature_2m_min: dias.map((_, i) => 15 + i), precipitation_probability_max: dias.map(() => 20), weather_code: dias.map(() => 61) } }
const cors = { 'access-control-allow-origin': '*' }
/** Os testes não dependem das fontes externas estarem no ar. */
async function fontes(page: Page) {
  await page.route('https://api.frankfurter.dev/**', (r) => r.fulfill({ json: cotacoes, headers: cors }))
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: tempo, headers: cors }))
}

for (const slug of SLUGS) {
  test(`${slug}: sem erros, sem rolagem lateral e acessível`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await fontes(page)
    await page.goto(`/projetos/${slug}/`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(erros).toEqual([])
  })
}

test('relevo: a semente do link define o mundo e o PNG pode ser baixado', async ({ page }) => {
  await page.goto('/projetos/relevo/?semente=atlantico&mar=70')
  await expect(page.getByLabel('Semente')).toHaveValue('atlantico')
  await expect(page.getByText('Calculado em')).toBeVisible({ timeout: 20_000 })
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar PNG' }).click()
  expect((await espera).suggestedFilename()).toBe('relevo-atlantico.png')
})

test('painel: uma fonte fora do ar não derruba a outra, e a leitura guardada reaparece', async ({ page }) => {
  await fontes(page)
  await page.goto('/projetos/painel/')
  await expect(page.getByText('25°C')).toBeVisible()
  await page.route('https://api.frankfurter.dev/**', (r) => r.abort())
  await page.reload()
  await expect(page.getByText('Mostrando a leitura guardada em')).toBeVisible()
  await expect(page.getByText('US$ 1 = R$ 5,2900')).toBeVisible()
  await expect(page.getByText('25°C')).toBeVisible()
})

test('compasso: ligar casas muda o link, e o link restaura o ritmo', async ({ page }) => {
  await page.goto('/projetos/compasso/')
  const casa = page.getByRole('button', { name: 'Palma, passo 3', exact: true })
  await expect(casa).toHaveAttribute('aria-pressed', 'false')
  await casa.click()
  const link = page.url()
  await page.goto('about:blank')
  await page.goto(link)
  await expect(casa).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Tocar', exact: true }).click()
  await expect(page.locator('.cp-casa.agora').first()).toBeVisible()
})

test('cinzas: começa, pontua e pausa', async ({ page }) => {
  await page.goto('/projetos/cinzas/')
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByText('Onda 1')).toBeVisible()
  await expect(page.locator('.cz-hud')).toContainText(/[1-9]0 pontos/, { timeout: 20_000 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Jogo pausado' })).toBeVisible()
})
