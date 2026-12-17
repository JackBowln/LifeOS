import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

const isCI = !!process.env.CI

// Portas dedicadas ao LifeOS nos testes. Não reaproveitamos servidores já abertos:
// um servidor de outro projeto na mesma porta faria os testes validarem o app errado.
const DEV_PORT = 4273
const PREVIEW_PORT = 4173

// Os testes E2E rodam com os emuladores do Firebase (ver script test:e2e na raiz).
// Matriz inicial enxuta (Chromium desktop e Android). Firefox/WebKit entram na Fase 8.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${isCI ? PREVIEW_PORT : DEV_PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-android', use: { ...devices['Pixel 5'] } },
  ],
  webServer: {
    // Variável de processo sobrescreve apps/web/.env: os testes nunca tocam um projeto real.
    command: isCI
      ? `VITE_USE_FIREBASE_EMULATORS=true pnpm run build && pnpm run preview --port ${PREVIEW_PORT} --strictPort`
      : // --bypass-lock: outro servidor Vite deste projeto (ex.: o do desenvolvedor) não deve impedir os testes.
        `VITE_USE_FIREBASE_EMULATORS=true pnpm run dev --port ${DEV_PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${isCI ? PREVIEW_PORT : DEV_PORT}`,
    reuseExistingServer: false,
  },
})
