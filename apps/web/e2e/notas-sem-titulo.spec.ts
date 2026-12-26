import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { acionarBotao, novaNota, signUpAndEnter, uniqueEmail, verNotas } from './fixtures'

test('Notas: rascunho sem título aparece em outro dispositivo e pode ganhar título lá (LIFE-21)', async ({
  page,
  browser,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('notas-sem-titulo'))
  await novaNota(page)
  await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()

  // Sem clicar em salvar: o salvamento automático leva o rascunho para a conta.
  await page.locator('#nota-corpo').fill('Ligar para a escola')
  await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/, { timeout: 15_000 })
  const abrir = { name: 'Abrir nota Sem título: Ligar para a escola' }
  await verNotas(page)
  await expect(page.getByRole('button', abrir)).toBeVisible()

  // Outro dispositivo: a mesma conta, sem nada do que as notas guardam neste navegador.
  const sessao = await page.context().storageState({ indexedDB: true })
  for (const origem of sessao.origins)
    origem.localStorage = origem.localStorage.filter(({ name }) => !name.startsWith('lifeos.notas'))
  const contexto = await browser.newContext({ storageState: sessao })
  const outro = await contexto.newPage()
  await outro.goto('/notas')
  await acionarBotao(outro.getByRole('button', abrir))
  await expect(outro.locator('#nota-corpo')).toHaveText('Ligar para a escola')
  const { violations } = await new AxeBuilder({ page: outro })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
  await outro.locator('#nota-titulo').fill('Escola')
  await acionarBotao(outro.getByRole('button', { name: 'Salvar agora' }))
  await expect(outro.getByTestId('nota-estado')).toHaveText(/Salvo às/)
  await contexto.close()

  await expect(page.getByRole('button', { name: 'Abrir nota Escola' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Notas \(1\)/ })).toBeVisible()
})
