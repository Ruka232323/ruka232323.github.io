import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const abrir = async (page: Page) => { await page.goto('/projetos/conciliacao/'); await expect(page.getByRole('tab', { name: 'A confirmar (112)' })).toBeVisible({ timeout: 20_000 }) }
const semFalhas = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])

test('confirma em lote, recusa, desfaz e as contas continuam a fechar', async ({ page }) => {
  await abrir(page)
  await semFalhas(page)
  await page.getByRole('button', { name: 'Confirmar 98 de confiança alta' }).click()
  await expect(page.getByRole('tab', { name: 'A confirmar (14)' })).toBeVisible()
  await expect(page.locator('.indicadores')).toContainText('102 de 120')
  await page.getByLabel('Confiança', { exact: true }).selectOption('baixa')
  await page.getByRole('button', { name: 'Recusar: CHEQUE 4410982' }).click()
  await expect(page.getByRole('tab', { name: 'Por resolver (5)' })).toBeVisible()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('tab', { name: 'Por resolver (4)' })).toBeVisible()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('tab', { name: 'A confirmar (112)' })).toBeVisible()
  await expect(page.locator('.conc-bom')).toHaveText(/^0,00/)
})

test('resolve à mão: um pagamento parcial e uma despesa sem fatura', async ({ page }) => {
  await abrir(page)
  await page.getByRole('tab', { name: 'Por resolver (4)' }).click()
  await page.getByLabel(/^DEPOSITO EM NUMERARIO/).check()
  await page.getByLabel('Procurar documentos').fill('A2026/20')
  await page.getByLabel(/^FT A2026\/20,/).check()
  await expect(page.locator('.conc-rodape-acao')).toContainText('-212,10')
  await page.getByLabel('O que fazer à diferença').selectOption('parcial')
  await page.getByRole('button', { name: 'Corresponder' }).click()
  await expect(page.getByRole('tab', { name: 'Por resolver (3)' })).toBeVisible()
  // A fatura continua em aberto pelo resto.
  await expect(page.getByRole('row', { name: /FT A2026\/20 / })).toContainText('212,10')
  await page.getByLabel(/^PAGAMENTO SERVICOS/).check()
  await page.getByLabel('Lançar sem fatura como').selectOption('Outro')
  await page.getByRole('button', { name: 'Lançar', exact: true }).click()
  await semFalhas(page)
  await page.getByRole('tab', { name: 'Conciliados (2)' }).click()
  await page.getByRole('button', { name: 'Reabrir: PAGAMENTO' }).click()
  await expect(page.getByRole('tab', { name: 'Por resolver (3)' })).toBeVisible()
  await page.getByRole('tab', { name: 'Saldos' }).click()
  await expect(page.getByRole('row', { name: /Diferença sem explicação/ })).toContainText('As contas fecham')
  await semFalhas(page)
})

test('importa um extrato e faturas, e exporta o mapa', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Importar ficheiros' }).click()
  await page.getByRole('button', { name: 'Importar e conciliar' }).click()
  await expect(page.getByRole('alert')).toContainText('Escolha o extrato')
  await page.getByLabel(/^Extrato do banco/).setInputFiles({ name: 'mau.ofx', mimeType: 'text/plain', buffer: Buffer.from('olá') })
  await page.getByLabel(/^Faturas em aberto/).setInputFiles({ name: 'f.csv', mimeType: 'text/csv', buffer: Buffer.from('Documento;Entidade;Data;Em aberto\nFT 1/1;Padaria Teste;01-10-2026;100,00\nFT 1/2;Padaria Teste;02-10-2026;50,00\n') })
  await page.getByRole('button', { name: 'Importar e conciliar' }).click()
  await expect(page.getByRole('alert')).toContainText('precisa das colunas')
  await page.getByLabel(/^Extrato do banco/).setInputFiles({ name: 'e.csv', mimeType: 'text/csv', buffer: Buffer.from('Data;Descrição;Valor;Saldo\n05-10-2026;TRF PADARIA TESTE;150,00;1.150,00\n06-10-2026;=2+3;-7,00;1.143,00\n') })
  await page.getByRole('button', { name: 'Importar e conciliar' }).click()
  await expect(page.getByRole('tab', { name: 'A confirmar (1)' })).toBeVisible()
  await expect(page.locator('.conc-par')).toContainText('Pagamento de várias faturas')
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar mapa' }).click()
  const texto = await readFile(await (await espera).path(), 'utf8')
  expect(texto).toContain("'=2+3")
  expect(texto).toContain('Saldo do extrato;1143,00')
})

test('mudar as definições refaz as sugestões e respeita o que já foi confirmado', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Confirmar 98 de confiança alta' }).click()
  await page.getByRole('button', { name: 'Definições' }).click()
  await page.getByLabel(/^Comissão máxima/).fill('0,00')
  await page.getByRole('button', { name: 'Aplicar e procurar de novo' }).click()
  // Sem comissão aceite, os recebimentos com desconto do banco deixam de ter correspondência exata.
  await expect(page.locator('.conc-lista')).not.toContainText('Comissão bancária')
  await expect(page.getByRole('tab', { name: 'Conciliados (98)' })).toBeVisible()
})
