import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  accountDoc,
  EMULATOR_ADMIN,
  mockFunction,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
} from './fixtures'

/**
 * O Gmail exige uma conta real: aqui as funções que falam com ele são respondidas com exemplos, no
 * mesmo formato do contrato. Desconectar usa a função de verdade, no emulador.
 */
const resumo = (id: string, extra: object = {}) => ({
  id,
  from: 'Bia <bia@example.com>',
  subject: `Assunto ${id}`,
  date: '2026-12-20T10:00:00.000Z',
  unread: false,
  snippet: 'Come&ccedil;o &amp; fim',
  ...extra,
})
const lista = (messages: object[], extra: object = {}) => ({
  connected: true,
  canDraft: true,
  messages,
  nextPageToken: null,
  ...extra,
})

async function semViolacoes(page: Page, nome: string): Promise<void> {
  for (const tema of ['light', 'dark'] as const) {
    await usarTema(page, tema)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em ${nome}, tema ${tema}`).toEqual([])
    await page.screenshot({ path: test.info().outputPath(`${nome}-${tema}.png`), fullPage: true })
  }
}

test.describe('Gmail (LIFE-45)', () => {
  let email = ''
  const card = (page: Page) => page.locator('section[aria-labelledby="gmail-titulo"]')
  const emails = (page: Page) => page.getByRole('list', { name: 'E-mails', exact: true })

  async function gravaConexao(page: Page): Promise<string> {
    const url = await accountDoc(page, email, 'integrations/gmail')
    const gravou = await page.request.patch(url, {
      headers: EMULATOR_ADMIN,
      data: {
        fields: {
          provider: { stringValue: 'gmail' },
          connected: { booleanValue: true },
          connectedAt: { stringValue: '2026-12-01T09:00:00.000Z' },
          account: { stringValue: 'ana@example.com' },
        },
      },
    })
    expect(gravou.ok()).toBe(true)
    return url
  }

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('gmail')
    await signUpAndEnter(page, email)
  })

  test('sem conta conectada, a página leva a Configurações e a Caixa de entrada não muda', async ({
    page,
  }) => {
    await mockFunction(page, 'gmailMessages', async () =>
      lista([], { connected: false, canDraft: false }),
    )
    await page.goto('/caixa-de-entrada')
    await expect(page.getByText('Nada pendente.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'E-mails recebidos' })).toHaveCount(0)

    await page.goto('/emails')
    await page.getByRole('link', { name: 'Conectar em Configurações' }).click()
    await expect(card(page).getByRole('button', { name: 'Conectar Gmail' })).toBeVisible()
    await expect(card(page)).toContainText('o LifeOS nunca envia')
  })

  test('lista, procura e abre a mensagem só como texto', async ({ page }) => {
    await mockFunction(page, 'gmailMessages', async (data) => {
      const { query, pageToken } = data as { query: string; pageToken: string | null }
      if (query) return lista([resumo('b1', { subject: `Achado: ${query}` })])
      if (pageToken) return lista([resumo('m2')])
      return lista([resumo('m1', { unread: true })], { nextPageToken: 'p2' })
    })
    await mockFunction(page, 'gmailMessage', async () => ({
      message: {
        ...resumo('m1'),
        to: 'ana@example.com',
        content: [
          {
            kind: 'html',
            value:
              '<p>Olá, <b>Ana</b></p><img src="https://rastreio.example.com/x.png" onerror="document.title=\'invadido\'"><script>document.title="invadido"</script>',
          },
        ],
        truncated: false,
        attachments: ['conta.pdf'],
      },
    }))
    let rastreado = false
    await page.route('https://rastreio.example.com/**', (route) => {
      rastreado = true
      return route.abort()
    })

    await page.goto('/emails')
    await expect(emails(page).getByRole('listitem')).toHaveCount(1)
    await expect(emails(page)).toContainText('Começo & fim')
    await page.getByRole('button', { name: 'Mostrar mais' }).click()
    await expect(emails(page).getByRole('listitem')).toHaveCount(2)
    await semViolacoes(page, 'lista')

    await emails(page).getByRole('link', { name: 'Assunto m1 (não lida)' }).click()
    await expect(page.getByTestId('email-texto')).toHaveText('Olá, Ana')
    await expect(page.getByRole('heading', { name: 'Assunto m1' })).toBeFocused()
    await expect(page.getByText('conta.pdf')).toBeVisible()
    await expect(page.locator('article img')).toHaveCount(0)
    await semViolacoes(page, 'mensagem')
    expect(rastreado).toBe(false)
    expect(await page.title()).not.toContain('invadido')

    await page.goBack()
    await expect(emails(page).getByRole('listitem')).toHaveCount(2)
    await page.getByLabel('Procurar no Gmail').fill('fatura')
    await page.getByRole('button', { name: 'Procurar', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Resultados da busca' })).toBeVisible()
    await expect(emails(page)).toContainText('Achado: fatura')
    await page.getByRole('button', { name: 'Limpar busca' }).click()
    await expect(emails(page)).toContainText('Assunto m1')
  })

  test('cria o rascunho, avisa que não foi enviado e não oferece envio', async ({ page }) => {
    const criados: unknown[] = []
    await mockFunction(page, 'gmailMessages', async () => lista([]))
    await mockFunction(page, 'createGmailDraft', async (data) => {
      criados.push(data)
      return null
    })
    await page.goto('/emails')
    await page.getByRole('button', { name: 'Novo rascunho' }).click()
    const folha = page.getByRole('dialog', { name: 'Novo rascunho' })
    await expect(folha.getByRole('button', { name: /enviar/i })).toHaveCount(0)
    await folha.getByLabel('Para (opcional)').fill('bia@example.com, caio')
    await folha.getByLabel('Assunto').fill('Jantar')
    await folha.getByLabel('Mensagem').fill('Sábado às 20h?')
    await folha.getByRole('button', { name: 'Criar rascunho' }).click()
    await expect(folha.getByRole('alert')).toHaveText('Confira os endereços de e-mail')
    expect(criados).toEqual([])
    await semViolacoes(page, 'rascunho')

    await folha.getByLabel('Para (opcional)').fill('bia@example.com, caio@example.com')
    await folha.getByRole('button', { name: 'Criar rascunho' }).click()
    await expect(folha).toBeHidden()
    await expect(page.getByText('Ele ainda não foi enviado')).toBeVisible()
    await expect(page.getByRole('link', { name: /revise e envie no Gmail/ })).toHaveAttribute(
      'href',
      'https://mail.google.com/mail/#drafts',
    )
    expect(criados).toEqual([
      { to: ['bia@example.com', 'caio@example.com'], subject: 'Jantar', body: 'Sábado às 20h?' },
    ])
  })

  test('sem a permissão de rascunhos, explica e não mostra o botão', async ({ page }) => {
    await mockFunction(page, 'gmailMessages', async () => lista([], { canDraft: false }))
    await page.goto('/emails')
    await expect(page.getByText('A permissão para criar rascunhos não foi marcada')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Novo rascunho' })).toHaveCount(0)
  })

  test('com a conta conectada, a Caixa de entrada mostra os cinco últimos e abre um deles', async ({
    page,
  }) => {
    await gravaConexao(page)
    await mockFunction(page, 'gmailMessages', async () =>
      lista(Array.from({ length: 7 }, (_, index) => resumo(`m${index + 1}`))),
    )
    await mockFunction(page, 'gmailMessage', async () => ({ message: null }))
    await page.goto('/caixa-de-entrada')
    await expect(page.getByRole('heading', { name: 'E-mails recebidos' })).toBeVisible()
    await expect(emails(page).getByRole('listitem')).toHaveCount(5)
    await semViolacoes(page, 'entrada')
    await emails(page).getByRole('link', { name: 'Assunto m2' }).click()
    await expect(page.getByText('Esta mensagem não está mais no Gmail.')).toBeVisible()
    await page.getByRole('link', { name: 'Voltar para a lista' }).click()
    await expect(emails(page).getByRole('listitem')).toHaveCount(7)
  })

  test('conectar leva ao Google, e a volta confirma a conta', async ({ page }) => {
    const google = 'https://accounts.google.com/o/oauth2/v2/auth?state=s1'
    await page.route('https://accounts.google.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Autorização de teste</h1>' }),
    )
    await mockFunction(page, 'startGmailAuth', async () => ({ url: google }))
    await page.goto('/configuracoes?grupo=conexoes')
    await card(page).getByRole('button', { name: 'Conectar Gmail' }).click()
    await expect(page).toHaveURL(google)

    await mockFunction(page, 'completeGmailAuth', async () => ({
      provider: 'gmail',
      connected: true,
      connectedAt: '2026-12-28T09:00:00.000Z',
      account: 'ana@example.com',
    }))
    await page.goto('/integracoes/gmail/callback?code=c1&state=s1')
    await expect(page.getByRole('status')).toContainText('Gmail conectado, conta ana@example.com.')
  })

  test('desconectar apaga a conexão', async ({ page }) => {
    const url = await gravaConexao(page)
    await page.goto('/configuracoes?grupo=conexoes')
    await card(page).getByRole('button', { name: 'Desconectar Gmail' }).click()
    await card(page).getByRole('button', { name: 'Confirmar desconexão' }).click()
    await expect(card(page).getByText('Gmail desconectado.')).toBeVisible()
    expect((await page.request.get(url, { headers: EMULATOR_ADMIN })).status()).toBe(404)
  })
})
