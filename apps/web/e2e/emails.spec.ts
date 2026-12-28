import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import {
  accountDoc,
  confirmEmail,
  criarEspaco,
  EMULATOR_ADMIN,
  enviarConvite,
  mockFunction,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

test('e-mails: tudo começa desligado, e cada tipo é ligado à parte (LIFE-65)', async ({ page }) => {
  const email = uniqueEmail('emails')
  await signUpAndEnter(page, email)
  await page.goto('/configuracoes')
  // O menu lateral também tem um E-mails, o do Gmail.
  await page
    .getByRole('main')
    .getByRole('link', { name: /^E-mails/ })
    .click()
  const resumo = page.getByRole('switch', { name: 'Resumo diário' })
  const cardapio = page.getByRole('switch', { name: 'Cardápio da Casa' })
  await expect(resumo).not.toBeChecked()
  await expect(cardapio).not.toBeChecked()
  await expect(page.getByText('Seu e-mail ainda não foi confirmado')).toBeVisible()

  await resumo.click()
  await expect(page.getByRole('status')).toHaveText('Escolha salva.')
  await page.getByLabel('Horário do resumo').selectOption('19')
  await expect(page.getByLabel('Horário do resumo')).toBeEnabled()
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])

  // O que o servidor lê é o que a tela mostra depois de recarregar.
  const url = (await accountDoc(page, email, '')).replace(
    /users\/([^/]+)\/$/,
    'emailPreferences/$1',
  )
  await expect
    .poll(async () => {
      const saved = await (await page.request.get(url, { headers: EMULATOR_ADMIN })).json()
      const { digest, digestHour, casaMenu } = saved.fields
      return [digest.booleanValue, Number(digestHour.integerValue), casaMenu.booleanValue]
    })
    .toEqual([true, 19, false])
  await page.reload()
  await expect(resumo).toBeChecked()
  await expect(page.getByLabel('Horário do resumo')).toHaveValue('19')
  await expect(cardapio).not.toBeChecked()

  // Sem rede, a tela não finge que desligou.
  await page.context().setOffline(true)
  await resumo.click()
  await expect(page.getByRole('alert')).toContainText('não foi salva')
  await expect(resumo).toBeChecked()
  await page.context().setOffline(false)
  await resumo.click()
  await expect(resumo).not.toBeChecked()
  await expect(page.getByLabel('Horário do resumo')).toHaveCount(0)
})

test('convite por e-mail: só pelo toque, e a falha mantém o link (LIFE-65)', async ({ page }) => {
  test.setTimeout(60_000)
  const dono = uniqueEmail('dono-email')
  const convidado = uniqueEmail('convidado-email')
  await signUpAndEnter(page, dono)
  await criarEspaco(page, 'Casa do convite')
  await page.getByRole('button', { name: 'Convidar alguém' }).click()
  const link = await enviarConvite(page, convidado)
  const enviar = page.getByRole('button', { name: 'Enviar por e-mail' })

  // Funções de verdade no emulador: primeiro falta confirmar o e-mail, depois falta a chave.
  await enviar.click()
  await expect(page.getByRole('alert')).toContainText('Confirme o seu e-mail', { timeout: 15_000 })
  await confirmEmail(page, dono)
  await enviar.click()
  await expect(page.getByRole('alert')).toContainText('ainda não está configurado', {
    timeout: 15_000,
  })
  await expect(page.getByLabel('Link do convite')).toHaveValue(link)

  // Com o serviço respondendo, a tela manda só o espaço e o token, nunca um endereço.
  let enviado: unknown
  await mockFunction(page, 'sendInviteEmail', async (data) => {
    enviado = data
    return { sent: true }
  })
  await enviar.click()
  await expect(page.getByRole('status')).toContainText(`Convite enviado para ${convidado}`)
  await expect(page.getByRole('button', { name: 'Enviado' })).toBeDisabled()
  expect(enviado).toEqual({
    workspaceId: expect.any(String),
    token: link.split('/convite/')[1],
  })
})
