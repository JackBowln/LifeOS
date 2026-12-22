import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { clicarCentralizado, signUpAndEnter, uniqueEmail } from './fixtures'

/** Data civil de `days` dias atrás, em AAAA-MM-DD. */
function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
}

test.describe('Fase 5: candidaturas', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('carreira'))
    await page.goto('/carreira')
  })

  test('envio antigo entra no follow-up; contato registrado tira da lista', async ({ page }) => {
    await page.locator('#carreira-empresa').fill('Acme')
    await page.locator('#carreira-vaga').fill('Dev frontend')
    await page.locator('#carreira-etapa').selectOption('aplicada')
    await page.locator('#carreira-envio').fill(isoDaysAgo(10))
    // Diagnóstico do CI (ADR-082): geometria do botão e do elemento que recebe o clique.
    const geometria = await page.evaluate(() => {
      const botao = [...document.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Criar candidatura'),
      )
      const r = botao?.getBoundingClientRect()
      const alvo = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null
      return {
        largura: innerWidth,
        altura: innerHeight,
        rolagem: scrollY,
        altura_do_documento: document.documentElement.scrollHeight,
        botao: r ? { x: r.x, y: r.y, largura: r.width, altura: r.height } : null,
        recebe_clique: alvo?.tagName + ' ' + (alvo?.textContent ?? '').slice(0, 60),
      }
    })
    await test.info().attach('geometria-do-botao', {
      body: JSON.stringify(geometria, null, 2),
      contentType: 'application/json',
    })
    await clicarCentralizado(page.getByRole('button', { name: 'Criar candidatura' }))
    await expect(page.getByText('Candidatura criada.')).toBeVisible()

    const followUp = page.getByRole('region', { name: /Follow-up devido/ })
    await expect(followUp.getByText('Acme: Dev frontend')).toBeVisible()
    await expect(followUp.getByText('sem retorno há 10 dias')).toBeVisible()

    await followUp.getByRole('button', { name: 'Marcar contato hoje com Acme' }).click()
    await expect(page.getByText('Contato com Acme registrado hoje.')).toBeVisible()
    await expect(followUp.getByText('Nenhum follow-up devido', { exact: false })).toBeVisible()
  })

  test('entrevista entra na taxa de retorno; arquivar e reativar', async ({ page }) => {
    await page.locator('#carreira-empresa').fill('Beta')
    await page.locator('#carreira-vaga').fill('Engenheira de dados')
    await page.locator('#carreira-etapa').selectOption('aplicada')
    await clicarCentralizado(page.getByRole('button', { name: 'Criar candidatura' }))
    await expect(page.getByText('Candidatura criada.')).toBeVisible()

    await page.getByLabel('Etapa de Beta').selectOption('entrevista')
    await expect(page.getByText('Beta: etapa atualizada para Entrevista.')).toBeVisible()
    await expect(page.getByText('100% (1 de 1 envios)')).toBeVisible()

    await page.getByRole('button', { name: 'Arquivar candidatura Beta' }).click()
    await expect(page.getByText('Beta foi arquivada.')).toBeVisible()
    await page.getByRole('button', { name: 'Arquivadas' }).click()
    await expect(page.getByRole('button', { name: 'Reativar candidatura Beta' })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /carreira').toEqual([])
  })
})
