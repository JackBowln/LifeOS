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
 * O iCloud exige uma conta real: aqui o status e os eventos são gravados como o servidor faria.
 * Desconectar usa a função de verdade, no emulador.
 */
const text = (value: string | null) =>
  value === null ? { nullValue: null } : { stringValue: value }

async function gravar(page: Page, email: string, path: string, fields: object): Promise<void> {
  const response = await page.request.patch(await accountDoc(page, email, path), {
    headers: EMULATOR_ADMIN,
    data: { fields },
  })
  expect(response.ok(), `gravou ${path}`).toBe(true)
}

async function conectar(
  page: Page,
  email: string,
  provider: 'icloud' | 'google-calendar',
  issue: string | null = null,
): Promise<void> {
  await gravar(page, email, `integrations/${provider}`, {
    provider: text(provider),
    connected: { booleanValue: true },
    connectedAt: text('2026-12-01T09:00:00.000Z'),
    account: text('ana@example.com'),
    scopes: { arrayValue: { values: [] } },
    issue: text(issue),
    lastSuccessAt: text(new Date().toISOString()),
    lastError: { nullValue: null },
  })
}

async function evento(page: Page, email: string, path: string, title: string, day: string) {
  await gravar(page, email, path, {
    id: text('e1'),
    title: text(title),
    allDay: { booleanValue: true },
    start: text(day),
    end: text(day),
    months: { arrayValue: { values: [text(day.slice(0, 7))] } },
  })
}

test.describe('iCloud (LIFE-43)', () => {
  const hoje = todayLisbon()
  let email = ''
  const card = (page: Page) => page.locator('section[aria-labelledby="icloud-titulo"]')

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('icloud')
    await signUpAndEnter(page, email)
  })

  test('a senha principal da Apple não sai do aparelho; a senha de app conecta', async ({
    page,
  }) => {
    const enviados: unknown[] = []
    await mockFunction(page, 'connectICloud', async (data) => {
      enviados.push(data)
      await conectar(page, email, 'icloud')
      return {}
    })
    await page.goto('/configuracoes?grupo=conexoes')
    await card(page).getByRole('button', { name: 'Conectar iCloud' }).click()
    await expect(card(page)).toContainText('também dá acesso ao e-mail e aos contatos')
    const senha = card(page).getByLabel('Senha de app', { exact: true })
    await card(page).getByLabel('E-mail da conta Apple').fill('ana@example.com')
    await senha.fill('MinhaSenha123')
    await card(page).getByRole('button', { name: 'Conectar iCloud' }).click()
    await expect(card(page).getByRole('alert')).toContainText('16 letras')
    expect(enviados).toEqual([])

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no formulário').toEqual([])
    await page.screenshot({ path: test.info().outputPath('icloud-form.png'), fullPage: true })

    await senha.fill('abcdefghijklmnop')
    await card(page).getByRole('button', { name: 'Conectar iCloud' }).click()
    await expect(card(page).getByText('iCloud conectado.')).toBeVisible()
    expect(enviados).toEqual([{ email: 'ana@example.com', password: 'abcd-efgh-ijkl-mnop' }])
    await expect(senha).toHaveCount(0)
  })

  test('o Calendário separa os eventos do iCloud e do Google', async ({ page }) => {
    let enviado: unknown
    await mockFunction(page, 'syncICloudCalendar', async (data) => {
      enviado = data
      return { connected: true }
    })
    await evento(page, email, 'icloudEvents/e1', 'Natação', hoje)
    await evento(page, email, 'googleEvents/e1', 'Feira do livro', hoje)
    await conectar(page, email, 'icloud')
    await conectar(page, email, 'google-calendar')
    await page.goto('/calendario')
    await expect(page.getByRole('list', { name: 'iCloud' })).toContainText('Natação')
    await expect(page.getByRole('list', { name: 'Google Calendar' })).toContainText('Feira')
    await expect(page.locator(`button[data-date="${hoje}"]`)).toHaveAttribute(
      'aria-label',
      /1 evento do Google Calendar, 1 evento do iCloud/,
    )
    await page.getByRole('button', { name: 'Atualizar iCloud' }).click()
    await expect.poll(() => enviado).toEqual({ timeZone: 'Europe/Lisbon' })
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no calendário').toEqual([])
    await page.screenshot({ path: test.info().outputPath('icloud-mes.png'), fullPage: true })
  })

  test('senha revogada pede outra, e desconectar apaga conexão e eventos', async ({ page }) => {
    await evento(page, email, 'icloudEvents/e1', 'Natação', hoje)
    await conectar(page, email, 'icloud', 'reauth')
    await page.goto('/configuracoes?grupo=conexoes')
    await expect(card(page).getByRole('alert')).toContainText('recusada')
    await card(page).getByRole('button', { name: 'Reconectar iCloud' }).click()
    await expect(card(page).getByLabel('Senha de app', { exact: true })).toBeVisible()

    await card(page).getByRole('button', { name: 'Desconectar iCloud' }).click()
    await card(page).getByRole('button', { name: 'Confirmar desconexão' }).click()
    await expect(card(page).getByText('iCloud desconectado.')).toBeVisible()
    for (const path of ['integrations/icloud', 'icloudEvents/e1']) {
      const left = await page.request.get(await accountDoc(page, email, path), {
        headers: EMULATOR_ADMIN,
      })
      expect(left.status(), path).toBe(404)
    }
  })
})
