import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { convidar, criarEspaco, signUpAndEnter, uniqueEmail } from './fixtures'

/** A primeira chamada carrega a função no emulador. */
const PRIMEIRA_CHAMADA = { timeout: 15_000 }

test('o dono vê a atividade do espaço; quem é convidado, não (LIFE-50)', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  await signUpAndEnter(page, uniqueEmail('auditoria'))
  await criarEspaco(page, 'Família')
  const leitor = await (await browser.newContext()).newPage()
  await convidar(page, leitor, 'viewer')

  await page.goto('/espacos')
  await page.getByText('Atividade do espaço', { exact: true }).click()
  const lista = page.getByRole('list', { name: 'Atividade do espaço' })
  await expect(lista.getByRole('listitem')).toHaveText(
    [
      /^Convite aceito \(Leitor\).+por outra pessoa$/,
      /^Convite criado \(Leitor\).+por você$/,
      /^Espaço criado.+por você$/,
    ],
    PRIMEIRA_CHAMADA,
  )
  await expect(page.getByRole('main')).not.toContainText('@example.test')
  const { violations } = await new AxeBuilder({ page }).include('main').analyze()
  expect(violations).toEqual([])

  await leitor.goto('/espacos')
  const familia = leitor.getByRole('listitem').filter({ hasText: 'Família' })
  const usar = familia.getByRole('button', { name: 'Usar este espaço' })
  await expect(familia).toBeVisible(PRIMEIRA_CHAMADA)
  if (await usar.isVisible()) await usar.click()
  await expect(leitor.getByRole('heading', { name: 'Pessoas em "Família"' })).toBeVisible()
  await expect(leitor.getByText('Atividade do espaço', { exact: true })).toHaveCount(0)
  await leitor.context().close()
})
