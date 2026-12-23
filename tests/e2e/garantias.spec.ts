import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'

// Folga para máquinas ocupadas; em repouso cada percurso demora menos de dez segundos.
test.setTimeout(60_000)

const abrirLista = async (page: Page) => { const v = page.getByRole('button', { name: 'Voltar à lista' }); if (await v.isVisible()) await v.click() }

test('criar, submeter, analisar, ajustar e pagar um pedido', async ({ page }) => {
  await page.goto('/projetos/garantias/')
  await page.getByRole('button', { name: 'Novo pedido' }).click()
  await page.getByRole('button', { name: 'Guardar pedido' }).click()
  await expect(page.getByText('Indique o número de quadro.')).toBeVisible()
  await page.getByRole('button', { name: 'Preencher com um exemplo' }).click()
  await expect(page.locator('.gar-previa')).toContainText('campanha C-2025-02')

  const quadro = page.getByLabel('Número de quadro (VIN)')
  const bom = await quadro.inputValue()
  await quadro.fill(bom.slice(0, 16) + (bom[16] === '1' ? '2' : '1'))
  await expect(page.getByText('O algarismo de controlo não confere', { exact: false }).first()).toBeVisible()
  await quadro.fill(bom)
  await page.getByRole('button', { name: 'Guardar pedido' }).click()

  const ficha = page.getByRole('article')
  const numero = (await ficha.getByRole('heading', { level: 3 }).textContent())!
  await ficha.getByRole('button', { name: 'Submeter à marca' }).click()
  await expect(ficha.getByText('O próximo passo é da marca.')).toBeVisible()
  await ficha.getByRole('button', { name: 'Ver como marca' }).click()
  await ficha.getByRole('button', { name: 'Iniciar análise' }).click()
  await expect(ficha.getByRole('button', { name: 'Aprovar 122,20' })).toBeVisible()
  await ficha.getByLabel('Valor a cobrir (euros)').first().fill('80,00')
  await ficha.getByRole('button', { name: 'Aprovar 113,60' }).click()
  await expect(ficha.getByRole('alert')).toContainText('justificação')
  await ficha.getByLabel('Nota ou justificação').fill('Peça recondicionada.')
  await ficha.getByRole('button', { name: 'Aprovar 113,60' }).click()
  await ficha.getByRole('button', { name: 'Registar pagamento' }).click()
  await expect(ficha.getByText('Processo concluído.')).toBeVisible()

  await page.reload()
  await abrirLista(page)
  await page.getByLabel('Estado', { exact: true }).selectOption('pago')
  await page.getByLabel('Pesquisar').fill(numero)
  await expect(page.getByRole('row').filter({ hasText: numero })).toContainText('113,60')
  await page.getByRole('button', { name: 'Repor exemplo' }).click()
  await page.getByRole('button', { name: 'Eliminar e repor' }).click()
  await expect(page.getByText('60 pedidos', { exact: false }).first()).toBeVisible()
})

test('fotografia lida no navegador, PDF e CSV', async ({ page }) => {
  await page.goto('/projetos/garantias/')
  await page.getByLabel('Pesquisar').fill('regulador')
  await page.getByRole('button', { name: /^G-\d{4}-\d{4}$/ }).first().click()
  const ficha = page.getByRole('article')
  await ficha.getByRole('tab', { name: 'Histórico' }).click()
  await expect(ficha.getByRole('listitem').first()).toBeVisible()
  const [pdf] = await Promise.all([page.waitForEvent('download'), ficha.getByRole('button', { name: 'Processo em PDF' }).click()])
  expect(pdf.suggestedFilename()).toMatch(/^G-\d{4}-\d{4}\.pdf$/)
  const doc = await PDFDocument.load(await readFile(await pdf.path()))
  expect(doc.getPageCount()).toBeGreaterThan(0)
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()])
  const linhas = (await readFile(await csv.path(), 'utf8')).trim().split('\r\n')
  expect(linhas.length).toBeGreaterThan(1)
  expect(linhas.slice(1).every((l) => /tens[aã]o/i.test(l))).toBe(true)

  await page.getByRole('button', { name: 'Novo pedido' }).click()
  await page.getByLabel('Escolher ficheiros').setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
  await expect(page.getByRole('alert')).toContainText('use JPG, PNG ou WebP')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await page.getByLabel('Escolher ficheiros').setInputFiles({ name: 'peça partida.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByLabel('Legenda da fotografia 1')).toHaveValue('peça partida')
})

test('painel, condições e acessibilidade', async ({ page }) => {
  await page.goto('/projetos/garantias/')
  for (const [separador, texto] of [['Pedidos', 'Pedidos abertos'], ['Condições de garantia', 'Prazos por componente'], ['Painel', 'Peças que mais avariam, por modelo']] as const) {
    await page.getByRole('tab', { name: separador }).click()
    await expect(page.getByText(texto)).toBeVisible()
    const r = await new AxeBuilder({ page }).include('.app').analyze()
    expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 120)}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.getByRole('button', { name: /^G-\d{4}-\d{4}$/ }).first().click()
  await expect(page.getByRole('article')).toBeVisible()
})
