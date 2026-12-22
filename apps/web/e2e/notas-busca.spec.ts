import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, signUpAndEnter, uniqueEmail } from './fixtures'

const corpo = (page: Page) => page.getByRole('textbox', { name: 'Texto', exact: true })
const modo = (page: Page, name: 'Visual' | 'Markdown') =>
  acionarBotao(page.getByRole('button', { name, exact: true }))
async function semViolacoes(page: Page): Promise<void> {
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    // Medir no meio da troca de tema compara o texto de um com o fundo do outro.
    await page.waitForFunction(
      (dark) =>
        document.documentElement.classList.contains('dark') === dark &&
        document.getAnimations().length === 0,
      colorScheme === 'dark',
    )
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações no tema ${colorScheme}`).toEqual([])
  }
}

test('Notas: índice, busca dentro da nota e modo foco (LIFE-19)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('notas-busca'))
  await page.goto('/notas')
  await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
  await page.locator('#nota-titulo').fill('Viagem')
  const enchimento = Array.from({ length: 40 }, (_, i) => `Linha ${i + 1}`).join('\n\n')
  const markdown = `# Preparação\n\nComprar pão e ver [[Pão]]\n\n${enchimento}\n\n## Volta\n\nPAO de queijo\n\n${enchimento}`
  await modo(page, 'Markdown')
  await page.locator('#nota-corpo').fill(markdown)
  await modo(page, 'Visual')

  // Índice: um item por título; escolher leva a ele, visível abaixo da barra fixa.
  await page.getByRole('button', { name: 'Índice', exact: true }).click()
  const indice = page.getByRole('navigation', { name: 'Índice da nota' })
  await expect(indice.getByRole('button')).toHaveText(['Preparação', 'Volta'])
  await semViolacoes(page)
  await indice.getByRole('button', { name: 'Volta' }).click()
  await expect(indice).toHaveCount(0)
  const volta = corpo(page).getByRole('heading', { name: 'Volta' })
  await expect(volta).toBeInViewport()
  const barra = page.getByRole('toolbar', { name: 'Formatação do texto' })
  await expect
    .poll(async () => {
      const [titulo, fixa] = [await volta.boundingBox(), await barra.boundingBox()]
      return (titulo?.y ?? 0) - ((fixa?.y ?? 0) + (fixa?.height ?? 0))
    })
    .toBeGreaterThanOrEqual(0)

  // Busca: sem acento, destaca todos e percorre em círculo, sem mudar o texto.
  await page.keyboard.press('ControlOrMeta+f')
  const busca = page.getByRole('search', { name: 'Buscar na nota' })
  await expect(busca.getByLabel('Buscar', { exact: true })).toBeFocused()
  await page.keyboard.type('pao')
  await expect(busca.getByRole('status')).toHaveText('1 de 3')
  const atual = corpo(page).locator('.note-found-current')
  await expect(corpo(page).locator('.note-found')).toHaveCount(3)
  await expect(atual).toHaveText('pão')
  await expect(atual).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(busca.getByRole('status')).toHaveText('2 de 3')
  // Dentro de um link: o axe não acusa texto da mesma cor do fundo.
  const cores = await atual.evaluate((el) => {
    const { color, backgroundColor } = getComputedStyle(el)
    return { color, backgroundColor }
  })
  expect(cores.color).not.toBe(cores.backgroundColor)
  // No celular, a busca cabe em uma linha.
  const campo = await busca.getByLabel('Buscar', { exact: true }).boundingBox()
  const fechar = await busca.getByRole('button', { name: 'Fechar busca' }).boundingBox()
  expect(fechar?.y ?? 0).toBeLessThan((campo?.y ?? 0) + (campo?.height ?? 0))
  await semViolacoes(page)
  await busca.getByRole('button', { name: 'Próximo resultado' }).click()
  await expect(atual).toHaveText('PAO')
  await expect(atual).toBeInViewport()
  await busca.getByRole('button', { name: 'Próximo resultado' }).click()
  await expect(busca.getByRole('status')).toHaveText('1 de 3')
  await busca.getByRole('button', { name: 'Resultado anterior' }).click()
  await expect(busca.getByRole('status')).toHaveText('3 de 3')
  await busca.getByLabel('Buscar', { exact: true }).fill('nada disso')
  await expect(busca.getByRole('status')).toHaveText('0 de 0')

  // Modo foco: só a nota na tela. O primeiro Esc fecha a busca; o segundo sai do foco.
  await acionarBotao(page.getByRole('button', { name: 'Modo foco' }))
  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(page.locator('#notas-busca')).toBeHidden()
  await expect(page.locator('#nota-etiquetas')).toBeHidden()
  await expect(page.locator('#nota-titulo')).toHaveValue('Viagem')
  await semViolacoes(page)
  await busca.getByLabel('Buscar', { exact: true }).press('Escape')
  await expect(busca).toHaveCount(0)
  await expect(corpo(page)).toBeFocused()
  await expect(page.getByRole('button', { name: 'Sair do foco' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Modo foco' })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()

  await modo(page, 'Markdown')
  await expect(page.locator('#nota-corpo')).toHaveValue(markdown)

  // Sair da página no foco não deixa o app sem menu.
  await acionarBotao(page.getByRole('button', { name: 'Modo foco' }))
  await page.goBack()
  await expect(page.getByRole('banner')).toBeVisible()
})
