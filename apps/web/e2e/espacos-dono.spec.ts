import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  acionarBotao,
  convidar,
  criarEspaco,
  enviarConvite,
  responder,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

/** A primeira chamada carrega a função no emulador. */
const PRIMEIRA_CHAMADA = { timeout: 15_000 }

const espaco = (page: Page) => page.getByRole('listitem').filter({ hasText: 'Família' })

async function semFalhasDeAcessibilidade(page: Page, regiao: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).include(regiao).analyze()
  expect(violations).toEqual([])
}

test('o dono vê convites, passa a propriedade e sai; a dona nova exclui (LIFE-51)', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000)
  await signUpAndEnter(page, uniqueEmail('dono'))
  await criarEspaco(page, 'Família')
  const outra = await (await browser.newContext()).newPage()
  await convidar(page, outra, 'editor')

  // Convites pendentes: aparecem ao voltar à tela, e dá para revogar sem ter o link.
  const email = uniqueEmail('pendente')
  await acionarBotao(page.getByRole('button', { name: 'Convidar alguém' }))
  await enviarConvite(page, email, 'viewer')
  await page.reload()
  const pendentes = page.getByRole('list', { name: 'Convites pendentes' })
  await expect(pendentes.getByRole('listitem')).toHaveCount(1, PRIMEIRA_CHAMADA)
  await expect(pendentes).toContainText(email)
  await semFalhasDeAcessibilidade(page, 'main')
  await acionarBotao(page.getByRole('button', { name: `Revogar o convite de ${email}` }))
  await expect(page.getByRole('status')).toHaveText(/Convite revogado/, PRIMEIRA_CHAMADA)
  await expect(pendentes).toHaveCount(0)

  // O dono não sai sem passar a propriedade, e reconhece a pessoa pelo e-mail que convidou.
  await expect(espaco(page).getByRole('button', { name: 'Sair', exact: true })).toHaveCount(0)
  const membro = page.getByRole('listitem').filter({ hasText: 'convidado-' })
  await expect(membro).toContainText('Editor')
  await acionarBotao(membro.getByRole('button', { name: 'Tornar dono' }))
  await responder(page, 'Cancelar')
  await expect(membro).toContainText('Editor')
  await acionarBotao(membro.getByRole('button', { name: 'Tornar dono' }))
  await responder(page, 'Passar propriedade')
  await expect(page.getByRole('status')).toHaveText(/Propriedade transferida/, PRIMEIRA_CHAMADA)
  await expect(espaco(page)).toContainText('Compartilhado · Editor')
  await expect(page.getByRole('button', { name: 'Excluir espaço' })).toHaveCount(0)
  await acionarBotao(espaco(page).getByRole('button', { name: 'Sair', exact: true }))
  await responder(page, 'Sair do espaço')
  await expect(espaco(page)).toHaveCount(0, PRIMEIRA_CHAMADA)

  await outra.goto('/espacos')
  await expect(espaco(outra)).toContainText('Compartilhado · Dono', PRIMEIRA_CHAMADA)
  const usar = espaco(outra).getByRole('button', { name: 'Usar este espaço' })
  if (await usar.isVisible()) await usar.click()
  // Quem saiu não aparece, e o e-mail dele não passa para a dona nova.
  await expect(outra.getByRole('main')).not.toContainText('@example.test')

  await acionarBotao(outra.getByRole('button', { name: 'Excluir espaço' }))
  const folha = outra.getByRole('dialog', { name: 'Excluir Família' })
  const excluir = folha.getByRole('button', { name: 'Excluir para sempre' })
  await acionarBotao(excluir)
  await expect(folha.getByRole('alert')).toHaveText('Digite "Família" para confirmar.')
  await semFalhasDeAcessibilidade(outra, '[role=dialog]')
  await folha.getByRole('textbox').fill('Família')
  await acionarBotao(excluir)
  await expect(folha).toHaveCount(0, { timeout: 30_000 })
  await expect(outra.getByRole('status')).toHaveText('Espaço "Família" excluído.')
  await expect(espaco(outra)).toHaveCount(0)
  await outra.context().close()
})
