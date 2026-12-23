import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ecra = (p: Page) => p.locator('.crm')
const coluna = (p: Page, nome: string) => p.getByRole('region', { name: nome, exact: true })
const aba = (p: Page, nome: string) => p.getByRole('tab', { name: nome }).click()
const usarComo = (p: Page, nome: string) => p.getByLabel('Está a usar como').selectOption({ label: nome })

test.beforeEach(async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/projetos/crm/')
  await expect(page.getByRole('region', { name: 'Funil de oportunidades' })).toBeVisible({ timeout: 60_000 })
})

test('move um negócio pelo menu, deixa registo e continua lá depois de recarregar', async ({ page }) => {
  const cartao = coluna(page, 'Primeiro contacto').getByRole('listitem').first()
  const titulo = (await cartao.getByRole('button').textContent())!, cliente = (await cartao.locator('.crm-cliente').textContent())!
  const menu = page.getByLabel(`Mover ${titulo}, ${cliente}`)
  await menu.selectOption({ label: 'Negociação' })
  await expect(page.getByRole('status').filter({ hasText: `${titulo} passou para Negociação.` })).toBeVisible()
  await expect(coluna(page, 'Negociação').getByLabel(`Mover ${titulo}, ${cliente}`)).toBeFocused()
  await aba(page, 'Registo de alterações')
  await expect(page.getByRole('row').nth(1)).toContainText('Etapa: de Primeiro contacto para Negociação')
  await expect(page.getByRole('row').nth(1)).toContainText('Teresa Vilar')
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(coluna(page, 'Negociação').getByLabel(`Mover ${titulo}, ${cliente}`)).toBeVisible({ timeout: 60_000 })
})

test('uma perda exige motivo e um movimento pode ser anulado', async ({ page }) => {
  const cartao = coluna(page, 'Proposta enviada').getByRole('listitem').first()
  const nome = (await cartao.locator('select').getAttribute('aria-label'))!
  await cartao.locator('select').selectOption({ label: 'Perdida' })
  const janela = page.getByRole('dialog', { name: 'Dar como perdida' })
  await janela.getByRole('button', { name: 'Confirmar perda' }).click()
  await expect(janela).toBeVisible()
  await janela.getByLabel('Motivo da perda').selectOption('Preço')
  await janela.getByLabel('Detalhe, se houver').fill('8% acima do concorrente')
  await janela.getByRole('button', { name: 'Confirmar perda' }).click()
  await expect(coluna(page, 'Perdida').getByLabel(nome)).toBeVisible()
  await expect(coluna(page, 'Perdida')).toContainText('Preço: 8% acima do concorrente')
  await page.getByRole('button', { name: 'Anular' }).click()
  await expect(coluna(page, 'Proposta enviada').getByLabel(nome)).toBeVisible()
})

test('o perfil decide o que se vê e as tentativas de contornar falham', async ({ page }) => {
  await usarComo(page, 'André Pinho, Comercial')
  await expect(page.getByLabel('Responsável')).toHaveCount(0)
  await expect(ecra(page)).toContainText('Vê apenas as suas oportunidades.')
  await aba(page, 'Clientes')
  await page.getByRole('button', { name: /^Hotel Miradouro da Barra/ }).click()
  await expect(page.getByRole('heading', { name: 'Hotel Miradouro da Barra' })).toBeVisible()
  await expect(page.getByText('Só a direção pode alterar.')).toBeVisible()
  for (const nome of ['André Pinho, Comercial', 'Sílvia Rebelo, Chefe de vendas']) {
    await usarComo(page, nome)
    await aba(page, 'Segurança')
    await expect(page.getByText('10 de 10 com o resultado previsto')).toBeVisible({ timeout: 20_000 })
  }
  await page.getByText('Passar um cliente para outra empresa').click()
  await expect(ecra(page)).toContainText('new row violates row-level security policy for table "clientes"')
  await aba(page, 'Clientes')
  await expect(page.getByRole('button', { name: /^Adega Monte Rolo/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Hotel Miradouro da Barra/ })).toHaveCount(0)
})

test('cria um cliente, um contacto e uma oportunidade', async ({ page }) => {
  await aba(page, 'Clientes')
  await page.getByRole('button', { name: 'Novo cliente' }).click()
  const novo = page.getByRole('dialog', { name: 'Novo cliente' })
  await novo.getByLabel('Nome').fill('Pousada do Moinho Velho')
  await novo.getByLabel('NIF').fill('599990000')
  await novo.getByRole('button', { name: 'Guardar' }).click()
  await expect(novo.getByRole('alert')).toContainText('O NIF não é válido')
  await novo.getByLabel('NIF').fill('599 990 007')
  await novo.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('heading', { name: 'Pousada do Moinho Velho' })).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar contacto' }).click()
  await page.getByRole('dialog').getByLabel('Nome').fill('Olga Brito')
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.crm-contactos')).toContainText('Olga Brito')
  await page.locator('.crm-ficha').getByRole('button', { name: 'Nova oportunidade' }).click()
  const negocio = page.getByRole('dialog', { name: 'Nova oportunidade' })
  await negocio.getByLabel('Negócio').fill('Iluminação do jardim')
  await negocio.getByLabel('Valor em euros').fill('4200.50')
  await negocio.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('.crm-ficha').getByRole('button', { name: 'Iluminação do jardim' })).toBeVisible()
  await page.getByLabel('O que aconteceu').fill('Pediu visita ao local.')
  await page.getByRole('button', { name: 'Registar', exact: true }).click()
  await expect(page.locator('.crm-ficha')).toContainText('Pediu visita ao local.')
})

test('move um negócio por arrasto', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Em ecrã tátil usa-se o menu Mover')
  const cartao = coluna(page, 'Qualificada').getByRole('listitem').first()
  const nome = (await cartao.locator('select').getAttribute('aria-label'))!
  await cartao.dragTo(coluna(page, 'Proposta enviada').getByRole('listitem').first())
  await expect(coluna(page, 'Proposta enviada').getByLabel(nome)).toBeVisible()
})

test('sem falhas de acessibilidade nem deslocamento lateral', async ({ page }) => {
  for (const nome of ['Funil', 'Clientes', 'Previsão', 'Registo de alterações', 'Segurança']) {
    await aba(page, nome)
    await expect(page.getByRole('tabpanel')).not.toContainText(/A (carregar|calcular|correr|preparar)/, { timeout: 20_000 })
    const { violations } = await new AxeBuilder({ page }).include('main').analyze()
    expect(violations.map((v) => `${nome}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
})
