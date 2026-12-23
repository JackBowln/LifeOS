import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

test('a candidatura mostra a versão do currículo usada, mesmo depois de arquivada (LIFE-32)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('curriculos'))
  await page.goto('/carreira')

  const panel = page.getByRole('region', { name: 'Currículos' })
  const list = panel.getByRole('list', { name: 'Versões de currículo' })

  // Link inválido é recusado junto do formulário.
  await page.locator('#curriculo-nome').fill('Frontend')
  await page.locator('#curriculo-link').fill('javascript:alert(1)')
  await acionarBotao(panel.getByRole('button', { name: 'Salvar versão' }))
  await expect(panel.getByRole('alert')).toContainText('http')

  await page.locator('#curriculo-link').fill('https://exemplo.test/cv-1.pdf')
  await acionarBotao(panel.getByRole('button', { name: 'Salvar versão' }))
  await expect(list.getByText('Frontend v1', { exact: true })).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Abrir currículo Frontend v1' })).toHaveAttribute(
    'href',
    'https://exemplo.test/cv-1.pdf',
  )

  await page.locator('#carreira-empresa').fill('Acme')
  await page.locator('#carreira-vaga').fill('Dev')
  await page.locator('#carreira-etapa').selectOption('aplicada')
  await page.locator('#carreira-curriculo').selectOption({ label: 'Frontend v1' })
  await acionarBotao(page.getByRole('button', { name: 'Criar candidatura' }))
  const applications = page.getByRole('region', { name: /Em aberto/ })
  await expect(applications.getByText('Currículo: Frontend v1')).toBeVisible()

  // Mesmo nome continua a sequência e não altera a candidatura já feita.
  await acionarBotao(panel.getByRole('button', { name: /Nova versão de Frontend/ }))
  await expect(page.locator('#curriculo-nome')).toHaveValue('Frontend')
  await page.locator('#curriculo-notas').fill('Inclui o projeto novo')
  await acionarBotao(panel.getByRole('button', { name: 'Salvar versão' }))
  await expect(list.getByText('Frontend v2', { exact: true })).toBeVisible()
  await expect(applications.getByText('Currículo: Frontend v1')).toBeVisible()

  await acionarBotao(panel.getByRole('button', { name: 'Arquivar currículo Frontend v1' }))
  await expect(list.getByText('Frontend v1', { exact: true })).toBeHidden()
  await expect(page.locator('#carreira-curriculo')).not.toContainText('Frontend v1')

  // Mudar a etapa e recarregar mantém a versão registrada.
  await page.getByLabel('Etapa de Acme').selectOption('entrevista')
  await expect(page.getByText('Acme: etapa atualizada para Entrevista.')).toBeVisible()
  await page.reload()
  await expect(applications.getByText('Currículo: Frontend v1')).toBeVisible()

  // Ao editar, a versão arquivada continua escolhida.
  await acionarBotao(page.getByRole('button', { name: 'Editar candidatura Acme' }))
  await expect(page.locator('#carreira-curriculo').locator('option:checked')).toHaveText(
    'Frontend v1',
  )
  await acionarBotao(panel.getByRole('button', { name: 'Mostrar arquivados (1)' }))
  await expect(panel.getByRole('button', { name: 'Reativar currículo Frontend v1' })).toBeVisible()

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(results.violations).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  if (process.env.CAPTURAS)
    await panel.screenshot({
      path: `${process.env.CAPTURAS}/cv-${test.info().project.name}.png`,
    })
})
