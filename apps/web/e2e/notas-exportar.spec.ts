import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, novaNota, signUpAndEnter, uniqueEmail } from './fixtures'

async function baixar(page: Page, botao: string): Promise<{ nome: string; texto: string }> {
  const espera = page.waitForEvent('download')
  await acionarBotao(
    page.getByRole('region', { name: 'Exportar' }).getByRole('button', { name: botao }),
  )
  const arquivo = await espera
  return {
    nome: arquivo.suggestedFilename(),
    texto: await readFile(await arquivo.path(), 'utf8'),
  }
}

test('Notas: colar limpa o conteúdo e exportar gera Markdown, HTML e PDF sem scripts (LIFE-20)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // A janela de impressão não abre no teste: guardamos a página que iria para ela.
  await page.addInitScript(() => {
    window.print = () => {
      document.defaultView!.top!.name = document.documentElement.outerHTML
    }
  })
  await signUpAndEnter(page, uniqueEmail('notas-exportar'))
  await novaNota(page)
  await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Gerar PDF' })).toBeDisabled()
  await page.locator('#nota-titulo').fill('Pão & café')
  await page.locator('summary', { hasText: 'Etiquetas' }).click()
  await page.locator('#nota-etiquetas').fill('receita')

  const corpo = page.getByRole('textbox', { name: 'Texto', exact: true })
  await corpo.click()
  await corpo.evaluate((editor) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData(
      'text/html',
      '<h2 onclick="window.invadido=1">Massa</h2><p><b>Farinha</b> <a href="javascript:window.invadido=1">mau</a> <a href="https://exemplo.pt">bom</a><img src="data:image/gif;base64,x" onerror="window.invadido=1"></p><script>window.invadido=1</script>',
    )
    // O Firefox ignora clipboardData no construtor do evento.
    const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(paste, 'clipboardData', { value: clipboardData })
    editor.dispatchEvent(paste)
  })
  await expect(corpo.getByRole('heading', { name: 'Massa' })).toBeVisible()
  await expect(corpo.getByRole('link')).toHaveText(['bom'])
  await expect(page.getByText(/^Uma imagem colada não pôde ser incluída/)).toBeVisible()

  const markdown = await baixar(page, 'Baixar Markdown')
  expect(markdown.nome).toBe('pao-cafe.md')
  expect(markdown.texto).toBe(
    '---\ntitle: "Pão & café"\ntags: ["receita"]\n---\n\n## Massa\n\n**Farinha** mau [bom](https://exemplo.pt)',
  )

  const { nome, texto } = await baixar(page, 'Baixar HTML')
  expect(nome).toBe('pao-cafe.html')
  expect(texto).not.toMatch(/<script|javascript:|onerror|onclick/i)
  expect(texto).toContain('<strong>Farinha</strong>')

  await acionarBotao(page.getByRole('button', { name: 'Gerar PDF' }))
  await expect.poll(() => page.evaluate(() => window.name)).toContain('<h2>Massa</h2>')
  expect(await page.evaluate(() => window.name)).not.toMatch(/<script|javascript:/i)
  expect(await page.evaluate(() => 'invadido' in window)).toBe(false)

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
})
