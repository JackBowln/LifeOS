import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { signUpAndEnter, uniqueEmail } from './fixtures'

/** Editor visual por blocos (ADR-095). O Markdown gravado é conferido no modo Markdown. */
test.describe('Notas: editor visual', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('notas-editor'))
    await page.goto('/notas')
    await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled()
  })

  const editor = (page: Page) => page.getByRole('textbox', { name: 'Texto', exact: true })
  const mode = (page: Page, name: 'Visual' | 'Markdown') =>
    page.getByRole('button', { name, exact: true }).click()
  async function expectMarkdown(page: Page, text: string): Promise<void> {
    await mode(page, 'Markdown')
    await expect(page.locator('#nota-corpo')).toHaveValue(text)
    await mode(page, 'Visual')
  }
  async function slash(page: Page, query: string): Promise<void> {
    await page.keyboard.type(`/${query}`)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('listbox', { name: 'Inserir bloco' })).toHaveCount(0)
  }

  test('o comando / insere blocos e a nota volta igual depois de recarregar', async ({ page }) => {
    await page.locator('#nota-titulo').fill('Blocos')
    await editor(page).click()
    await slash(page, 'titulo')
    await page.keyboard.type('Viagem')
    await page.keyboard.press('Enter')
    await slash(page, 'check')
    await page.keyboard.type('Passagem')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Hotel')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await slash(page, 'cita')
    await page.keyboard.type('Levar pouco')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await slash(page, 'codigo')
    await page.keyboard.type('a = 1')
    await page.keyboard.press('ArrowDown')
    await slash(page, 'tabela')
    await page.keyboard.type('Dia')
    await page.keyboard.press('Tab')
    await page.keyboard.type('Local')
    await page.getByRole('button', { name: 'Remover coluna' }).click()
    const passagem = editor(page).getByRole('checkbox', { name: 'Concluir: Passagem' })
    await passagem.check()
    // O axe só acusa alvo pequeno quando as linhas ficam juntas, o que muda com a fonte do sistema.
    const caixa = await passagem.boundingBox()
    expect(Math.min(caixa?.width ?? 0, caixa?.height ?? 0)).toBeGreaterThanOrEqual(24)

    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
    await page.reload()
    await page.getByRole('button', { name: 'Abrir nota Blocos' }).click()
    await expect(editor(page).getByRole('heading', { name: 'Viagem', level: 1 })).toBeVisible()
    await expect(editor(page).getByRole('checkbox', { name: 'Concluir: Passagem' })).toBeChecked()
    await expect(editor(page).locator('blockquote')).toHaveText('Levar pouco')
    await expect(editor(page).locator('pre')).toHaveText('a = 1')
    await expect(editor(page).getByRole('columnheader').first()).toHaveText('Dia')

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.reload()
      await page.getByRole('button', { name: 'Abrir nota Blocos' }).click()
      await editor(page).click({ position: { x: 5, y: 5 } })
      await page.keyboard.press('ControlOrMeta+End')
      await page.keyboard.press('Enter')
      const axe = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      const closed = await axe().analyze()
      expect(closed.violations, `violações no tema ${colorScheme}`).toEqual([])
      await page.keyboard.type('/')
      await expect(page.getByRole('option', { name: 'Tabela' })).toBeVisible()
      // O menu aberto cobre parte do que está atrás: o tamanho dos alvos foi medido sem ele.
      const opened = await axe().disableRules(['target-size']).analyze()
      expect(opened.violations, `violações com o menu, tema ${colorScheme}`).toEqual([])
    }
  })

  test('menu /: setas, Esc e nenhum resultado', async ({ page }) => {
    await editor(page).click()
    await page.keyboard.type('/')
    const options = page.getByRole('listbox', { name: 'Inserir bloco' }).getByRole('option')
    await expect(options.first()).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowUp')
    await expect(options.last()).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Escape')
    await expect(options).toHaveCount(0)
    await expect(editor(page)).toHaveText('/')
    await page.keyboard.press('Backspace')
    await page.keyboard.type('10 km /hora')
    await expect(options).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expectMarkdown(page, '10 km /hora')
  })

  test('abrir uma nota antiga não grava; editar um bloco não muda os outros', async ({ page }) => {
    const old = '* um\n* dois\n\nTítulo\n======\n\n<div>html</div>\n\n[^1]: rodapé\n\nfim'
    await page.locator('#nota-titulo').fill('Antiga')
    await mode(page, 'Markdown')
    await page.locator('#nota-corpo').fill(old)
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
    await page.reload()

    let writes = 0
    await page.route('**/documents:commit*', (route) => {
      writes += 1
      return route.continue()
    })
    await page.getByRole('button', { name: 'Abrir nota Antiga' }).click()
    await expect(editor(page).getByText('<div>html</div>')).toBeVisible()
    await editor(page).getByText('fim').click()
    await page.waitForTimeout(6000) // um ciclo do salvamento automático
    expect(writes).toBe(0)

    await page.keyboard.press('End')
    await page.keyboard.type(' novo')
    await expectMarkdown(page, `${old} novo`)
    // Sem clicar em salvar: o ciclo de 5 s grava o que foi escrito no editor visual.
    await expect.poll(() => writes, { timeout: 15_000 }).toBeGreaterThan(0)
  })

  test('barra: negrito, link com endereço conferido e desfazer', async ({ page }) => {
    const bar = page.getByRole('toolbar', { name: 'Formatação do texto' })
    await editor(page).fill('veja o mapa')
    await page.keyboard.press('ControlOrMeta+a')
    await bar.getByRole('button', { name: 'Negrito (Ctrl+B)' }).click()
    await expect(bar.getByRole('button', { name: 'Negrito (Ctrl+B)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await bar.getByRole('button', { name: 'Link' }).click()
    await page.getByLabel('Endereço').fill('java script:alert(1)')
    await page.getByRole('button', { name: 'Aplicar' }).click()
    await expect(page.getByText('Informe um endereço válido', { exact: false })).toBeVisible()
    await page.getByLabel('Endereço').fill('exemplo.com/mapa')
    await page.getByLabel('Endereço').press('Enter')
    await expectMarkdown(page, '[**veja o mapa**](https://exemplo.com/mapa)')
  })

  test('a barra continua visível e clicável numa nota longa', async ({ page }) => {
    await mode(page, 'Markdown')
    await page
      .locator('#nota-corpo')
      .fill(Array.from({ length: 60 }, (_, index) => `linha ${index}`).join('\n\n'))
    await mode(page, 'Visual')
    await editor(page).getByText('linha 50').click()
    const bold = page.getByRole('button', { name: 'Negrito (Ctrl+B)' })
    const top = await bold.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + 4))
    })
    expect(top, 'nada cobre o botão').toBe(true)
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(extra, 'a página não rola para o lado').toBeLessThanOrEqual(0)
  })

  test('o desfazer não traz o texto da nota anterior', async ({ page }) => {
    await page.locator('#nota-titulo').fill('Primeira')
    await editor(page).fill('texto da primeira')
    await page.getByRole('button', { name: 'Nova nota' }).click()
    await expect(editor(page)).toHaveText('')
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+z')
    await expect(editor(page)).toHaveText('')
  })

  test('texto acima do limite não entra', async ({ page }) => {
    await mode(page, 'Markdown')
    await page.locator('#nota-corpo').fill('a'.repeat(20_000))
    await mode(page, 'Visual')
    await editor(page).click()
    await page.keyboard.type('b')
    await expect(page.getByRole('alert')).toContainText('limite de 20000 caracteres')
    await expect(editor(page)).toHaveText('a'.repeat(20_000))
    await page.keyboard.press('Backspace')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('imagem enviada aparece na nota, com descrição, e continua depois de recarregar', async ({
    page,
  }) => {
    await page.locator('#nota-titulo').fill('Com imagem')
    await editor(page).click()
    // Ligada antes da tecla: a interceptação demora um instante, e o seletor aberto antes dela se perde.
    page.on('filechooser', () => {})
    await page.keyboard.type('/imagem')
    const chooser = page.waitForEvent('filechooser')
    await page.keyboard.press('Enter')
    const buffer = await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 120
      const context = canvas.getContext('2d')
      if (context) context.fillRect(0, 0, 120, 120)
      return canvas.toDataURL('image/png').split(',')[1] ?? ''
    })
    await (
      await chooser
    ).setFiles({
      name: 'praia (1).png',
      mimeType: 'image/png',
      buffer: Buffer.from(buffer, 'base64'),
    })
    const image = editor(page).getByRole('img', { name: 'praia (1)' })
    await expect(image).toBeVisible({ timeout: 15_000 })
    await image.click()
    await page.getByLabel('Descrição da imagem').fill('Praia no verão')
    await page.getByLabel('Descrição da imagem').press('Enter')
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    await page.reload()
    await page.getByRole('button', { name: 'Abrir nota Com imagem' }).click()
    const saved = editor(page).getByRole('img', { name: 'Praia no verão' })
    await expect(saved).toBeVisible()
    await expect(saved).toHaveJSProperty('naturalWidth', 120)
    await mode(page, 'Markdown')
    await expect(page.locator('#nota-corpo')).toHaveValue(
      /^!\[Praia no verão\]\(anexo:[\w-]+\/praia%20%281%29\.\w+\)$/,
    )

    // Exportar em HTML leva a imagem dentro do arquivo (LIFE-20).
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Baixar HTML' }).click()
    const html = await readFile(await (await download).path(), 'utf8')
    expect(html).toMatch(/<img [^>]*src="data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]{20,}/)
    expect(html).not.toContain('anexo:')
  })
})
