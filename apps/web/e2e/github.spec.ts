import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  accountDoc,
  EMULATOR_ADMIN,
  mockFunction,
  organizarHoje,
  signUpAndEnter,
  uniqueEmail,
  usarTema,
} from './fixtures'

/**
 * O GitHub exige uma conta real: aqui as funções que falam com ele são respondidas com exemplos, no
 * mesmo formato do contrato. Desconectar usa a função de verdade, no emulador.
 */
const item = (kind: 'issue' | 'pull', number: number, extra: object = {}) => ({
  kind,
  repository: 'ana/app',
  number,
  title: `${kind === 'pull' ? 'Ajusta' : 'Falha'} ${number}`,
  url: `https://github.com/ana/app/issues/${number}`,
  author: 'ana',
  updatedAt: '2026-12-20T10:00:00.000Z',
  draft: false,
  ...extra,
})

const leitura = (extra: object = {}) => ({
  connected: true,
  repositories: ['ana/app', 'ana/site'],
  items: [
    item('issue', 1),
    item('pull', 2, { draft: true }),
    item('issue', 3, { repository: 'ana/site', url: 'https://github.com/ana/site/issues/3' }),
  ],
  partial: [],
  denied: [],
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

test.describe('GitHub (LIFE-46)', () => {
  let email = ''
  const card = (page: Page) => page.locator('section[aria-labelledby="github-titulo"]')
  const lista = (page: Page, name: string) => page.getByRole('list', { name, exact: true })

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    email = uniqueEmail('github')
    await signUpAndEnter(page, email)
  })

  test('sem conta conectada, a página leva a Configurações', async ({ page }) => {
    await page.goto('/github')
    await page.getByRole('link', { name: 'Conectar em Configurações' }).click()
    await expect(card(page).getByRole('button', { name: 'Conectar GitHub' })).toBeVisible()
    await expect(card(page)).toContainText('o LifeOS nunca escreve lá')
  })

  test('escolhe os repositórios e vê issues e PRs, com filtro e link para o GitHub', async ({
    page,
  }) => {
    let escolhidos: string[] = []
    await mockFunction(page, 'githubOverview', async () =>
      leitura(escolhidos.length ? { repositories: escolhidos } : { repositories: [], items: [] }),
    )
    await mockFunction(page, 'githubRepositories', async () => ({
      available: [
        { name: 'ana/app', private: true },
        { name: 'ana/site', private: false },
        { name: 'org/outro', private: false },
      ],
      selected: escolhidos,
      truncated: false,
    }))
    await mockFunction(page, 'saveGitHubRepositories', async (data) => {
      escolhidos = (data as { repositories: string[] }).repositories
      return null
    })
    await page.goto('/github')
    await expect(page.getByText('Nenhum repositório escolhido')).toBeVisible()

    await page.getByRole('button', { name: 'Escolher repositórios' }).click()
    const folha = page.getByRole('dialog', { name: 'Escolher repositórios' })
    await folha.getByLabel('Procurar repositório').fill('ANA')
    await expect(folha.getByRole('checkbox')).toHaveCount(2)
    await folha.getByRole('checkbox', { name: /ana\/app/ }).check()
    await folha.getByRole('checkbox', { name: /ana\/site/ }).check()
    await expect(folha.getByText('2 de até 20 escolhidos.')).toBeVisible()
    await semViolacoes(page, 'escolha')
    await folha.getByRole('button', { name: 'Salvar escolha' }).click()
    await expect(folha).toBeHidden()
    expect(escolhidos).toEqual(['ana/app', 'ana/site'])

    await expect(page.getByRole('heading', { name: 'Issues (2)' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'PRs (1)' })).toBeVisible()
    await expect(lista(page, 'PRs').getByRole('listitem')).toContainText('PR ana/app#2, rascunho')
    await expect(lista(page, 'Issues').getByRole('link').first()).toHaveAttribute(
      'href',
      'https://github.com/ana/app/issues/1',
    )
    await semViolacoes(page, 'pagina')

    await page.getByLabel('Repositório', { exact: true }).selectOption('ana/site')
    await expect(page.getByRole('heading', { name: 'Issues (1)' })).toBeVisible()
    await expect(page.getByText('Nenhum PR aberto.')).toBeVisible()
  })

  test('avisa o que ficou de fora e mostra listas longas aos poucos', async ({ page }) => {
    await mockFunction(page, 'githubOverview', async () =>
      leitura({
        items: Array.from({ length: 35 }, (_, index) => item('issue', index + 1)),
        partial: ['ana/app'],
        denied: ['ana/site'],
      }),
    )
    await page.goto('/github')
    await expect(page.getByText('O GitHub não deixou ler: ana/site.')).toBeVisible()
    await expect(page.getByText('Há itens demais em ana/app')).toBeVisible()
    await expect(lista(page, 'Issues').getByRole('listitem')).toHaveCount(30)
    await page.getByRole('button', { name: 'Mostrar mais: Issues' }).click()
    await expect(lista(page, 'Issues').getByRole('listitem')).toHaveCount(35)
  })

  test('o cartão do Hoje vem desligado; adicionado, mostra os itens e fica salvo', async ({
    page,
  }) => {
    let leituras = 0
    await mockFunction(page, 'githubOverview', async () => {
      leituras += 1
      return leitura()
    })
    await page.goto('/hoje')
    await expect(page.getByTestId('widget-hoje')).toBeVisible()
    await expect(page.getByTestId('widget-github')).toHaveCount(0)
    expect(leituras).toBe(0)

    await organizarHoje(page, async () => {
      await page.getByRole('button', { name: 'Adicionar cartões' }).click()
      await page.getByRole('button', { name: 'Adicionar GitHub', exact: true }).click()
      await page.getByRole('button', { name: 'Fechar', exact: true }).click()
    })
    const cartao = page.getByTestId('widget-github')
    await expect(cartao.getByRole('listitem')).toHaveCount(3)
    await semViolacoes(page, 'hoje')
    // Volta da conta, sem a cópia deste aparelho: a regra do Firestore aceitou o cartão a mais.
    const url = await accountDoc(page, email, 'preferences/current')
    await expect
      .poll(async () => (await page.request.get(url, { headers: EMULATOR_ADMIN })).text())
      .toContain('"github"')
    await page.evaluate(() => localStorage.removeItem('lifeos.preferences.v1'))
    await page.reload()
    await expect(cartao.getByRole('listitem')).toHaveCount(3)
  })

  test('conectar leva ao GitHub, e a volta confirma a conta', async ({ page }) => {
    const github = 'https://github.com/login/oauth/authorize?state=s1'
    await page.route('https://github.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Autorização de teste</h1>' }),
    )
    await mockFunction(page, 'startGitHubAuth', async () => ({ url: github }))
    await page.goto('/configuracoes?grupo=conexoes')
    await card(page).getByRole('button', { name: 'Conectar GitHub' }).click()
    await expect(page).toHaveURL(github)

    await mockFunction(page, 'completeGitHubAuth', async () => ({
      provider: 'github',
      connected: true,
      connectedAt: '2026-12-28T09:00:00.000Z',
      account: 'ana',
    }))
    await page.goto('/integracoes/github/callback?code=c1&state=s1')
    await expect(page.getByRole('status')).toContainText('GitHub conectado, conta ana.')
  })

  test('desconectar apaga a conexão', async ({ page }) => {
    const url = await accountDoc(page, email, 'integrations/github')
    const gravou = await page.request.patch(url, {
      headers: EMULATOR_ADMIN,
      data: {
        fields: {
          provider: { stringValue: 'github' },
          connected: { booleanValue: true },
          connectedAt: { stringValue: '2026-12-01T09:00:00.000Z' },
          account: { stringValue: 'ana' },
        },
      },
    })
    expect(gravou.ok()).toBe(true)
    await page.goto('/configuracoes?grupo=conexoes')
    await card(page).getByRole('button', { name: 'Desconectar GitHub' }).click()
    await card(page).getByRole('button', { name: 'Confirmar desconexão' }).click()
    await expect(card(page).getByText('GitHub desconectado.')).toBeVisible()
    expect((await page.request.get(url, { headers: EMULATOR_ADMIN })).status()).toBe(404)
  })
})
