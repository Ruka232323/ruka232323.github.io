import { defineConfig, devices } from '@playwright/test'

// Usa o Chrome ou o Edge já instalado; CANAL=chromium usa o navegador do Playwright.
const channel = process.env.CANAL ?? (process.platform === 'win32' ? 'msedge' : 'chrome')
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 3 : 7,
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: process.env.ALVO ?? 'http://localhost:4173', channel, locale: 'pt-PT', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'celular', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: process.env.ALVO ? undefined : { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: false },
})
