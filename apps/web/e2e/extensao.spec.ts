import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import { inboxCaptureHash } from '@lifeos/contracts'
import { TEST_PASSWORD, criarEspaco, fillSignUpForm, signUpAndEnter, uniqueEmail } from './fixtures'

const RAIZ = join(import.meta.dirname, '../../..')
/** Uma porta por processo de teste, para cópias em paralelo não se misturarem. */
const DEPURACAO = 9339 + Number(process.env.TEST_PARALLEL_INDEX ?? 0)
const VAGA = 'https://exemplo.test/vaga?a=1&b=2'

/** Aciona o ícone da extensão na aba indicada, como um clique: é isso que libera o `activeTab`. */
async function clicarNoIcone(context: BrowserContext, url: string): Promise<Page> {
  const cdp = await context.browser()!.newBrowserCDPSession()
  const { extensions } = await cdp.send('Extensions.getExtensions')
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] })
  await cdp.send('Extensions.triggerAction', {
    id: extensions[0]!.id,
    targetId: targetInfos.find((target) => target.url === url)!.targetId,
  })
  // A janela da extensão não vira `page` neste contexto: só uma conexão nova a enxerga.
  let popup: Page | undefined
  await expect(async () => {
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEPURACAO}`)
    popup = browser
      .contexts()
      .flatMap((entry) => entry.pages())
      .find((entry) => entry.url().endsWith('/popup.html'))
    if (!popup) await browser.close()
    expect(popup).toBeTruthy()
  }).toPass()
  return popup!
}

test('Extensão: salva a página na conta ou abre o LifeOS preenchido (LIFE-47)', async ({
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Extensão só roda no Chrome de desktop')
  test.setTimeout(120_000)

  const extensao = testInfo.outputPath('extensao')
  execFileSync('pnpm', ['exec', 'vite', 'build', '--bypass-lock', '--outDir', extensao], {
    cwd: join(RAIZ, 'extension'),
    env: { ...process.env, VITE_USE_FIREBASE_EMULATORS: 'true', VITE_APP_URL: baseURL },
  })
  const context = await chromium.launchPersistentContext(testInfo.outputPath('perfil'), {
    channel: 'chromium',
    baseURL,
    args: [
      `--disable-extensions-except=${extensao}`,
      `--load-extension=${extensao}`,
      '--enable-unsafe-extension-debugging',
      `--remote-debugging-port=${DEPURACAO}`,
    ],
  })
  try {
    await context.route('https://exemplo.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<title>Vaga & cia</title><p id="trecho">Remoto, 100% & horário livre</p>',
      }),
    )
    const app = await context.newPage()
    const email = uniqueEmail('extensao')
    await signUpAndEnter(app, email)
    await criarEspaco(app, 'Família')

    const site = await context.newPage()
    await site.goto(VAGA)
    await site.locator('#trecho').selectText()

    // Sem conta na extensão: abre o LifeOS preenchido, e nada é gravado antes do toque em Capturar.
    let popup = await clicarNoIcone(context, VAGA)
    const texto = 'Vaga & cia\n\nRemoto, 100% & horário livre'
    await expect(popup.getByLabel('O que guardar')).toHaveValue(texto)
    // `setLegacyMode`: sem ele, o axe abre outra aba, e a janela da extensão fecha ao perder o foco.
    const acessibilidade = await new AxeBuilder({ page: popup }).setLegacyMode().analyze()
    expect(acessibilidade.violations).toEqual([])
    await popup.screenshot({ path: testInfo.outputPath('janela.png') })
    const [aberta] = await Promise.all([
      context.waitForEvent('page'),
      popup.getByRole('button', { name: 'Conferir e salvar no LifeOS' }).click(),
    ])
    await expect(aberta.getByLabel('O que você quer guardar?')).toHaveValue(texto)
    await expect(aberta.getByLabel('Link (opcional)')).toHaveValue(VAGA)
    await expect(aberta.getByRole('button', { name: 'Capturar', exact: true })).toBeFocused()
    await expect(aberta.getByRole('heading', { name: 'Pendentes (0)' })).toBeVisible()
    await aberta.close()

    // Com conta: senha errada avisa; depois salva no espaço escolhido sem sair da página.
    await site.bringToFront()
    popup = await clicarNoIcone(context, VAGA)
    await popup.getByText('Entrar para salvar sem sair da página').click()
    await popup.getByLabel('E-mail').fill(email)
    await popup.getByLabel('Senha').fill('senha-errada')
    await popup.getByRole('button', { name: 'Entrar' }).click()
    await expect(popup.getByRole('alert')).toHaveText('E-mail ou senha incorretos.')
    await popup.getByLabel('Senha').fill(TEST_PASSWORD)
    await popup.getByRole('button', { name: 'Entrar' }).click()
    await popup.getByLabel('Espaço').selectOption({ label: 'Família' })
    await popup.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(popup.getByRole('status')).toHaveText('Salvo na Caixa de entrada de Família.')

    // A sessão e o último espaço continuam na próxima abertura.
    await popup.close()
    await site.bringToFront()
    popup = await clicarNoIcone(context, VAGA)
    await expect(popup.getByLabel('Espaço').locator('option:checked')).toHaveText('Família')

    await app.bringToFront()
    await app.goto('/caixa-de-entrada')
    await expect(app.getByRole('heading', { name: 'Pendentes (1)' })).toBeVisible()
    await expect(app.getByText('Remoto, 100% & horário livre')).toBeVisible()
    await expect(app.getByRole('link', { name: VAGA })).toBeVisible()
  } finally {
    await context.close()
  }
})

test('Caixa de entrada: recebe a página da extensão e só grava ao capturar (LIFE-47)', async ({
  page,
}) => {
  const captura = inboxCaptureHash({ text: 'Vaga & cia: 100%', url: VAGA, kind: 'link' })
  // Sem sessão: a captura sobrevive ao login.
  await page.goto(`/caixa-de-entrada${captura}`)
  await expect(page).toHaveURL(/\/entrar/)
  await fillSignUpForm(page, uniqueEmail('captura-extensao'))
  await expect(page).toHaveURL(/\/caixa-de-entrada$/)

  await expect(page.getByText('Página recebida. Para guardar, toque em Capturar')).toBeVisible()
  await expect(page.getByLabel('O que você quer guardar?')).toHaveValue('Vaga & cia: 100%')
  await expect(page.getByLabel('Tipo')).toHaveValue('link')
  await expect(page.getByRole('heading', { name: 'Pendentes (0)' })).toBeVisible()
  // O botão já está selecionado: basta Enter (LIFE-117).
  await expect(page.getByRole('button', { name: 'Capturar', exact: true })).toBeFocused()
  await page.screenshot({ path: test.info().outputPath('recebida.png') })
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Pendentes (1)' })).toBeVisible()
  await expect(page.getByRole('link', { name: VAGA })).toBeVisible()
})
