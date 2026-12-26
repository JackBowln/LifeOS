import { expect, test } from '@playwright/test'
import { criarEspaco, enviarConvite, fillSignUpForm, signUpAndEnter, uniqueEmail } from './fixtures'

const AUTH_EMULATOR = 'http://127.0.0.1:9099'
const PROJECT_ID = 'demo-lifeos'

test.describe('Autenticação e espaços', () => {
  test('visitante é enviado para /entrar e volta ao destino após entrar', async ({ page }) => {
    await page.goto('/assistente')
    await expect(page).toHaveURL(/\/entrar\?redirect=(%2F|\/)assistente$/)

    await fillSignUpForm(page, uniqueEmail('retorno'))
    await expect(page).toHaveURL(/\/assistente$/)
    await expect(
      page.getByRole('heading', { level: 2, name: 'Ainda não disponível' }),
    ).toBeVisible()
  })

  test('usuário logado não volta para a tela de entrada', async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('logado'))
    await page.goto('/entrar')
    await expect(page).toHaveURL(/\/hoje$/)
  })

  test('sair da conta volta para a tela de entrada e bloqueia a área logada', async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('sair'))
    await page.goto('/configuracoes?grupo=conta')
    await page.getByRole('button', { name: 'Sair da conta', exact: true }).click()
    await expect(page).toHaveURL(/\/entrar/)

    await page.goto('/hoje')
    await expect(page).toHaveURL(/\/entrar\?redirect=/)
  })

  test('senha incorreta mostra erro de forma acessível', async ({ page }) => {
    await page.goto('/entrar')
    await page.getByLabel('E-mail').fill(uniqueEmail('inexistente'))
    await page.getByLabel('Senha').fill(`${'x'.repeat(10)}`)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByRole('alert').first()).toBeVisible()
    await expect(page).toHaveURL(/\/entrar/)
  })

  test('cria espaço compartilhado e gera um convite com link', async ({ page }) => {
    const owner = uniqueEmail('dono')
    const guest = uniqueEmail('convidado')
    await signUpAndEnter(page, owner)

    await criarEspaco(page, 'Casa de teste')

    await page.getByRole('button', { name: 'Convidar alguém' }).click()
    await enviarConvite(page, guest, 'editor')
    await expect(page.getByRole('button', { name: 'Revogar', exact: true })).toBeVisible()
  })

  test('convidado não confirmado é orientado e aceita após confirmar o e-mail', async ({
    page,
    browser,
    request,
  }) => {
    const owner = uniqueEmail('dono-aceite')
    const guest = uniqueEmail('convidado-aceite')
    await signUpAndEnter(page, owner)

    await criarEspaco(page, 'Casa aceite')
    await page.getByRole('button', { name: 'Convidar alguém' }).click()
    const inviteLink = await enviarConvite(page, guest)

    // Convidado em um contexto separado (outro navegador), sem confirmar o e-mail ainda.
    const guestContext = await browser.newContext()
    const guestPage = await guestContext.newPage()
    await signUpAndEnter(guestPage, guest)
    await guestPage.goto(inviteLink)
    await expect(guestPage.getByRole('button', { name: 'Já confirmei o e-mail' })).toBeVisible()

    // Confirma o e-mail pelo link de ação do emulador (equivale a clicar no e-mail).
    const codes = await request.get(`${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)
    const { oobCodes } = (await codes.json()) as {
      oobCodes: { email: string; requestType: string; oobLink: string }[]
    }
    const verification = oobCodes
      .filter((code) => code.email === guest && code.requestType === 'VERIFY_EMAIL')
      .at(-1)
    expect(verification, 'link de verificação do convidado').toBeDefined()
    await guestPage.goto(verification!.oobLink)

    await guestPage.goto(inviteLink)
    await guestPage.getByRole('button', { name: 'Já confirmei o e-mail' }).click()
    await expect(guestPage.getByRole('status')).toContainText(/Convite aceito/)

    await guestPage.goto('/hoje')
    await expect(guestPage.locator('#espaco-ativo')).toContainText('Casa aceite')
    await guestContext.close()
  })
})
