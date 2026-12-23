import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const abrir = async (page: Page) => {
  await page.goto('/projetos/quadro/')
  await expect(page.getByRole('button', { name: 'Nova tarefa' })).toBeVisible()
}
const coluna = (page: Page, nome: string) => page.getByRole('region', { name: nome, exact: true })
const titulos = (page: Page, nome: string) => coluna(page, nome).getByRole('heading', { level: 3 }).allTextContents()
const alca = (page: Page, titulo: string) => page.getByRole('button', { name: `Mover: ${titulo}` })
const salvo = (page: Page) => expect(page.getByText('Salvando')).toHaveCount(0)

const PRIMEIRA = 'Experimente me arrastar'
const SEGUNDA = 'Abrir o Quadro em duas abas'

test('cria, edita, busca, exclui e desfaz; tudo continua lá depois de recarregar', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Adicionar em Fazendo' }).click()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Escreva um título para salvar.')).toBeVisible()
  await page.getByLabel('Título').fill('Revisão da proposta')
  await page.getByLabel('Prioridade').selectOption('alta')
  await page.getByRole('button', { name: 'Salvar' }).click()
  expect((await titulos(page, 'Fazendo')).at(-1)).toBe('Revisão da proposta')

  await page.getByRole('button', { name: 'Revisão da proposta', exact: true }).click()
  await page.getByLabel('Título').fill('Revisão final')
  await page.getByLabel('Coluna').selectOption('feito')
  await page.getByRole('button', { name: 'Salvar' }).click()
  expect((await titulos(page, 'Feito')).at(-1)).toBe('Revisão final')

  await page.getByLabel('Buscar').fill('revisao')
  await expect(page.getByText('1 de 8')).toBeVisible()
  await page.getByLabel('Buscar').fill('')

  const antes = await titulos(page, 'A fazer')
  await page.getByRole('button', { name: SEGUNDA, exact: true }).click()
  await page.getByRole('button', { name: 'Excluir', exact: true }).click()
  expect(await titulos(page, 'A fazer')).not.toContain(SEGUNDA)
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click()
  await expect.poll(() => titulos(page, 'A fazer')).toEqual(antes)
  await salvo(page)
  await page.reload()
  await expect.poll(() => titulos(page, 'A fazer')).toEqual(antes)
  expect((await titulos(page, 'Feito')).at(-1)).toBe('Revisão final')
})

test('move pelo teclado, anuncia e mantém o foco; Esc desfaz', async ({ page }) => {
  await abrir(page)
  await alca(page, PRIMEIRA).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByText('Em A fazer, posição 2 de 3.')).toBeAttached()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('Em Fazendo, posição 2 de 3.')).toBeAttached()
  await expect(alca(page, PRIMEIRA)).toBeFocused()
  await page.keyboard.press('Escape')
  expect((await titulos(page, 'A fazer'))[0]).toBe(PRIMEIRA)
  await expect(alca(page, PRIMEIRA)).toBeFocused()

  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Solta em Fazendo, posição 1 de 3.')).toBeAttached()
  await expect(alca(page, PRIMEIRA)).toBeFocused()
  await salvo(page)
  await page.reload()
  await expect.poll(async () => (await titulos(page, 'Fazendo'))[0]).toBe(PRIMEIRA)
})

test('move por botões, sem arrastar', async ({ page }) => {
  await abrir(page)
  await alca(page, PRIMEIRA).click()
  await page.getByRole('button', { name: 'Descer' }).click()
  await page.getByRole('button', { name: 'Soltar aqui' }).click()
  expect((await titulos(page, 'A fazer')).slice(0, 2)).toEqual([SEGUNDA, PRIMEIRA])
})

test('arrasta com o mouse e grava o lugar', async ({ page, isMobile }) => {
  test.skip(isMobile, 'o toque tem teste próprio')
  await abrir(page)
  const de = (await page.getByRole('button', { name: PRIMEIRA, exact: true }).boundingBox())!
  const ate = (await coluna(page, 'Feito').getByRole('listitem').nth(1).boundingBox())!
  await page.mouse.move(de.x + 20, de.y + 5)
  await page.mouse.down()
  await page.mouse.move(de.x + 60, de.y + 20, { steps: 3 })
  await page.mouse.move(ate.x + 60, ate.y + 4, { steps: 8 })
  await expect(page.locator('.qd-fenda')).toHaveCount(1)
  await page.mouse.up()
  expect((await titulos(page, 'Feito'))[1]).toBe(PRIMEIRA)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await salvo(page)
  await page.reload()
  await expect.poll(async () => (await titulos(page, 'Feito'))[1]).toBe(PRIMEIRA)
})

test('no toque, a alça arrasta e o resto da tira rola a página', async ({ page, context, isMobile }) => {
  test.skip(!isMobile, 'só no celular')
  await abrir(page)
  const cdp = await context.newCDPSession(page)
  const toque = async (x: number, y0: number, y1: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] })
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 10 }] })
      await page.waitForTimeout(16)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const antes = await titulos(page, 'A fazer')
  await alca(page, SEGUNDA).scrollIntoViewIfNeeded()
  await page.evaluate(() => scrollBy({ top: 200, behavior: 'instant' }))
  let y = await page.evaluate(() => scrollY)
  const corpo = (await page.getByRole('button', { name: SEGUNDA, exact: true }).boundingBox())!
  await toque(corpo.x + 40, corpo.y + 8, corpo.y - 120)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y)
  expect(await titulos(page, 'A fazer')).toEqual(antes)

  await page.evaluate(() => document.querySelector('.qd-baias')!.scrollIntoView({ behavior: 'instant' }))
  await page.waitForTimeout(400)
  y = await page.evaluate(() => scrollY)
  const a = (await alca(page, PRIMEIRA).boundingBox())!
  const b = (await page.locator('[data-coluna=afazer] li').nth(1).boundingBox())!
  await page.evaluate(() => {
    const w = window as unknown as { saltos: number[] }
    w.saltos = []
    addEventListener('scroll', () => w.saltos.push(scrollY))
  })
  await toque(a.x + 20, a.y + 25, b.y + b.height - 6)
  await expect.poll(() => titulos(page, 'A fazer')).toEqual([SEGUNDA, PRIMEIRA, antes[2]])
  await salvo(page)
  // Nem um salto passageiro: a página não pode se mexer sob o dedo.
  expect(await page.evaluate(() => (window as unknown as { saltos: number[] }).saltos)).toEqual([])
  expect(await page.evaluate(() => scrollY)).toBe(y)
})

test('duas abas: uma vê a outra, e a edição antiga não grava por cima', async ({ page, context }) => {
  await abrir(page)
  const outra = await context.newPage()
  await abrir(outra)
  await page.getByRole('button', { name: PRIMEIRA, exact: true }).click()

  await outra.getByRole('button', { name: PRIMEIRA, exact: true }).click()
  await outra.getByLabel('Título').fill('Mudou na outra')
  await outra.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Mudou na outra', includeHidden: true })).toBeAttached()

  await page.getByLabel('Título').fill('Minha edição')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('mudou em outra aba')).toBeVisible()
  expect((await titulos(page, 'A fazer'))[0]).toBe('Mudou na outra')
  await page.getByRole('button', { name: 'Rever minha edição' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('Minha edição')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(outra.getByRole('button', { name: 'Minha edição', exact: true })).toBeVisible()
})

test('gravação que falha volta atrás e pode ser repetida', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => {
    const original = window.fetch
    window.fetch = (...a) => { window.fetch = original; void a; return Promise.reject(new TypeError('rede')) }
  })
  await alca(page, PRIMEIRA).click()
  await page.getByRole('button', { name: 'Para Fazendo' }).click()
  await page.getByRole('button', { name: 'Soltar aqui' }).click()
  await expect(page.getByText('A mudança não foi gravada.')).toBeVisible()
  expect((await titulos(page, 'A fazer'))[0]).toBe(PRIMEIRA)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect.poll(async () => (await titulos(page, 'Fazendo'))[0]).toBe(PRIMEIRA)
})

test('quadro vazio orienta, e repor pede confirmação', async ({ page }) => {
  await abrir(page)
  await page.evaluate(async () => {
    const { itens } = await (await fetch('/api/v1/tarefas')).json()
    for (const t of itens) await fetch(`/api/v1/tarefas/${t.id}`, { method: 'DELETE', headers: { 'If-Match': '*' } })
  })
  await page.reload()
  await expect(page.getByText('Nada aqui.')).toHaveCount(3)
  await page.getByRole('button', { name: 'Repor exemplos' }).click()
  await page.getByRole('button', { name: 'Apagar e repor' }).click()
  await expect(page.getByRole('button', { name: PRIMEIRA, exact: true })).toBeVisible()
})

test('acessível nos dois idiomas, com alvos de 44px e sem rolagem lateral', async ({ page }) => {
  await abrir(page)
  await alca(page, PRIMEIRA).click()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const pequenos = await page.locator('.qd button:not(.qd-abrir), .qd input').evaluateAll((es) => es.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent))
  expect(pequenos).toEqual([])
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: 'New task' }).click()
  await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
