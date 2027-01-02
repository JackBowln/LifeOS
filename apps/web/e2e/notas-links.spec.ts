import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { abrirNota, acionarBotao, novaNota, signUpAndEnter, uniqueEmail } from './fixtures'

const corpo = (page: Page) => page.getByRole('textbox', { name: 'Texto', exact: true })

async function criarNota(page: Page, titulo: string): Promise<void> {
  await novaNota(page)
  await page.locator('#nota-titulo').fill(titulo)
  await salvar(page)
}
async function salvar(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Salvar agora' }))
  await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
}

test('Notas: [[nota]] abre a nota ligada, que mostra quem aponta para ela (LIFE-18)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('notas-links'))
  await novaNota(page)
  await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
  await criarNota(page, 'Pão & café')
  await criarNota(page, 'Compras')

  // O menu do [[ acha pelo começo, sem acento, e grava o título como está na nota.
  await corpo(page).click()
  await page.keyboard.type('Ver [[pao')
  await expect(page.getByRole('option', { name: 'Pão & café' })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type(' e [[Não existe]]')
  await expect(corpo(page)).toHaveText('Ver [[Pão & café]] e [[Não existe]]')
  await salvar(page)

  const links = page.getByRole('region', { name: 'Links desta nota' })
  await expect(links.getByRole('button', { name: 'Pão & café' })).toBeVisible()
  await expect(links).toContainText('Sem nota com este título: Não existe')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])

  await corpo(page).locator('.note-link', { hasText: 'Não existe' }).click()
  await expect(page.getByText('Nenhuma nota com o título "Não existe".')).toBeVisible()
  await expect(page.locator('#nota-titulo')).toHaveValue('Compras')

  // Clique no texto: abre a outra nota e leva o foco para ela. O link fica logo abaixo da barra do
  // editor, onde a página rolava ao apertar o botão e o clique se perdia.
  await corpo(page).evaluate((editor) => {
    const bar = document.querySelector('[role="toolbar"]')!.parentElement!
    const gap = () =>
      editor.querySelector('.note-link')!.getBoundingClientRect().top -
      bar.getBoundingClientRect().bottom
    // A barra só fica presa depois da primeira rolagem.
    for (let step = 0; step < 3; step += 1) window.scrollBy(0, gap() - 4)
  })
  await corpo(page).locator('.note-link', { hasText: 'Pão' }).click()
  await expect(page.locator('#nota-titulo')).toHaveValue('Pão & café')
  await expect(page.getByRole('heading', { name: 'Editar nota' })).toBeFocused()

  // Volta pelo backlink, também depois de recarregar.
  await page.reload()
  await abrirNota(page, 'Pão & café')
  const apontam = page.getByRole('region', { name: 'Notas que apontam para esta' })
  await acionarBotao(apontam.getByRole('button', { name: 'Compras' }))
  await expect(page.locator('#nota-titulo')).toHaveValue('Compras')
  await expect(corpo(page)).toHaveText('Ver [[Pão & café]] e [[Não existe]]')
  await expect(apontam).toHaveCount(0)
})

test('Notas: renomear leva os links junto, sem sobrescrever outra edição (LIFE-86)', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('notas-renomear'))
  await criarNota(page, 'Casa')
  for (const titulo of ['Obra', 'Compras']) {
    await criarNota(page, titulo)
    await corpo(page).fill(`${titulo}: ver [[Casa]]`)
    await salvar(page)
  }

  // Outra aba com a nota aberta e texto ainda não enviado.
  const outra = await context.newPage()
  await outra.goto('/notas')
  await abrirNota(outra, 'Compras')
  await expect(corpo(outra)).toHaveText('Compras: ver [[Casa]]')

  await abrirNota(page, 'Casa')
  const titulo = page.locator('#nota-titulo')
  // Vazio no meio do caminho não conta como nome novo.
  await titulo.fill('')
  await titulo.blur()
  await titulo.fill('Lar & cia')
  let soltar = () => {}
  const renomeada = new Promise<void>((resolve) => (soltar = resolve))
  await outra.route('**/documents:commit*', async (route) => {
    await renomeada
    await route.continue()
  })
  await corpo(outra).fill('Compras: ver [[Casa]] e leite')
  await page.bringToFront()
  await titulo.blur()
  await expect(page.getByText('Links atualizados em 2 notas para o título novo.')).toBeVisible({
    timeout: 15_000,
  })
  await expect(
    page
      .getByRole('region', { name: 'Notas que apontam para esta' })
      .getByRole('button', { name: 'Obra' }),
  ).toBeVisible()

  soltar()

  // A edição da outra aba não é perdida nem passa por cima: a pessoa decide.
  await outra.bringToFront()
  await expect(
    outra.getByText('Esta nota mudou em outro lugar enquanto você editava.'),
  ).toBeVisible({ timeout: 15_000 })
  await expect(corpo(outra)).toHaveText('Compras: ver [[Casa]] e leite')

  // Renomear e abrir logo a nota que cita: ela já vem com o título novo.
  await page.bringToFront()
  await titulo.fill('Apartamento')
  await abrirNota(page, 'Obra')
  await expect(corpo(page)).toHaveText('Obra: ver [[Apartamento]]')
  await page.reload()
  await expect(corpo(page)).toHaveText('Obra: ver [[Apartamento]]')
  await corpo(page).locator('.note-link').click()
  await expect(titulo).toHaveValue('Apartamento')

  // Se a conta recusa a gravação, o aviso fica até a nova tentativa dar certo.
  await page.route('**/documents:commit*', (route) =>
    route.request().postData()?.includes('[[Sobrado]]')
      ? route.fulfill({
          status: 403,
          headers: {
            'access-control-allow-origin': new URL(page.url()).origin,
            'access-control-allow-credentials': 'true',
          },
          json: { error: { status: 'PERMISSION_DENIED', message: 'recusado' } },
        })
      : route.continue(),
  )
  await titulo.fill('Sobrado')
  await titulo.blur()
  const aviso = page.getByRole('alert').filter({ hasText: 'ainda apontam para "Apartamento"' })
  await expect(aviso).toContainText('2 notas')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])
  await page.unroute('**/documents:commit*')
  await acionarBotao(aviso.getByRole('button', { name: 'Atualizar links' }))
  await expect(aviso).toHaveCount(0)
  await expect(page.getByText('Links atualizados em 2 notas para o título novo.')).toBeVisible()
})

test('Notas: um toque abre o link, e segurar ou arrastar não (LIFE-108)', async ({
  page,
  context,
  isMobile,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await context.route('https://exemplo.pt/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Fora</title>' }),
  )
  await signUpAndEnter(page, uniqueEmail('notas-abrir-link'))
  await novaNota(page)
  await acionarBotao(page.getByRole('button', { name: 'Markdown', exact: true }))
  const markdown =
    'Ver [o site do exemplo](https://exemplo.pt/a)\n\n[E-mail](mailto:a@exemplo.pt)\n\n[ruim](javascript:alert(1))'
  await page.locator('#nota-corpo').fill(markdown)
  await acionarBotao(page.getByRole('button', { name: 'Visual', exact: true }))
  const link = corpo(page).locator('a', { hasText: 'o site do exemplo' })
  await expect(link).toBeVisible()
  await link.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const tocar = (alvo: typeof link) => (isMobile ? alvo.tap() : alvo.click())

  if (browserName === 'chromium') {
    // Com texto ainda não salvo, o e-mail não pode perguntar se a pessoa quer sair da página.
    // Só o Chromium pergunta. Sem aplicativo de e-mail, o Firefox abre uma janela própria que prende a página.
    const avisos: string[] = []
    page.on('dialog', (dialog) => {
      avisos.push(dialog.type())
      void dialog.dismiss()
    })
    await corpo(page)
      .locator('p')
      .first()
      .click({ position: { x: 3, y: 5 } })
    await page.keyboard.type('x')
    await tocar(corpo(page).locator('a', { hasText: 'E-mail' }))
    await page.waitForTimeout(500)
    expect(avisos).toEqual([])
    await page.keyboard.press('ControlOrMeta+z')
  }

  await salvar(page)
  const texto = await corpo(page).innerText()

  const espera = context.waitForEvent('page')
  await tocar(link)
  const aba = await espera
  await expect(aba).toHaveURL('https://exemplo.pt/a')
  expect(await aba.evaluate(() => [window.opener, document.referrer])).toEqual([null, ''])
  await aba.close()
  await expect(corpo(page)).toHaveText(texto, { useInnerText: true })

  // Daqui em diante, só registra o que seria aberto.
  await page.evaluate(() => {
    const abertos: unknown[] = []
    Object.assign(window, { abertos })
    window.open = (...args) => (abertos.push(args.slice(0, 2)), null)
  })
  const abertos = () => page.evaluate(() => (window as unknown as { abertos: unknown[] }).abertos)
  await tocar(corpo(page).locator('a', { hasText: 'E-mail' }))
  expect(await abertos()).toEqual([['mailto:a@exemplo.pt', '_self']])
  await tocar(corpo(page).getByText('ruim'))

  await link.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const caixa = (await link.boundingBox())!
  const y = caixa.y + caixa.height / 2
  if (!isMobile) {
    await page.mouse.move(caixa.x + 4, y)
    await page.mouse.down()
    await page.mouse.move(caixa.x + caixa.width - 4, y, { steps: 5 })
    await page.mouse.up()
    expect(await page.evaluate(() => String(getSelection()).length)).toBeGreaterThan(5)
  } else if (browserName === 'chromium') {
    const cdp = await context.newCDPSession(page)
    const touchPoints = [{ x: caixa.x + 20, y }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await page.waitForTimeout(900)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(300)
  }
  expect(await abertos()).toHaveLength(1)

  // Logo depois do link, a barra troca e remove o endereço.
  const depois = { x: caixa.x + caixa.width + 12, y }
  if (isMobile) await page.touchscreen.tap(depois.x, depois.y)
  else await page.mouse.click(depois.x, depois.y)
  const botaoLink = page.getByRole('button', { name: 'Link', exact: true })
  await acionarBotao(botaoLink)
  await expect(page.getByLabel('Endereço')).toHaveValue('https://exemplo.pt/a')
  await page.getByLabel('Endereço').fill('https://exemplo.pt/b')
  await acionarBotao(page.getByRole('button', { name: 'Aplicar' }))
  await expect(link).toHaveAttribute('href', 'https://exemplo.pt/b')
  await acionarBotao(botaoLink)
  await acionarBotao(page.getByRole('button', { name: 'Remover link' }))
  await expect(link).toHaveCount(0)
  expect(await abertos()).toHaveLength(1)
})
