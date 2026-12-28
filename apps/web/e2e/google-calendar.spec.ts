import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  accountDoc,
  EMULATOR_ADMIN,
  mockFunction,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

/**
 * O Google exige uma conta real: aqui o status e os eventos são gravados como o servidor faria, e a
 * leitura é respondida no lugar dele. Desconectar usa a função de verdade, no emulador.
 */
async function gravar(page: Page, email: string, path: string, fields: object): Promise<void> {
  const response = await page.request.patch(await accountDoc(page, email, path), {
    headers: EMULATOR_ADMIN,
    data: { fields },
  })
  expect(response.ok(), `gravou ${path}`).toBe(true)
}

const text = (value: string | null) =>
  value === null ? { nullValue: null } : { stringValue: value }

async function conectar(
  page: Page,
  email: string,
  extra: { issue?: string; lastSuccessAt?: string } = {},
): Promise<void> {
  await gravar(page, email, 'integrations/google-calendar', {
    provider: text('google-calendar'),
    connected: { booleanValue: true },
    connectedAt: text('2026-12-01T09:00:00.000Z'),
    account: text('ana@example.com'),
    scopes: { arrayValue: { values: [] } },
    issue: text(extra.issue ?? null),
    lastSuccessAt: text(extra.lastSuccessAt ?? null),
    lastError: { nullValue: null },
  })
}

async function evento(page: Page, email: string, id: string, fields: Record<string, string>) {
  const { title, start, end } = fields as { title: string; start: string; end: string }
  await gravar(page, email, `googleEvents/${id}`, {
    id: text(id),
    title: text(title),
    allDay: { booleanValue: !start.includes('T') },
    start: text(start),
    end: text(end),
    months: { arrayValue: { values: [text(start.slice(0, 7))] } },
  })
}

test.describe('Google Calendar (LIFE-42)', () => {
  let email = ''
  const hoje = todayLisbon()
  const card = (page: Page) => page.locator('section[aria-labelledby="google-calendar-titulo"]')

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('google')
    await signUpAndEnter(page, email)
  })

  test('sem conta conectada, o Calendário não mostra nada do Google nem chama o servidor', async ({
    page,
  }) => {
    let calls = 0
    await mockFunction(page, 'syncGoogleCalendar', async () => (calls += 1))
    await page.goto('/calendario')
    await expect(page.locator(`button[data-date="${hoje}"]`)).toBeVisible()
    await expect(page.getByText('Google Calendar')).toHaveCount(0)
    expect(calls).toBe(0)
  })

  test('mostra os eventos no dia, com horário, e só atualiza sozinho quando a leitura é antiga', async ({
    page,
  }) => {
    let calls = 0
    await mockFunction(page, 'syncGoogleCalendar', async () => {
      // O servidor grava os eventos; a tela recebe pelo Firestore, sem recarregar.
      await evento(page, email, 'novo', {
        title: 'Reunião da escola',
        start: `${hoje}T12:00:00.000Z`,
        end: `${hoje}T13:00:00.000Z`,
      })
      calls += 1
      return { connected: true }
    })
    await evento(page, email, 'feira', { title: 'Feira do livro', start: hoje, end: hoje })
    await conectar(page, email)
    await page.goto('/calendario')

    const doDia = page.getByRole('list', { name: 'Google Calendar' })
    await expect(doDia.getByRole('listitem')).toHaveCount(2)
    await expect(doDia.getByRole('listitem').first()).toContainText('Feira do livro')
    await expect(doDia.getByRole('listitem').first()).toContainText('Dia inteiro')
    await expect(doDia.getByRole('listitem').last()).toContainText(/\d\d:\d\d às \d\d:\d\d/)
    await expect(page.locator(`button[data-date="${hoje}"]`)).toHaveAttribute(
      'aria-label',
      /2 eventos do Google Calendar/,
    )
    await expect.poll(() => calls).toBe(1)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no calendário').toEqual([])
    await page.screenshot({ path: test.info().outputPath('google.png'), fullPage: true })

    await conectar(page, email, { lastSuccessAt: new Date().toISOString() })
    await page.reload()
    await expect(page.getByText(/Atualizado em \d/)).toBeVisible()
    await expect(doDia.getByRole('listitem')).toHaveCount(2)
    expect(calls, 'leitura recente não repete').toBe(1)
    await page.getByRole('button', { name: 'Atualizar Google Calendar' }).click()
    await expect.poll(() => calls).toBe(2)
  })

  test('acesso expirado explica o que fazer, sem insistir no servidor', async ({ page }) => {
    let calls = 0
    await mockFunction(page, 'syncGoogleCalendar', async () => (calls += 1))
    await conectar(page, email, { issue: 'reauth' })
    await page.goto('/calendario')
    await expect(page.getByRole('alert')).toContainText('expirou ou foi recusada')
    expect(calls).toBe(0)
    await page.getByRole('link', { name: 'Ver conexão' }).click()
    await expect(
      card(page).getByRole('button', { name: 'Reconectar Google Calendar' }),
    ).toBeVisible()
  })

  test('desconectar apaga a conexão e os eventos copiados', async ({ page }) => {
    await evento(page, email, 'feira', { title: 'Feira do livro', start: hoje, end: hoje })
    await conectar(page, email, { lastSuccessAt: new Date().toISOString() })
    await page.goto('/configuracoes?grupo=conexoes')
    await expect(card(page).getByText('ana@example.com')).toBeVisible()
    await card(page).getByRole('button', { name: 'Desconectar Google Calendar' }).click()
    await card(page).getByRole('button', { name: 'Confirmar desconexão' }).click()
    await expect(card(page).getByText('Google Calendar desconectado.')).toBeVisible()
    await expect(card(page).getByRole('button', { name: 'Conectar Google Calendar' })).toBeVisible()
    for (const path of ['integrations/google-calendar', 'googleEvents/feira']) {
      const left = await page.request.get(await accountDoc(page, email, path), {
        headers: EMULATOR_ADMIN,
      })
      expect(left.status(), path).toBe(404)
    }
  })

  test('conectar leva ao Google, e a volta confirma a conta', async ({ page }) => {
    const google = 'https://accounts.google.com/o/oauth2/v2/auth?state=s1'
    await page.route('https://accounts.google.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Consentimento de teste</h1>' }),
    )
    await mockFunction(page, 'startGoogleCalendarAuth', async () => ({ url: google }))
    await page.goto('/configuracoes?grupo=conexoes')
    await card(page).getByRole('button', { name: 'Conectar Google Calendar' }).click()
    await expect(page).toHaveURL(google)

    await mockFunction(page, 'completeGoogleCalendarAuth', async () => ({
      provider: 'google-calendar',
      connected: true,
      connectedAt: '2026-12-28T09:00:00.000Z',
      account: null,
    }))
    await page.goto('/integracoes/google-calendar/callback?code=c1&state=s1')
    await expect(page.getByRole('status')).toContainText('Google Calendar conectado.')
  })
})
