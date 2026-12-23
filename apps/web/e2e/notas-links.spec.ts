import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

const corpo = (page: Page) => page.getByRole('textbox', { name: 'Texto', exact: true })

async function criarNota(page: Page, titulo: string): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Nova nota' }))
  await page.locator('#nota-titulo').fill(titulo)
  await salvar(page)
}
async function salvar(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Salvar agora' }))
  await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
}

test('Notas: [[nota]] abre a nota ligada, que mostra quem aponta para ela (LIFE-18)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('notas-links'))
  await page.goto('/notas')
  await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
  await criarNota(page, 'Pão & café')
  await criarNota(page, 'Compras')

  // O menu do [[ acha pelo começo, sem acento, e grava o título como está na nota.
  await corpo(page).click()
  await page.keyboard.type('Ver [[pao')
  await expect(page.getByRole('option', { name: 'Pão & café' })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type(' e [[Não existe]]')
  await expect(corpo(page)).toHaveText('Ver [[Pão & café]] e [[Não existe]]')
  await salvar(page)

  const links = page.getByRole('region', { name: 'Links desta nota' })
  await expect(links.getByRole('button', { name: 'Pão & café' })).toBeVisible()
  await expect(links).toContainText('Sem nota com este título: Não existe')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])

  await corpo(page).locator('.note-link', { hasText: 'Não existe' }).click()
  await expect(page.getByText('Nenhuma nota com o título "Não existe".')).toBeVisible()
  await expect(page.locator('#nota-titulo')).toHaveValue('Compras')

  // Clique no texto: abre a outra nota e leva o foco para ela. O link fica logo abaixo da barra do
  // editor, onde a página rolava ao apertar o botão e o clique se perdia.
  await corpo(page).evaluate((editor) => {
    const bar = document.querySelector('[role="toolbar"]')!.parentElement!
    const gap = () =>
      editor.querySelector('.note-link')!.getBoundingClientRect().top -
      bar.getBoundingClientRect().bottom
    // A barra só fica presa depois da primeira rolagem.
    for (let step = 0; step < 3; step += 1) window.scrollBy(0, gap() - 4)
  })
  await corpo(page).locator('.note-link', { hasText: 'Pão' }).click()
  await expect(page.locator('#nota-titulo')).toHaveValue('Pão & café')
  await expect(page.getByRole('heading', { name: 'Editar nota' })).toBeFocused()

  // Volta pelo backlink, também depois de recarregar.
  await page.reload()
  await acionarBotao(page.getByRole('button', { name: 'Abrir nota Pão & café' }))
  const apontam = page.getByRole('region', { name: 'Notas que apontam para esta' })
  await acionarBotao(apontam.getByRole('button', { name: 'Compras' }))
  await expect(page.locator('#nota-titulo')).toHaveValue('Compras')
  await expect(corpo(page)).toHaveText('Ver [[Pão & café]] e [[Não existe]]')
  await expect(apontam).toHaveCount(0)
})
