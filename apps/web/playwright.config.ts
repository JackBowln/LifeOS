import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

const isCI = !!process.env.CI
// O CI divide os testes em partes (E2E_PARTE=1/8). Sem a variável, roda tudo.
const [current, total] = (process.env.E2E_PARTE ?? '1/1').split('/').map(Number)

// Portas dedicadas ao LifeOS nos testes. Não reaproveitamos servidores já abertos:
// um servidor de outro projeto na mesma porta faria os testes validarem o app errado.
const DEV_PORT = 4273
const PREVIEW_PORT = 4173

// Os testes E2E rodam com os emuladores do Firebase (ver script test:e2e na raiz).
// Matriz: Chromium desktop e Android (Pixel 5); Firefox e WebKit desktop na Fase 8, no CI.
export default defineConfig({
  testDir: './e2e',
  // A suíte roda sob a CSP de produção e falha se algo for bloqueado (ADR-159).
  globalTeardown: './e2e/csp-teardown.ts',
  // No CI (mais lento, um worker) o cadastro inicial de cada teste passa de 30 s em celular.
  timeout: isCI ? 60_000 : 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  shard: { current: current!, total: total! },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${isCI ? PREVIEW_PORT : DEV_PORT}`,
    trace: 'on-first-retry',
    // O build de preview registra o service worker do PWA, que intercepta requisições cross-origin
    // (ex.: Open Library) fora do alcance de page.route no WebKit. Em dev não há SW: o mesmo vale aqui.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-android', use: { ...devices['Pixel 5'] } },
    // Firefox e WebKit rodam no CI (E2E_TODOS_NAVEGADORES=1). Localmente, o Firefox empacotado
    // não abre no macOS 27 beta ("Could not find profile folder"); use a variável só se abrir.
    ...(process.env.E2E_TODOS_NAVEGADORES === '1'
      ? [
          { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit-desktop', use: { ...devices['Desktop Safari'] } },
        ]
      : []),
  ],
  webServer: {
    command: isCI
      ? `pnpm run build && pnpm run preview --port ${PREVIEW_PORT} --strictPort`
      : // --bypass-lock: outro servidor Vite deste projeto (ex.: o do desenvolvedor) não deve impedir os testes.
        `pnpm run dev --port ${DEV_PORT} --strictPort --bypass-lock`,
    // Variável de processo sobrescreve apps/web/.env: os testes nunca tocam um projeto real. Vale para
    // o build e para a prévia, que também a lê para liberar os emuladores na CSP.
    env: { VITE_USE_FIREBASE_EMULATORS: 'true', E2E_CSP: '1' },
    url: `http://localhost:${isCI ? PREVIEW_PORT : DEV_PORT}`,
    reuseExistingServer: false,
  },
})
