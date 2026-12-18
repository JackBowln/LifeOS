import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Fase 5: prática de leitura e violão', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('pratica'))
    await page.goto('/pratica')
  })

  test('livro: páginas somam no progresso; violão: minutos entram no resumo', async ({ page }) => {
    await page.locator('#pratica-tipo').selectOption('leitura')
    await page.locator('#pratica-total').fill('200')
    await page.locator('#pratica-titulo').fill('Dom Casmurro')
    await page.getByRole('button', { name: 'Criar item' }).click()
    await expect(page.getByText('Item criado.')).toBeVisible()

    await page.locator('#pratica-item').selectOption({ label: 'Dom Casmurro (Leitura)' })
    await page.locator('#pratica-minutos').fill('40')
    await page.locator('#pratica-paginas').fill('50')
    await page.getByRole('button', { name: 'Registrar sessão' }).click()
    await expect(page.getByText('Sessão registrada.')).toBeVisible()
    await expect(page.getByText('50 de 200 páginas (25%)')).toBeVisible()

    await page.locator('#pratica-tipo').selectOption('violao')
    await page.locator('#pratica-titulo').fill('Bossa em Sol')
    await page.getByRole('button', { name: 'Criar item' }).click()
    await expect(page.getByText('Item criado.')).toBeVisible()

    await page.locator('#pratica-item').selectOption({ label: 'Bossa em Sol (Violão)' })
    await page.locator('#pratica-minutos').fill('30')
    await page.getByRole('button', { name: 'Registrar sessão' }).click()
    await expect(page.getByText('Sessão registrada.')).toBeVisible()
    await expect(page.getByText('30 min em 1 sessão')).toBeVisible()
    await expect(page.getByRole('region', { name: /Resumo/ }).getByText('70')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /pratica').toEqual([])
  })

  test('excluir uma sessão a tira do progresso; arquivar e reativar o item', async ({ page }) => {
    await page.locator('#pratica-titulo').fill('Escala de Dó')
    await page.locator('#pratica-tipo').selectOption('violao')
    await page.getByRole('button', { name: 'Criar item' }).click()
    await expect(page.getByText('Item criado.')).toBeVisible()

    await page.locator('#pratica-item').selectOption({ label: 'Escala de Dó (Violão)' })
    await page.locator('#pratica-minutos').fill('15')
    await page.getByRole('button', { name: 'Registrar sessão' }).click()
    await expect(page.getByText('15 min em 1 sessão')).toBeVisible()

    await page.getByRole('button', { name: /Excluir sessão de Escala de Dó/ }).click()
    await expect(page.getByText('Sessão de Escala de Dó excluída.')).toBeVisible()
    await expect(page.getByText('0 min em 0 sessões')).toBeVisible()

    await page.getByRole('button', { name: 'Arquivar Escala de Dó' }).click()
    await expect(page.getByText('Escala de Dó foi arquivado.')).toBeVisible()
    await page.getByRole('button', { name: 'Arquivados' }).click()
    await expect(page.getByRole('button', { name: 'Reativar Escala de Dó' })).toBeVisible()
  })
})
