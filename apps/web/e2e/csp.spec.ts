import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { CSP_LOG } from '../csp.ts'
import { BLOQUEIO_DE_TESTE } from './csp-teardown.ts'
import { abrirColecao, abrirNovoItem, criarColecao, signUpAndEnter, uniqueEmail } from './fixtures'

test('a política bloqueia um endereço fora da lista e avisa o servidor', async ({ page }, {
  project,
}) => {
  await page.goto('/entrar')
  const endereco = `${BLOQUEIO_DE_TESTE}/${project.name}`
  const bloqueada = page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', (event) => {
          resolve(`${event.effectiveDirective} ${event.disposition}`)
        })
      }),
  )
  const resultado = await page.evaluate(
    (url) =>
      fetch(url).then(
        () => 'passou',
        () => 'bloqueado',
      ),
    endereco,
  )
  expect(resultado).toBe('bloqueado')
  expect(await bloqueada).toBe('connect-src enforce')
  await expect
    .poll(() => existsSync(CSP_LOG) && readFileSync(CSP_LOG, 'utf8').includes(BLOQUEIO_DE_TESTE))
    .toBe(true)
})

/**
 * Vai até onde a CSP alcança: o script do Google, o quadro que recebe a resposta e a janela. O resto
 * acontece na página do emulador, que depende da internet e trava com a máquina carregada.
 */
test('o login com o Google abre a janela e o quadro de resposta', async ({ page }) => {
  await page.goto('/entrar')
  // O apoio do Google carrega sozinho: o Safari só abre a janela se nada esperar depois do toque.
  await expect
    .poll(() => page.frames().some((quadro) => quadro.url().includes('/emulator/auth/iframe')))
    .toBe(true)
  const abrindo = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  await (
    await abrindo
  ).waitForURL(/\/emulator\/auth\/handler.*providerId=google\.com/, {
    waitUntil: 'commit',
  })
  expect(page.frames().some((quadro) => quadro.url().includes('/emulator/auth/iframe'))).toBe(true)
})

test('a câmera abre e lê o código de barras', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Só o Chromium tem câmera de mentira no Playwright.')
  await page.addInitScript(() => {
    // Câmera: um canvas em movimento. O leitor nativo não existe em todo sistema.
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')!
      setInterval(() => context.fillRect(0, 0, Math.random() * 300, 150), 50)
      return canvas.captureStream()
    }
    Object.assign(window, {
      BarcodeDetector: class {
        async detect(video: HTMLVideoElement) {
          return video.videoWidth > 0 ? [{ rawValue: '9788535902778' }] : []
        }
      },
    })
  })
  await signUpAndEnter(page, uniqueEmail('camera'))
  await criarColecao(page, 'Livros', [['ISBN', 'barcode']])
  await abrirColecao(page, 'Livros')
  const folha = await abrirNovoItem(page)
  await folha.getByRole('button', { name: 'Ler com a câmera' }).click()
  await expect(folha.getByPlaceholder('Somente números')).toHaveValue('9788535902778')
})
