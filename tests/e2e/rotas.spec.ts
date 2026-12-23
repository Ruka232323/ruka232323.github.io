import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const indicador = (p: Page, nome: string) => p.locator('.indicadores > div').filter({ hasText: nome }).locator('dd')
const aba = (p: Page, nome: string | RegExp) => p.getByRole('tab', { name: nome }).click()
const estado = (p: Page) => p.locator('.rotas-corpo > div p[role=status]')

/** Nenhum teste depende da internet: o estilo do mapa é uma folha vazia e o resto é bloqueado. */
test.beforeEach(async ({ page }) => {
  await page.route(/openfreemap\.org/, (r) => (r.request().url().includes('/styles/') ? r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#eef1f3' } }] } }) : r.abort()))
})

test('desenha as rotas, move uma entrega à mão, mostra o impacto e anula', async ({ page }) => {
  await page.goto('/projetos/rotas/')
  await expect(page.locator('.rotas-marca')).toHaveCount(46)
  await expect(indicador(page, 'Entregas colocadas')).toHaveText('45 de 45')
  await page.getByRole('button', { name: 'Mover Anadia' }).click()
  const janela = page.getByRole('dialog', { name: 'Entrega em Anadia' })
  await expect(janela.getByRole('listitem').filter({ hasText: 'Carrinha 2' })).toContainText('acima da capacidade')
  await janela.getByRole('button', { name: 'Mover para a Carrinha 2' }).click()
  await expect(estado(page)).toContainText('Anadia passou para a Carrinha 2')
  await expect(page.locator('.rotas-problemas').first()).toContainText('acima da capacidade')
  await page.getByRole('button', { name: 'Anular' }).click()
  await expect(page.locator('.rotas-problemas')).toHaveCount(0)
})

test('com menos carrinhas, otimiza, pode parar e explica o que fica de fora', async ({ page }) => {
  await page.goto('/projetos/rotas/')
  await aba(page, 'Carrinhas e custos')
  await page.getByLabel('Número de carrinhas').selectOption('3')
  await page.getByRole('button', { name: 'Otimizar com estes dados' }).click()
  await expect(page.getByRole('progressbar', { name: 'Progresso do cálculo' })).toBeVisible()
  await page.getByRole('button', { name: 'Parar' }).click()
  await expect(estado(page)).toContainText('Cálculo parado')
  await expect(indicador(page, 'Fora de horário')).toContainText(/^0/)
  const primeira = page.locator('.rotas-fora details').first()
  await primeira.locator('summary').click()
  await expect(primeira.getByRole('listitem')).toHaveCount(3)
  await aba(page, 'Comparar')
  await expect(page.getByRole('columnheader', { name: 'Ordem original' })).toBeVisible()
  await page.getByRole('button', { name: 'Abrir Ordem original' }).click()
  await expect(indicador(page, 'Entregas colocadas')).toHaveText('45 de 45')
})

test('importa entregas de um CSV com erros e exporta o plano', async ({ page }) => {
  await page.goto('/projetos/rotas/')
  const csv = 'id;destinatario;localidade;latitude;longitude;peso_kg;descarga_min;abre;fecha\nA1;=Loja;Soure;40,06;-8,626;50;10;09:00;12:00\nA2;Loja;Lousã;40,111;-8,246;80;10;09:00;18:00\nA3;Loja;Madrid;40,4;-3,7;80;10;09:00;18:00\n'
  await page.locator('input[type=file]').setInputFiles({ name: 'dia.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  const janela = page.getByRole('dialog', { name: 'Importar entregas' })
  await expect(janela).toContainText('2 entregas lidas')
  await expect(janela).toContainText('Linha 4: as coordenadas não são de Portugal continental.')
  await janela.getByRole('button', { name: 'Usar estas entregas' }).click()
  await expect(estado(page)).toContainText('Todas as entregas dentro do horário', { timeout: 20_000 })
  const [ficheiro] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar plano' }).click()])
  const texto = readFileSync(await ficheiro.path(), 'utf8')
  expect(texto).toContain("'=Loja;Soure")
  expect(texto).toContain('A2;Loja;Lousã')
})

test('funciona sem mapa, é acessível e não desloca na horizontal', async ({ page }) => {
  await page.unroute(/openfreemap\.org/)
  await page.route(/openfreemap\.org/, (r) => r.abort())
  await page.goto('/projetos/rotas/')
  await expect(page.getByText('Mapa de fundo indisponível')).toBeVisible()
  await expect(page.getByRole('button', { name: /Mover / })).toHaveCount(45)
  for (const nome of ['Rotas', /^Entregas/, 'Comparar', 'Carrinhas e custos']) {
    await aba(page, nome)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${nome}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 320, height: 700 })
  await aba(page, 'Rotas')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
