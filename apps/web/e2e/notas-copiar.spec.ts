import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { acionarBotao, novaNota, signUpAndEnter, uniqueEmail } from './fixtures'

test('Notas: Copiar nota leva título e texto, com e sem formatação (LIFE-108)', async ({
  page,
  context,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signUpAndEnter(page, uniqueEmail('notas-copiar'))
  await novaNota(page)
  const copiar = page.getByRole('button', { name: 'Copiar nota' })
  await expect(copiar).toBeDisabled()

  await page.locator('#nota-titulo').fill('Compras')
  await acionarBotao(page.getByRole('button', { name: 'Markdown', exact: true }))
  await page
    .locator('#nota-corpo')
    .fill('## Feira\n\n- **pão**\n- [loja](https://exemplo.pt)\n\n![recibo](anexo:abc/r.png)')

  await acionarBotao(copiar)
  await expect(page.getByText('Nota copiada. As imagens enviadas não foram junto.')).toBeVisible()
  // Só o Chromium deixa o teste ler a área de transferência.
  if (browserName === 'chromium') {
    const [html, texto] = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      const read = async (type: string) => (await item!.getType(type)).text()
      return [await read('text/html'), await read('text/plain')]
    })
    expect(html).toContain('<h2>Feira</h2>')
    expect(html).toContain('<strong>pão</strong>')
    expect(html).toMatch(/href="https:\/\/exemplo\.pt\/?"/)
    expect(texto).toBe('Compras\n\nFeira\n\n• pão\n• loja (https://exemplo.pt)\n\n[Imagem: recibo]')
  }

  // Também no modo foco, e sem imagem o aviso é curto.
  await acionarBotao(page.getByRole('button', { name: 'Visual', exact: true }))
  await acionarBotao(page.getByRole('button', { name: 'Modo foco' }))
  await expect(copiar).toBeVisible()
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0)

  await page.evaluate(() => {
    const recusa = () => Promise.reject(new Error('negado'))
    Object.defineProperty(navigator, 'clipboard', { value: { write: recusa, writeText: recusa } })
  })
  await acionarBotao(copiar)
  await expect(page.getByText('Não foi possível copiar a nota.')).toBeVisible()
})
