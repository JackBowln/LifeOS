import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

const JANELA = 10 * 60_000

async function salvar(page: Page, texto: string): Promise<void> {
  await page.locator('#nota-corpo').fill(texto)
  // O editor registra o texto um instante depois e, no WebKit, só então solta o foco.
  // O estado não basta: o título sozinho já deixa a nota "ainda não enviada".
  await expect
    .poll(() => page.evaluate(() => JSON.stringify(Object.values(localStorage))))
    .toContain(texto)
  await acionarBotao(page.getByRole('button', { name: 'Salvar agora' }))
  await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
}

test('Notas: ver e restaurar versões anteriores sem perder o texto atual (LIFE-17)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Relógio preso no começo de uma janela de 10 minutos: o teste escolhe quando ela vira.
  const inicio = Math.floor(Date.now() / JANELA) * JANELA
  await page.clock.setFixedTime(inicio)
  await signUpAndEnter(page, uniqueEmail('notas-historico'))
  await page.goto('/notas')
  await page.locator('#nota-titulo').fill('Receita')
  await salvar(page, 'Primeira versão')
  await salvar(page, 'Primeira versão corrigida')

  const historico = page.getByText('Versões anteriores', { exact: true })
  await historico.click()
  await expect(page.getByText(/Nenhuma versão anterior ainda/)).toBeVisible()
  await historico.click()

  await page.clock.setFixedTime(inicio + 2 * JANELA)
  await salvar(page, 'Segunda versão')
  await salvar(page, 'Segunda versão corrigida')
  await historico.click()
  // Só a última de cada janela é guardada: a gravação de um minuto antes não aparece.
  const versoes = page.getByRole('listitem').filter({ hasText: 'por você' })
  await expect(versoes).toHaveCount(1)
  await versoes.first().getByText('por você').click()
  await expect(versoes.first().getByText('Primeira versão corrigida')).toBeVisible()
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])

  // Restaurar com texto ainda não salvo: ele também vai para o histórico.
  await page.locator('#nota-corpo').fill('Terceira versão, não salva')
  await acionarBotao(versoes.first().getByRole('button', { name: /Restaurar a versão/ }))
  await expect(page.getByText(/^Versão restaurada/)).toBeVisible()
  await expect(page.locator('#nota-corpo')).toHaveText('Primeira versão corrigida')
  await expect(versoes).toHaveCount(2)
  await versoes.first().getByText('por você').click()
  await expect(versoes.first().getByText('Terceira versão, não salva')).toBeVisible()

  await page.reload()
  await acionarBotao(page.getByRole('button', { name: 'Abrir nota Receita' }))
  await expect(page.locator('#nota-corpo')).toHaveText('Primeira versão corrigida')
  await historico.click()
  await expect(versoes).toHaveCount(2)
})
