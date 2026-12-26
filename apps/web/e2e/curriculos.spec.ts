import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirFormulario,
  acionarBotao,
  criarCandidatura,
  enviarFolha,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

test('a candidatura mostra a versão do currículo usada, mesmo depois de arquivada (LIFE-32)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('curriculos'))
  await page.goto('/carreira?aba=curriculos')
  const aba = (nome: string) => page.getByRole('tab', { name: nome }).click()

  const panel = page.getByRole('region', { name: 'Currículos' })
  const list = panel.getByRole('list', { name: 'Versões de currículo' })

  // Link inválido é recusado junto do formulário.
  let folha = await abrirFormulario(page, 'Novo currículo')
  await folha.locator('#curriculo-nome').fill('Frontend')
  await folha.locator('#curriculo-link').fill('javascript:alert(1)')
  await acionarBotao(folha.getByRole('button', { name: 'Salvar versão' }))
  await expect(folha.getByRole('alert')).toContainText('http')
  await folha.locator('#curriculo-link').fill('https://exemplo.test/cv-1.pdf')
  await enviarFolha(page, 'Salvar versão')
  await expect(list.getByText('Frontend v1', { exact: true })).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Abrir currículo Frontend v1' })).toHaveAttribute(
    'href',
    'https://exemplo.test/cv-1.pdf',
  )

  await aba('Candidaturas')
  await criarCandidatura(page, {
    empresa: 'Acme',
    vaga: 'Dev',
    etapa: 'aplicada',
    curriculo: 'Frontend v1',
  })
  const applications = page.getByRole('region', { name: /Em aberto/ })
  await expect(applications.getByText('Currículo: Frontend v1')).toBeVisible()

  // Mesmo nome continua a sequência e não altera a candidatura já feita.
  await aba('Currículos')
  folha = await abrirFormulario(
    page,
    'Nova versão de Frontend a partir da v1',
    'Nova versão de Frontend',
  )
  await expect(folha.locator('#curriculo-nome')).toHaveValue('Frontend')
  await folha.locator('#curriculo-notas').fill('Inclui o projeto novo')
  await enviarFolha(page, 'Salvar versão')
  await expect(list.getByText('Frontend v2', { exact: true })).toBeVisible()

  await acionarBotao(panel.getByRole('button', { name: 'Arquivar currículo Frontend v1' }))
  await expect(list.getByText('Frontend v1', { exact: true })).toBeHidden()
  await aba('Candidaturas')
  await expect(applications.getByText('Currículo: Frontend v1')).toBeVisible()
  folha = await abrirFormulario(page, 'Nova candidatura')
  await expect(folha.locator('#carreira-curriculo')).toContainText('Frontend v2')
  await expect(folha.locator('#carreira-curriculo')).not.toContainText('Frontend v1')
  await acionarBotao(folha.getByRole('button', { name: 'Cancelar' }))

  // Mudar a etapa e recarregar mantém a versão registrada.
  await page.getByLabel('Etapa de Acme').selectOption('entrevista')
  await expect(page.getByText('Acme: etapa atualizada para Entrevista.')).toBeVisible()
  await page.reload()
  await expect(applications.getByText('Currículo: Frontend v1')).toBeVisible()

  // Ao editar, a versão arquivada continua escolhida.
  folha = await abrirFormulario(page, 'Editar candidatura Acme', 'Editar candidatura')
  await expect(folha.locator('#carreira-curriculo').locator('option:checked')).toHaveText(
    'Frontend v1',
  )
  await acionarBotao(folha.getByRole('button', { name: 'Cancelar' }))
  await aba('Currículos')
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
