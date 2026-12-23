import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const celula = (p: Page, id: string, dia: number) => p.locator(`[data-celula="${id}:${dia}"]`)
const indicador = (p: Page, nome: string) => p.locator('.indicadores > div').filter({ hasText: nome }).locator('dd')
const aba = (p: Page, nome: string) => p.getByRole('tab', { name: nome }).click()
/** No telemóvel o detalhe abre numa janela; em ecrã largo fica ao lado da grelha. */
const trocar = async (p: Page, id: string, dia: number, turno: RegExp) => {
  await celula(p, id, dia).click()
  await p.getByRole('group', { name: /^Turno de/ }).getByRole('button', { name: turno }).click()
  const fechar = p.getByRole('dialog').getByRole('button', { name: 'Fechar' })
  if (await fechar.isVisible()) await fechar.click()
}

test.beforeEach(async ({ page }) => { await page.goto('/projetos/escalas/') })

test('avisa ao quebrar uma regra, anula, fixa um turno e otimiza em torno dele', async ({ page }) => {
  await expect(indicador(page, 'Regras não cumpridas')).toHaveText('0')
  await trocar(page, 'p06', 5, /^Manhã/)
  await expect(page.getByRole('status')).toContainText('Tiago Moura muda de tarde para manhã no sábado')
  await expect(indicador(page, 'Regras não cumpridas')).toHaveText('1')
  await page.getByRole('button', { name: 'Anular' }).click()
  await expect(indicador(page, 'Regras não cumpridas')).toHaveText('0')

  await aba(page, 'Regras e prioridades')
  await page.getByRole('checkbox', { name: /regime de turnos/ }).uncheck()
  await aba(page, 'Escala')
  await trocar(page, 'p01', 0, /^Folga/)
  await expect(page.getByRole('button', { name: 'Soltar fixos (1)' })).toBeEnabled()
  await page.getByRole('button', { name: 'Otimizar', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Todos os turnos preenchidos', { timeout: 25_000 })
  await expect(celula(page, 'p01', 0)).toContainText('Folga')
  await expect(indicador(page, 'Lugares por preencher')).toHaveText('0')
})

test('sem responsáveis suficientes, diz o que falta e porquê', async ({ page }) => {
  test.setTimeout(60_000)
  await page.getByLabel('Situação').selectOption('baixas')
  await expect(page.getByRole('button', { name: 'Parar' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('ficam 2 lugares por preencher', { timeout: 45_000 })
  const falta = page.locator('.escalas-problemas summary').first()
  await expect(falta).toContainText(/Falta 1 responsável (na manhã|no fecho) de /)
  await falta.click()
  await expect(page.locator('.escalas-problemas details[open]')).toContainText('férias ou baixa: Inês Carvalho e Paulo Simões')
  await expect(indicador(page, 'Regras não cumpridas')).toHaveText('0')
})

test('muda a necessidade e uma ausência, compara versões e exporta', async ({ page }) => {
  await aba(page, 'Necessidade')
  await page.getByLabel('Atendimento, manhã de domingo').fill('4')
  await expect(indicador(page, 'Lugares por preencher')).toHaveText('3')
  await aba(page, 'Equipa')
  await page.getByRole('button', { name: 'Editar Marta Lopes' }).click()
  await page.getByRole('checkbox', { name: 'Férias ou baixa, segunda' }).check()
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  await expect(indicador(page, 'Regras não cumpridas')).toHaveText('1')
  await aba(page, 'Comparar')
  await page.getByRole('button', { name: 'Guardar escala atual' }).click()
  await expect(page.getByRole('columnheader', { name: 'Versão 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Abrir Rascunho à mão' }).click()
  await aba(page, 'Escala')
  await expect(celula(page, 'p01', 0)).toContainText('8 às 17')
  const [ficheiro] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()])
  expect(ficheiro.suggestedFilename()).toBe('escala-2027-01-11.csv')
  expect(readFileSync(await ficheiro.path(), 'utf8')).toContain('Marta Lopes;40;08:00 às 17:00')
})

test('acessível, por teclado e sem deslocamento horizontal da página', async ({ page }) => {
  await celula(page, 'p01', 0).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await expect(celula(page, 'p02', 1)).toBeFocused()
  for (const nome of ['Escala', 'Por pessoa', 'Necessidade', 'Equipa', 'Comparar', 'Regras e prioridades']) {
    await aba(page, nome)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${nome}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
