import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// Folga para máquinas ocupadas; em repouso cada percurso demora menos de dez segundos.
test.setTimeout(60_000)

const abrir = async (page: Page) => {
  await page.goto('/projetos/stock/')
  await expect(page.getByText('40 de 40 artigos, por', { exact: false })).toBeVisible({ timeout: 25_000 })
}
const valor = async (page: Page, rotulo: string) => Number((await page.locator('.stk-contas > div').filter({ hasText: rotulo }).locator('dd').textContent())!.replace(/\D/g, ''))

test('o nível de serviço e o prazo mudam a sugestão no momento', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Tomada inteligente' }).click()
  const ficha = page.getByRole('article', { name: 'Tomada inteligente' })
  await expect(ficha.getByText(/anos simulados/)).toBeVisible()
  const antes = await valor(page, 'Ponto de encomenda')
  await page.getByRole('slider', { name: /Nível de serviço/ }).fill('80')
  await expect(ficha.getByText('pedido: 80%', { exact: false })).toBeVisible()
  expect(await valor(page, 'Ponto de encomenda')).toBeLessThan(antes)
  await ficha.getByRole('slider', { name: /Prazo do fornecedor/ }).fill('70')
  await expect(ficha.getByText('uma encomenda (70 dias)', { exact: false })).toBeVisible()
  expect(await valor(page, 'Ponto de encomenda')).toBeGreaterThan(antes)

  const grafico = ficha.getByRole('slider', { name: /Vendas e previsão/ })
  await grafico.focus()
  await grafico.press('ArrowRight')
  await expect(grafico).toHaveAttribute('aria-valuetext', /previstas \d+, entre/)
  await expect(ficha.locator('.stk-dica')).toBeVisible()

  await ficha.getByRole('tab', { name: 'Qualidade da previsão' }).click()
  await expect(ficha.getByText('Em uso')).toBeVisible()
  await ficha.getByRole('tab', { name: /Promoções e ruturas/ }).click()
  await ficha.getByRole('button', { name: 'Marcar', exact: true }).click()
  await expect(ficha.getByText('(futura)', { exact: false })).toBeVisible()
  await expect(ficha.getByRole('tab', { name: 'Promoções e ruturas (1)' })).toBeVisible()
})

test('proposta por fornecedor: ajustar, completar mínimo e exportar', async ({ page }) => {
  await abrir(page)
  await page.getByRole('tab', { name: 'Proposta de encomenda' }).click()
  await page.getByRole('button', { name: 'Completar até ao mínimo' }).first().click()
  await expect(page.getByRole('button', { name: 'Voltar às sugestões' })).toBeVisible()
  const q = page.getByLabel('Quantidade de Lâmpada LED E27 9 W')
  await q.fill('101')
  await q.blur()
  await expect(q).toHaveValue('150')
  const [f] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar tudo em CSV' }).click()])
  expect(await readFile(await f.path(), 'utf8')).toContain('Eletro Farol;EL-501;Lâmpada LED E27 9 W;150;1,45;217,5')
})

test('importar vendas próprias e recusar um ficheiro errado', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Usar as minhas vendas' }).click()
  const [f] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descarregar o ficheiro de exemplo' }).click()])
  const linhas = (await readFile(await f.path(), 'utf8')).split('\r\n')
  const ficheiro = page.getByLabel('Ficheiro CSV')
  await ficheiro.setInputFiles({ name: 'mau.csv', mimeType: 'text/csv', buffer: Buffer.from('nome;valor\nA;1') })
  await expect(page.getByRole('alert')).toContainText('Faltam colunas')
  await ficheiro.setInputFiles({ name: 'vendas.csv', mimeType: 'text/csv', buffer: Buffer.from(linhas.slice(0, 1 + 3 * 156).join('\r\n')) })
  await expect(page.getByText('3 artigos e 156 semanas carregados.')).toBeVisible()
  await page.getByRole('button', { name: 'Ver os artigos' }).click()
  await expect(page.getByText('3 de 3 artigos, por', { exact: false })).toBeVisible({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Voltar ao exemplo' }).click()
  await expect(page.getByText('40 de 40 artigos, por', { exact: false })).toBeVisible({ timeout: 25_000 })
})

test('acessibilidade e largura', async ({ page }) => {
  await abrir(page)
  for (const s of ['Proposta de encomenda', 'Classes ABC e XYZ', 'Artigos']) {
    await page.getByRole('tab', { name: s }).click()
    if (s === 'Artigos') await page.getByRole('button', { name: 'Pilhas AA, embalagem de 8' }).click()
    const r = await new AxeBuilder({ page }).include('.app').analyze()
    expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 140)}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})
