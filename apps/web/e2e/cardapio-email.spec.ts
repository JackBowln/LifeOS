import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import {
  EMULATOR_ADMIN,
  abrirAbaDaCasa,
  acionarBotao,
  confirmEmail,
  mockFunction,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

const BANCO = 'http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents'

test('cardápio sem conta: a pessoa aceita, sai e volta pelo link do e-mail (LIFE-83)', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60_000)
  const dono = uniqueEmail('dono-cardapio')
  const pessoa = uniqueEmail('sem-conta')
  await signUpAndEnter(page, dono)
  let workspaceId = ''
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/manageCasaMenuGuests'))
      workspaceId = (request.postDataJSON() as { data: { workspaceId: string } }).data.workspaceId
  })
  await page.goto('/casa')
  await abrirAbaDaCasa(page, 'Cardápio')
  const secao = page.getByRole('region', { name: 'Receber sem ter conta' })
  await expect(secao.getByText('Ninguém convidado ainda.')).toBeVisible({ timeout: 15_000 })

  // Funções de verdade: primeiro falta confirmar o e-mail do dono, depois falta a chave.
  await secao.getByLabel('E-mail da pessoa').fill(pessoa)
  await acionarBotao(secao.getByRole('button', { name: 'Enviar pedido' }))
  await expect(secao.getByRole('alert')).toContainText('Confirme o seu e-mail', { timeout: 15_000 })
  await confirmEmail(page, dono)
  await acionarBotao(secao.getByRole('button', { name: 'Enviar pedido' }))
  await expect(secao.getByRole('alert')).toContainText('ainda não está configurado', {
    timeout: 15_000,
  })

  // O emulador não tem a chave do Resend: o convite entra como o servidor o gravaria.
  const token = crypto.randomUUID()
  const gravado = await page.request.patch(`${BANCO}/casaMenuGuests/${token}`, {
    headers: EMULATOR_ADMIN,
    data: {
      fields: {
        workspaceId: { stringValue: workspaceId },
        email: { stringValue: pessoa },
        state: { stringValue: 'invited' },
        invitedAt: { stringValue: new Date().toISOString() },
        answeredAt: { nullValue: null },
        schemaVersion: { integerValue: 1 },
      },
    },
  })
  expect(gravado.ok()).toBe(true)
  const situacao = async (texto: string) => {
    await page.reload()
    await abrirAbaDaCasa(page, 'Cardápio')
    await expect(secao.getByRole('listitem').filter({ hasText: pessoa })).toContainText(texto, {
      timeout: 15_000,
    })
  }
  await situacao('Aguardando a pessoa confirmar')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  const semConta = await (await browser.newContext()).newPage()
  await semConta.goto(`/cardapio-email#${token}`)
  await expect(semConta.getByRole('status')).toContainText('Você aceita?', { timeout: 15_000 })
  // Só abrir o link não aceita.
  await situacao('Aguardando a pessoa confirmar')
  const publica = await new AxeBuilder({ page: semConta }).analyze()
  expect(publica.violations).toEqual([])
  if (process.env.CAPTURA) {
    await semConta.screenshot({ path: `${process.env.CAPTURA}/l83-p-${info.project.name}.png` })
    await secao.screenshot({ path: `${process.env.CAPTURA}/l83-d-${info.project.name}.png` })
  }
  await semConta.getByRole('button', { name: 'Quero receber' }).click()
  await expect(semConta.getByRole('status')).toContainText('Pronto. Você recebe o cardápio')
  await situacao('Recebe o cardápio')
  await semConta.getByRole('button', { name: 'Sair da lista' }).click()
  await expect(semConta.getByRole('status')).toContainText('Pronto. Você não recebe')
  await situacao('Não quer receber')
  await expect(secao.getByRole('button', { name: `Remover ${pessoa}` })).toHaveCount(0)
  await semConta.getByRole('button', { name: 'Quero receber' }).click()
  await expect(semConta.getByRole('status')).toContainText('Pronto. Você recebe o cardápio')

  await situacao('Recebe o cardápio')
  await acionarBotao(secao.getByRole('button', { name: `Remover ${pessoa}` }))
  await expect(secao.getByText('Ninguém convidado ainda.')).toBeVisible()
  await semConta.reload()
  await expect(semConta.getByRole('alert')).toHaveText('Este link não vale mais.')
  await semConta.context().close()

  // Com o serviço respondendo, a tela manda só o espaço e o endereço.
  let enviado: unknown
  await mockFunction(page, 'manageCasaMenuGuests', async (data) => {
    enviado = data
    return { guests: [{ email: pessoa, state: 'invited' }] }
  })
  await secao.getByLabel('E-mail da pessoa').fill(` ${pessoa.toUpperCase()} `)
  await acionarBotao(secao.getByRole('button', { name: 'Enviar pedido' }))
  await expect(secao.getByRole('status')).toContainText('só vai depois que a pessoa aceitar')
  expect(enviado).toEqual({ workspaceId, add: pessoa })
})
