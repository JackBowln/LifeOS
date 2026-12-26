import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  accountDoc,
  acionarBotao,
  EMULATOR_ADMIN,
  signUpAndEnter,
  TEST_PASSWORD,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

/** Anda no Calendário até o próximo mês com esse nome. */
async function irPara(page: Page, mes: string): Promise<void> {
  const titulo = page.locator('#mes-titulo')
  await expect(titulo).toBeVisible({ timeout: 15_000 })
  for (let i = 0; i < 12 && !(await titulo.innerText()).toLowerCase().startsWith(mes); i += 1)
    await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(titulo).toContainText(new RegExp(mes, 'i'))
}

async function semViolacoes(page: Page, tela: string): Promise<void> {
  // No celular, a rolagem deixa dias atrás do cabeçalho fixo, e o axe mede só a parte visível.
  await page.evaluate(() => window.scrollTo(0, 0))
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations, tela).toEqual([])
}

test('feriados: países e municipais em Configurações, no Calendário e em Folgas (LIFE-107)', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  const email = uniqueEmail('feriados')
  await signUpAndEnter(page, email)
  const dia = (mmdd: string) => page.locator(`button[data-date$="-${mmdd}"]`)
  const doDia = page.getByRole('list', { name: 'Feriados do dia' })

  /** Sair da página antes de a conta gravar perde a última mudança (LIFE-89). */
  const gravado = async (paises: number, municipais: number) => {
    const url = await accountDoc(page, email, 'preferences/current')
    await expect
      .poll(async () => {
        const doc = await (await page.request.get(url, { headers: EMULATOR_ADMIN })).json()
        const campos = doc.fields?.holidays?.mapValue.fields
        return ['countries', 'local'].map((campo) => campos?.[campo].arrayValue.values?.length ?? 0)
      })
      .toEqual([paises, municipais])
  }

  // Quem nunca escolheu começa só com Portugal.
  await page.goto('/calendario')
  await irPara(page, 'dezembro')
  await expect(dia('12-08')).toHaveAttribute(
    'aria-label',
    /Imaculada Conceição, feriado em Portugal/,
  )
  await expect(dia('12-08').locator('svg')).toBeVisible()
  await expect(dia('12-09').locator('svg')).toHaveCount(0)
  await dia('12-25').click()
  await expect(doDia).toHaveText('Natal, feriado em Portugal')
  await semViolacoes(page, 'calendário com feriados')

  // Brasil ligado: a data comum aparece uma vez, e o Carnaval é facultativo.
  await page.goto('/configuracoes?grupo=feriados')
  await expect(page.getByRole('checkbox', { name: 'Portugal' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Brasil' }).check()

  // Municipal: recusa o que não vale e aceita o dia de hoje.
  const nome = page.getByLabel('Nome do feriado')
  const adicionar = page.getByRole('button', { name: 'Adicionar feriado' })
  const preencher = async (d: string, m: string, texto: string) => {
    await page.getByLabel('Dia', { exact: true }).fill(d)
    await page.getByLabel('Mês', { exact: true }).selectOption(m)
    await nome.fill(texto)
    await acionarBotao(adicionar)
  }
  const [, mm, dd] = todayLisbon().split('-') as [string, string, string]
  await acionarBotao(adicionar)
  await expect(page.getByRole('alert')).toHaveText('Escolha o dia e o mês')
  await preencher('31', '02', 'Festa inventada')
  await expect(page.getByRole('alert')).toHaveText('Essa data não existe')
  await preencher(dd, mm, '  ')
  await expect(page.getByRole('alert')).toHaveText('Informe o nome do feriado')
  await preencher(dd, mm, 'Festa inventada')
  await expect(page.getByRole('status')).toHaveText('Festa inventada foi adicionado.')
  await preencher(dd, mm, 'festa inventada')
  await expect(page.getByRole('alert')).toHaveText('Esse feriado já está na lista.')
  for (const n of [1, 2, 3, 4]) await preencher(String(n), '07', `Outra festa ${n}`)
  await expect(adicionar).toBeDisabled()
  await expect(page.getByText('Você chegou ao limite de 5.')).toBeVisible()
  await semViolacoes(page, 'configurações de feriados')
  for (const n of [1, 2, 3, 4])
    await acionarBotao(page.getByRole('button', { name: `Remover Outra festa ${n}` }))

  await gravado(2, 1)

  // Folgas mostra o feriado de hoje sem ninguém registrado.
  await page.goto('/folgas')
  const hoje = page.getByRole('list', { name: 'Dias' }).getByRole('listitem').first()
  await expect(hoje).toContainText('Festa inventada, feriado municipal')
  await expect(hoje).toContainText('Nada registrado')
  await semViolacoes(page, 'folgas com feriado')

  // A escolha é da conta: vale em outro aparelho.
  const outro = await (await browser.newContext()).newPage()
  await outro.goto('/entrar')
  await outro.getByLabel('E-mail').fill(email)
  await outro.getByLabel('Senha').fill(TEST_PASSWORD)
  await outro.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(outro).toHaveURL(/\/hoje/)
  await outro.goto('/calendario')
  const la = (mmdd: string) => outro.locator(`button[data-date$="-${mmdd}"]`)
  await expect(la(`${mm}-${dd}`)).toHaveAttribute('aria-label', /Festa inventada/)
  await irPara(outro, 'maio')
  await expect(la('05-01')).toHaveAttribute(
    'aria-label',
    /Dia do Trabalhador, feriado em Portugal e no Brasil$/,
  )
  // Conforme o ano, cai em fevereiro ou março.
  const cinzas = outro.locator('button[aria-label*="Quarta-feira de Cinzas"]')
  for (let i = 0; i < 14 && (await cinzas.count()) === 0; i += 1)
    await outro.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(cinzas).toHaveAttribute('aria-label', /ponto facultativo no Brasil/)

  // Desligar tudo tira as marcas, também depois de recarregar.
  await page.goto('/configuracoes?grupo=feriados')
  await page.getByRole('checkbox', { name: 'Portugal' }).uncheck()
  await page.getByRole('checkbox', { name: 'Brasil' }).uncheck()
  await acionarBotao(page.getByRole('button', { name: /^Remover Festa inventada/ }))
  await page.getByRole('link', { name: 'Todas as configurações' }).click()
  await expect(page.getByRole('link', { name: /^Feriados/ })).toContainText('Desligados')
  await gravado(0, 0)
  await page.goto('/calendario')
  await irPara(page, 'dezembro')
  await expect(page.locator('button[data-date] svg')).toHaveCount(0)
  await page.reload()
  await irPara(page, 'dezembro')
  await expect(page.locator('button[data-date]').first()).toBeVisible()
  await expect(page.locator('button[data-date] svg')).toHaveCount(0)
})
