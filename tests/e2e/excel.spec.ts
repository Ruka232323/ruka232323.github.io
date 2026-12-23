import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import ExcelJS from 'exceljs'

test.describe.configure({ timeout: 60_000 })
const pronto = async (page: Page) => {
  await page.goto('/projetos/excel/')
  await expect(page.getByRole('tab', { name: /Correções/ })).toBeVisible({ timeout: 40_000 })
}
const passo = (page: Page, nome: RegExp) => page.getByRole('tab', { name: nome }).click()
const semDeslocar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
async function transferir(page: Page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descarregar Excel limpo' }).click()])
  const livro = new ExcelJS.Workbook()
  await livro.xlsx.load(readFileSync(await d.path()).buffer as never)
  return { nome: d.suggestedFilename(), livro }
}

test('exemplo completo: corrigir, desfazer, juntar duplicados e descarregar', async ({ page }) => {
  await pronto(page)
  const regra = page.getByRole('button', { name: /^Uniformizar telefones/ })
  await expect(regra).toContainText('799')
  await regra.click()
  const lista = page.getByRole('region', { name: 'Alterações, antes e depois' })
  await expect(lista.locator('tbody tr').first()).toContainText('232-451-504')
  await lista.getByRole('button', { name: 'Desfazer na linha 4', exact: true }).click()
  await expect(regra).toContainText('798')
  await expect(lista.locator('tbody tr').first()).toContainText('Não aplicada')
  await page.getByLabel('Aplicar: Uniformizar telefones').uncheck()
  await expect(regra).toContainText('desligada')
  await page.getByLabel('Aplicar: Uniformizar telefones').check()
  await expect(regra).toContainText('798')

  await page.getByRole('button', { name: /^Por confirmar/ }).click()
  await page.getByLabel('Problema').selectOption('NIF com algarismo de controlo errado')
  const primeira = page.getByRole('region', { name: 'Valores por confirmar' }).locator('tbody tr').first()
  const linha = Number(await primeira.locator('td').first().innerText())
  await primeira.getByRole('textbox').fill('508 000 009')
  const antes = Number((await page.getByRole('button', { name: /^Por confirmar/ }).innerText()).replace(/\D/g, ''))
  await primeira.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('button', { name: /^Correções manuais/ })).toContainText('1')
  await expect(page.getByRole('button', { name: /^Por confirmar/ })).toContainText(String(antes - 1))
  await semDeslocar(page)

  await passo(page, /Duplicados/)
  await page.getByRole('button', { name: /Juntar os \d+ de certeza alta/ }).click()
  await expect(page.getByLabel('Mostrar')).toContainText(/A juntar \(\d{2}\)/)
  await page.getByRole('button', { name: 'São diferentes' }).click()
  await page.getByRole('button', { name: 'Juntar', exact: true }).click()
  await expect(page.getByLabel('Mostrar')).toContainText('Diferentes (1)')
  await semDeslocar(page)

  await passo(page, /Descarregar/)
  const { nome, livro } = await transferir(page)
  await expect(page.getByText('Ficheiro criado e verificado')).toBeVisible()
  expect(nome).toBe('clientes-exemplo-limpo.xlsx')
  expect(livro.worksheets.map((f) => f.name)).toEqual(['Dados limpos', 'Registo de alterações', 'Rejeitados'])
  const [dados, registo, fora] = livro.worksheets as [ExcelJS.Worksheet, ExcelJS.Worksheet, ExcelJS.Worksheet]
  expect(dados.rowCount - 1 + fora.rowCount - 1).toBe(1200)
  const manual: unknown[] = []
  registo.eachRow((r) => { if (r.getCell(6).value === 'Correção manual') manual.push([r.getCell(2).value, r.getCell(5).value]) })
  expect(manual).toEqual([[linha, '508000009']])
  await semDeslocar(page)
})

test('ficheiro próprio em CSV antigo, com tipo corrigido à mão', async ({ page }) => {
  await pronto(page)
  const texto = 'Cliente;Contacto;Notas\r\nJOÃO CONCEIÇÃO;912345678;=1+1\r\nJoão Conceição;+351 912 345 678;\r\nRita Sá;93-222-11-00;N/A\r\n'
  await page.getByLabel('Abrir ficheiro').setInputFiles({ name: 'lista.csv', mimeType: 'text/csv', buffer: Buffer.from(texto, 'latin1') })
  await expect(page.getByRole('region', { name: 'Colunas do ficheiro' })).toContainText('Contacto')
  await expect(page.getByLabel('Tipo da coluna Contacto')).toHaveValue('telefone')
  await page.getByLabel('Tipo da coluna Cliente').selectOption('nome')
  await passo(page, /Ficheiro/)
  await expect(page.getByLabel('Codificação')).toHaveValue('windows-1252')
  await expect(page.getByLabel('Separador')).toHaveValue(';')
  await passo(page, /Duplicados/)
  await expect(page.getByText('Soa igual').or(page.getByText('Nome igual'))).toBeVisible()
  await page.getByRole('button', { name: 'Juntar', exact: true }).click()
  await expect(page.getByText('Está tudo decidido.')).toBeVisible()
  await passo(page, /Descarregar/)
  const { nome, livro } = await transferir(page)
  expect(nome).toBe('lista-limpo.xlsx')
  const f = livro.worksheets[0]!
  expect(f.rowCount).toBe(3)
  expect([1, 2, 3].map((c) => f.getRow(2).getCell(c).value)).toEqual(['João Conceição', '912 345 678', '=1+1'])
})

test('ficheiros inválidos dão uma explicação e não perdem o trabalho', async ({ page }) => {
  await pronto(page)
  const abrir = page.getByLabel('Abrir ficheiro')
  await abrir.setInputFiles({ name: 'x.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK\x03\x04 isto está cortado e não abre de maneira nenhuma') })
  await expect(page.getByRole('alert')).toContainText('não é um Excel')
  await abrir.setInputFiles({ name: 'grande.csv', mimeType: 'text/csv', buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 'a') })
  await expect(page.getByRole('alert')).toContainText('limite é 10 MB')
  await expect(page.getByRole('tab', { name: /Correções/ })).toBeVisible()
  await expect(page.getByText('clientes-exemplo.xlsx')).toBeVisible()
})

test('acessibilidade em todos os passos', async ({ page }) => {
  await pronto(page)
  for (const nome of [/Ficheiro/, /Colunas/, /Correções/, /Duplicados/, /Descarregar/]) {
    await passo(page, nome)
    await expect(page.locator('.app .vazio')).toHaveCount(0)
    const r = await new AxeBuilder({ page }).include('.app').analyze()
    expect(r.violations.map((v) => `${nome}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([])
    await semDeslocar(page)
  }
})
