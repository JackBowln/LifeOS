import { expect, test, type Page } from '@playwright/test'
import { criarProjeto, criarTarefa, signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

/**
 * Quanto o conteúdo passa da largura da tela. A página corta o excesso, o que esconderia o defeito:
 * mede sem o corte, e assim conta também o texto só para leitor de tela (LIFE-28).
 */
async function sobra(page: Page): Promise<number> {
  const corte = await page.addStyleTag({
    content: 'html, body { overflow-x: visible !important }',
  })
  const passa = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  await corte.evaluate((el) => (el as Element).remove())
  return passa
}

test('Tarefas e Projetos cabem na largura da tela em todas as visões (LIFE-88)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('largura'))
  const nome = 'Reforma da cozinha e da área de serviço com otorrinolaringologista'
  await criarProjeto(page, nome, async (folha) => {
    await folha.locator('#projeto-inicio').fill(todayLisbon())
    await folha.locator('#projeto-prazo').fill(todayLisbon())
  })
  // Um caso para cada visão: próximas, aguardando, atrasadas e sem prazo.
  await criarTarefa(page, `${nome} 1`, { projeto: nome, prazo: todayLisbon() })
  await criarTarefa(page, `${nome} 2`, { projeto: nome, coluna: 'waiting' })
  await criarTarefa(page, `${nome} 3`, { projeto: nome, prazo: todayLisbon(-3) })
  await criarTarefa(page, `${nome} 4`)

  for (const [caminho, lista, total] of [
    ['/tarefas', 'Visões de tarefas', 8],
    ['/projetos', 'Visões de projetos', 4],
  ] as const) {
    await page.goto(caminho)
    const abas = page.getByRole('tablist', { name: lista }).getByRole('tab')
    await expect(abas).toHaveCount(total)
    for (const aba of await abas.all()) {
      await aba.click()
      await expect(aba).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByTestId('skeleton')).toHaveCount(0, { timeout: 15_000 })
      expect(await sobra(page), `${caminho}, ${await aba.textContent()}`).toBeLessThanOrEqual(0)
    }
  }
})
