import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { contrato, type Pedir } from '../../server/contrato'

const viaPagina = (page: Page): Pedir => (caminho, pedido = {}) => page.evaluate(async ([url, { metodo = 'GET', cabecalhos = {}, corpo, cru }]) => {
  const body = cru ?? (corpo === undefined ? undefined : JSON.stringify(corpo))
  const r = await fetch(url, { method: metodo, headers: { ...(corpo !== undefined && { 'Content-Type': 'application/json' }), ...cabecalhos }, ...(body !== undefined && { body }) })
  const texto = await r.text()
  return { status: r.status, cabecalhos: Object.fromEntries(r.headers), corpo: texto ? JSON.parse(texto) : null }
}, [caminho, pedido] as const)

const abrir = async (page: Page, hash = '') => {
  await page.goto(`/projetos/api/${hash}`)
  await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeVisible()
}
const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar', exact: true }).click()
const resposta = (page: Page) => page.getByRole('region', { name: 'Resposta' })
const status = (page: Page, codigo: string) => expect(resposta(page).locator('strong')).toHaveText(codigo)

test('o Service Worker cumpre o mesmo contrato que o Node, com IndexedDB', async ({ page }) => {
  await abrir(page)
  await expect(page.getByText('Quem responde agora é um Service Worker')).toBeVisible()
  for (const { nome, rodar } of contrato) await test.step(nome, () => rodar(viaPagina(page), expect))
})

test('os dados sobrevivem ao fim do Service Worker', async ({ page }) => {
  await abrir(page)
  const pedir = viaPagina(page)
  const { corpo } = await pedir('/api/v1/tarefas', { metodo: 'POST', corpo: { titulo: 'Fica' } })
  await page.evaluate(async () => { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister() })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeVisible()
  expect((await pedir(`/api/v1/tarefas/${corpo.id}`)).corpo.titulo).toBe('Fica')
})

test('funciona sem internet depois da primeira visita', async ({ page, context }) => {
  await abrir(page)
  // Espera o cache das duas páginas ficar completo.
  await expect.poll(() => page.evaluate(async () => {
    const nomes = await caches.keys()
    const chaves = nomes.length ? await (await caches.open(nomes[0]!)).keys() : []
    return chaves.map((r) => new URL(r.url)).filter((u) => u.pathname.startsWith('/projetos/')).length + (chaves.length > 8 ? 1 : 0)
  })).toBe(3)
  await page.waitForTimeout(500)
  await context.setOffline(true)
  // Prova de que a rede caiu também para o worker.
  expect(await page.evaluate(() => fetch('/nao-guardado.txt').then(() => 'chegou', () => 'caiu'))).toBe('caiu')

  await page.reload()
  await enviar(page)
  await status(page, '200')
  // O Quadro nunca foi aberto nesta visita e mesmo assim abre e grava.
  await page.goto('/projetos/quadro/')
  await page.getByRole('button', { name: 'Nova tarefa' }).click()
  await page.getByLabel('Título').fill('Criada sem internet')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Criada sem internet', exact: true })).toBeVisible()
  await page.goto('/projetos/relevo/')
  await expect(page.getByRole('heading', { name: 'Sem internet' })).toBeVisible()
})

test('só guarda respostas do próprio site', async ({ page }) => {
  await abrir(page)
  await page.reload()
  const origens = await page.evaluate(async () => {
    const urls: string[] = []
    for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) urls.push(r.url)
    return urls
  })
  expect(origens.length).toBeGreaterThan(0)
  const { origin } = new URL(page.url())
  expect(origens.filter((u) => !u.startsWith(origin) || u.includes('/api/v1'))).toEqual([])
})

test('sem Service Worker, como em navegadores de aplicativos, a página executa a API', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'serviceWorker', { value: undefined }))
  await abrir(page)
  await expect(page.getByText('a própria página executa a API')).toBeVisible()
  await enviar(page)
  await status(page, '200')
})

test('recarga forçada não derruba a API', async ({ page, context }) => {
  await abrir(page)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Page.reload', { ignoreCache: true })
  await page.waitForLoadState()
  await enviar(page)
  await status(page, '200')
})

test('altera, provoca o conflito e se recupera pela tela', async ({ page }) => {
  await abrir(page, '#alterarTarefa')
  await enviar(page)
  await status(page, '200')
  await enviar(page)
  await status(page, '412')
  await page.getByRole('button', { name: 'Usar no If-Match' }).click()
  await enviar(page)
  await status(page, '200')
  await page.getByLabel('Exemplo').selectOption('invalido')
  await enviar(page)
  await status(page, '422')
})

test('excluir pede confirmação', async ({ page }) => {
  await abrir(page, '#excluirTarefa')
  await enviar(page)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(resposta(page).getByText('Envie a requisição')).toBeVisible()
  await enviar(page)
  await page.getByRole('button', { name: 'Excluir', exact: true }).click()
  await status(page, '204')
})

test('documentação e respostas mudam de idioma', async ({ page }) => {
  await abrir(page, '#criarTarefa')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('heading', { name: 'Create a task' })).toBeVisible()
  await expect(page.getByLabel('Request body')).toHaveValue(/Write the report/)
  await page.getByLabel('Example').selectOption('invalido')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Cannot be empty.')).toBeVisible()
})

test('acessível e sem rolagem lateral', async ({ page }) => {
  await abrir(page, '#alterarTarefa')
  await enviar(page)
  await status(page, '200')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('escolher uma rota leva o foco e a tela até ela', async ({ page }) => {
  await abrir(page)
  await page.getByRole('link', { name: /Excluir uma tarefa/ }).click()
  const titulo = page.getByRole('heading', { name: 'Excluir uma tarefa' })
  await expect(titulo).toBeFocused()
  await expect(titulo).toBeInViewport()
})
