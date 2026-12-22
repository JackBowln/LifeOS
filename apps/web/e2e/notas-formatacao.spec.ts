import { expect, test } from '@playwright/test'
import { signUpAndEnter, uniqueEmail } from './fixtures'

/** Barra de formatação e atalhos das notas em Markdown (ADR-080). */
test.describe('Notas: formatação em Markdown', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('notas-formatacao'))
  })

  test('botão Negrito marca o trecho selecionado', async ({ page }) => {
    await page.goto('/notas')
    await page.getByRole('button', { name: 'Markdown', exact: true }).click()
    const body = page.locator('#nota-corpo')
    await body.fill('compre pão hoje')
    await body.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(7, 10))
    await page
      .getByRole('toolbar', { name: 'Formatação do texto' })
      .getByRole('button', { name: 'Negrito (Ctrl+B)' })
      .click()
    await expect(body).toHaveValue('compre **pão** hoje')
  })

  test('Ctrl/Cmd+B e Ctrl/Cmd+I marcam o texto selecionado', async ({ page }) => {
    await page.goto('/notas')
    await page.getByRole('button', { name: 'Markdown', exact: true }).click()
    const body = page.locator('#nota-corpo')
    await body.fill('abc')
    await body.focus()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('ControlOrMeta+b')
    await expect(body).toHaveValue('**abc**')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('ControlOrMeta+i')
    await expect(body).toHaveValue('***abc***')
  })

  test('Enter continua a lista e, num item vazio, sai dela', async ({ page }) => {
    await page.goto('/notas')
    await page.getByRole('button', { name: 'Markdown', exact: true }).click()
    const body = page.locator('#nota-corpo')
    await body.fill('- leite')
    await body.focus()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await expect(body).toHaveValue('- leite\n- ')
    await page.keyboard.type('ovos')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(body).toHaveValue('- leite\n- ovos\n')
  })
})
