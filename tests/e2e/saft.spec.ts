import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const abrir = async (page: Page) => { await page.goto('/projetos/saft/'); await expect(page.locator('.indicadores')).toContainText('3 534', { timeout: 20_000 }) }

test('examina o exemplo, filtra e abre o documento com a linha errada', async ({ page }) => {
  await abrir(page)
  await expect(page.locator('.indicadores')).toContainText('Erros30')
  await page.getByLabel('Regra', { exact: true }).selectOption({ label: 'Taxa de IVA errada para a região e a data (3)' })
  await expect(page.getByText('3 de 39')).toBeVisible()
  await page.getByRole('button', { name: 'Taxa de IVA errada para a região e a data' }).first().click()
  const detalhe = page.locator('.saft-ficha:visible')
  await expect(detalhe).toContainText('Açores')
  await expect(detalhe.locator('.saft-compara')).toContainText('16%')
  await expect(detalhe.locator('.saft-marcada')).toContainText('linha afetada')
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])
})

test('exporta o relatório e mostra o mapa do IVA e as séries', async ({ page }) => {
  await abrir(page)
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar relatório' }).click()
  const texto = await readFile(await (await espera).path(), 'utf8')
  expect(texto.trim().split('\r\n')).toHaveLength(40)
  await page.getByRole('tab', { name: 'Mapa do IVA' }).click()
  await expect(page.getByRole('row', { name: /Açores Normal, 18%/ })).toContainText('Fora de vigor')
  await page.getByRole('tab', { name: /Séries/ }).click()
  await expect(page.getByRole('row', { name: /FS LJ2026/ })).toContainText('3 em falta')
  await page.getByRole('tab', { name: /Regras/ }).click()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])
})

test('abre um ficheiro descarregado sem erros e depois recusa um que não serve', async ({ page }) => {
  // Lê três ficheiros de 9 MB: com outros testes a correr ao lado, passa dos 30 segundos.
  test.slow()
  await abrir(page)
  await page.getByRole('button', { name: 'Exemplos' }).click()
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descarregar XML' }).nth(1).click()
  const ficheiro = await (await espera).path()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await page.getByLabel('Ficheiro SAF-T em XML').setInputFiles({ name: 'marco.xml', mimeType: 'text/xml', buffer: await readFile(ficheiro) })
  await expect(page.getByText('Nada a apontar')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.saft-ficheiro')).toContainText('marco.xml')
  await page.getByLabel('Ficheiro SAF-T em XML').setInputFiles({ name: 'errado.xml', mimeType: 'text/xml', buffer: Buffer.from('<nada/>') })
  await expect(page.getByRole('alert')).toContainText('não é um ficheiro SAF-T')
  await page.getByRole('button', { name: 'Voltar ao exemplo com erros' }).click()
  await expect(page.locator('.indicadores')).toContainText('3 534', { timeout: 20_000 })
})
