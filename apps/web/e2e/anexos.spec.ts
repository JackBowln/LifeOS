import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, uniqueEmail } from './fixtures'

// PNG 1x1 válido, de verdade.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

test.describe('Imagem e arquivo em coleções (ADR-063)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('anexos'))
  })

  async function createCollectionWithImage(page: Page): Promise<void> {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Fotos da casa')
    await page.locator('#campo-rotulo-0').fill('Capa')
    await page.locator('#campo-tipo-0').selectOption('image')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Fotos da casa', exact: true }).click()
    await page.locator('#item-titulo').fill('Abbey Road')
  }

  test('armazenamento: mostra o uso e a limpeza não remove anexo de item salvo (ADR-077)', async ({
    page,
  }) => {
    await createCollectionWithImage(page)
    const capa = page.getByRole('group', { name: 'Capa' })
    await capa
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: PNG_1X1 })
    await expect(capa.getByRole('button', { name: 'Ver capa.png', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByText('Item adicionado.')).toBeVisible()

    await expect(page.getByText(/Anexos neste espaço: [\d,]+ MB de 1,00 GB\./)).toBeVisible()
    await page.getByRole('button', { name: 'Limpar anexos sem item' }).click()
    await expect(page.getByText('Nenhum anexo sem item para remover.')).toBeVisible()
    await expect(
      page.getByRole('row', { name: /Abbey Road/ }).getByRole('cell', { name: 'capa.png' }),
    ).toBeVisible()
  })

  test('imagem válida é enviada, fica no item e aparece na lista', async ({ page }) => {
    await createCollectionWithImage(page)
    const capa = page.getByRole('group', { name: 'Capa' })
    await capa
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: PNG_1X1 })
    // O botão "Ver" só existe depois que o Storage confirmou o envio.
    await expect(capa.getByRole('button', { name: 'Ver capa.png', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByText('Item adicionado.')).toBeVisible()
    const row = page.getByRole('row', { name: /Abbey Road/ })
    await expect(row.getByRole('cell', { name: 'capa.png' })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /colecoes').toEqual([])
  })

  test('arquivo com nome de imagem e conteúdo de programa é recusado antes do envio', async ({
    page,
  }) => {
    await createCollectionWithImage(page)
    await page
      .getByRole('group', { name: 'Capa' })
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({
        name: 'virus.png',
        mimeType: 'image/png',
        buffer: Buffer.from('MZ\x90\x00 isto é um programa, não uma imagem'),
      })
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Este arquivo não é uma imagem JPEG, PNG ou WebP.' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ver virus.png' })).toHaveCount(0)
  })

  test('galeria mostra a capa, lista mostra o resumo e agrupa por estado', async ({ page }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Discos com capa')
    await page.locator('#campo-rotulo-0').fill('Capa')
    await page.locator('#campo-tipo-0').selectOption('image')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-1').fill('Estado')
    await page.locator('#campo-tipo-1').selectOption('enum')
    await page.locator('#campo-opcoes-1').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Discos com capa', exact: true }).click()

    await page.locator('#item-titulo').fill('Abbey Road')
    await page
      .getByRole('group', { name: 'Capa' })
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: PNG_1X1 })
    await expect(
      page
        .getByRole('group', { name: 'Capa' })
        .getByRole('button', { name: 'Ver capa.png', exact: true }),
    ).toBeVisible()
    await page.locator('#item-estado').selectOption('novo')
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.locator('#item-titulo')).toHaveValue('')

    await page.locator('#item-titulo').fill('Kind of Blue')
    await page.locator('#item-estado').selectOption('usado')
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.locator('#item-titulo')).toHaveValue('')

    await page.getByRole('button', { name: 'Galeria', exact: true }).click()
    await expect(page.getByRole('img', { name: 'capa.png' })).toBeVisible()
    await page.locator('#itens-agrupar').selectOption('estado')
    await expect(page.getByRole('heading', { name: 'novo (1)' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'usado (1)' })).toBeVisible()

    await page.getByRole('button', { name: 'Lista', exact: true }).click()
    await expect(page.getByText('Estado: novo')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Editar Kind of Blue' })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações nas visões da coleção').toEqual([])
  })

  test('cadastro por foto: gira, salva sem coleção e salva em uma coleção', async ({ page }) => {
    await page.goto('/colecoes')
    // O campo só fica liberado depois que o espaço conecta.
    await expect(page.locator('#foto-arquivo')).toBeEnabled()
    await page
      .locator('#foto-arquivo')
      .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG_1X1 })
    await expect(page.getByText('Foto enviada.')).toBeVisible()
    await page.locator('#foto-titulo').fill('Caneca azul')
    await page.getByRole('button', { name: 'Girar à direita' }).click()
    await expect(page.getByText('Foto enviada.')).toBeVisible()
    await page.getByRole('button', { name: 'Salvar cadastro' }).click()
    await expect(page.getByText('Cadastro salvo sem coleção.')).toBeVisible()
    await page.getByRole('button', { name: 'Sem coleção', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Sem coleção: itens \(1\)/ })).toBeVisible()
    await expect(page.getByText('Caneca azul', { exact: true })).toBeVisible()

    await page.locator('#colecao-nome').fill('Canecas')
    await page.locator('#campo-rotulo-0').fill('Obs')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()

    await expect(page.locator('#foto-arquivo')).toBeEnabled()
    await page
      .locator('#foto-arquivo')
      .setInputFiles({ name: 'verde.png', mimeType: 'image/png', buffer: PNG_1X1 })
    await expect(page.getByText('Foto enviada.')).toBeVisible()
    await page.locator('#foto-titulo').fill('Caneca verde')
    await page.locator('#foto-destino').selectOption({ label: 'Canecas' })
    await page.getByRole('button', { name: 'Salvar cadastro' }).click()
    await expect(page.getByText('Cadastro salvo em Canecas.')).toBeVisible()
    await page.getByRole('button', { name: 'Canecas', exact: true }).click()
    await expect(page.getByRole('row', { name: /Caneca verde/ })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no cadastro por foto').toEqual([])
  })

  test('mover item com capa: a foto vai para o item e continua na galeria do destino', async ({
    page,
  }) => {
    await page.goto('/colecoes')
    await expect(page.locator('#colecao-nome')).toBeEnabled()
    await page.locator('#colecao-nome').fill('Capas origem')
    await page.locator('#campo-rotulo-0').fill('Capa')
    await page.locator('#campo-tipo-0').selectOption('image')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.locator('#colecao-nome').fill('Capas destino')
    await page.locator('#campo-rotulo-0').fill('Obs')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByRole('button', { name: 'Capas destino', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Capas origem', exact: true }).click()
    await page.locator('#item-titulo').fill('Livro com capa')
    await page
      .getByRole('group', { name: 'Capa' })
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: PNG_1X1 })
    await expect(
      page
        .getByRole('group', { name: 'Capa' })
        .getByRole('button', { name: 'Ver capa.png', exact: true }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.locator('#item-titulo')).toHaveValue('')

    await page.getByRole('button', { name: 'Editar Livro com capa' }).click()
    await page.locator('#item-colecao').selectOption({ label: 'Capas destino' })
    await page.getByRole('button', { name: 'Salvar item' }).click()
    await expect(page.getByText('Item movido para Capas destino.')).toBeVisible()

    await page.getByRole('button', { name: 'Capas destino', exact: true }).click()
    await page.getByRole('button', { name: 'Galeria', exact: true }).click()
    await expect(page.getByRole('img', { name: 'capa.png' })).toBeVisible()
  })
})

test.describe('Cadastrar por foto como ação global (ADR-070)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('foto-global'))
  })

  test('o Hoje e a paleta levam à área de cadastro por foto', async ({ page }) => {
    await page.goto('/hoje')
    await page.getByRole('link', { name: 'Cadastrar por foto' }).click()
    await expect(page).toHaveURL(/\/colecoes$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Cadastrar por foto' })).toBeVisible()

    await page.goto('/hoje')
    await page.keyboard.press('Control+K')
    const dialog = page.getByRole('dialog', { name: 'Buscar ou executar ação' })
    await dialog.getByRole('combobox').fill('cadastrar por foto')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/colecoes$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Cadastrar por foto' })).toBeVisible()
  })
})

test.describe('Recorte no cadastro por foto (ADR-071)', () => {
  test('PDF: abre no leitor, passa de página e volta (ADR-076)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('pdf'))
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Documentos')
    await page.locator('#campo-rotulo-0').fill('Documento')
    await page.locator('#campo-tipo-0').selectOption('file')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Documentos', exact: true }).click()
    await page.locator('#item-titulo').fill('Contrato')
    const campo = page.getByRole('group', { name: 'Documento' })
    await campo.getByLabel('Escolher arquivo para Documento').setInputFiles({
      name: 'dois-paginas.pdf',
      mimeType: 'application/pdf',
      buffer: readFileSync(join(process.cwd(), 'e2e/fixtures/dois-paginas.pdf')),
    })
    await expect(
      campo.getByRole('button', { name: 'Ver dois-paginas.pdf', exact: true }),
    ).toBeVisible()
    await campo.getByRole('button', { name: 'Ler dois-paginas.pdf' }).click()

    const leitor = page.getByRole('region', { name: 'Leitor de dois-paginas.pdf' })
    await expect(leitor.getByText('Página 1 de 2')).toBeVisible()
    await expect(leitor.getByRole('img', { name: /página 1 de 2/ })).toBeVisible()
    await expect(leitor.getByRole('button', { name: 'Página anterior' })).toBeDisabled()
    await leitor.getByRole('button', { name: 'Próxima página' }).click()
    await expect(leitor.getByText('Página 2 de 2')).toBeVisible()
    await expect(leitor.getByRole('button', { name: 'Próxima página' })).toBeDisabled()
    await leitor.getByRole('button', { name: 'Página anterior' }).click()
    await expect(leitor.getByText('Página 1 de 2')).toBeVisible()
    await leitor.getByRole('button', { name: 'Fechar leitor' }).click()
    await expect(leitor).toHaveCount(0)
  })

  test('foto grande: a galeria mostra a miniatura de 320 px, não a imagem inteira', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('miniatura'))
    await page.goto('/colecoes')
    await expect(page.locator('#foto-arquivo')).toBeEnabled()
    // Imagem de 800 px gerada no próprio navegador, sem fixture binária a mais.
    const bytes = await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 800
      canvas.height = 400
      canvas.getContext('2d')?.fillRect(0, 0, 800, 400)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      return Array.from(new Uint8Array(await (blob as Blob).arrayBuffer()))
    })
    await page.locator('#foto-arquivo').setInputFiles({
      name: 'grande.png',
      mimeType: 'image/png',
      buffer: Buffer.from(bytes),
    })
    await expect(page.getByText('Foto enviada.')).toBeVisible()
    await page.locator('#foto-titulo').fill('Foto grande')
    await page.getByRole('button', { name: 'Salvar cadastro' }).click()
    await expect(page.getByText('Cadastro salvo sem coleção.')).toBeVisible()
    await page.getByRole('button', { name: 'Sem coleção', exact: true }).click()
    const thumb = page.getByRole('img', { name: 'grande.png' }).first()
    await expect.poll(() => thumb.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(320)
  })

  test('recorta 40% da direita antes de salvar e a lista de itens sem coleção mostra só o recorte', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('recorte'))
    await page.goto('/colecoes')
    await expect(page.locator('#foto-arquivo')).toBeEnabled()
    await page.locator('#foto-arquivo').setInputFiles({
      name: 'recorte.png',
      mimeType: 'image/png',
      buffer: readFileSync(join(process.cwd(), 'e2e/fixtures/foto-200x100.png')),
    })
    await expect(page.getByText('Foto enviada.')).toBeVisible()

    // O ajuste envia a foto de novo: espera a resposta do Storage do emulador antes de salvar.
    const reupload = page.waitForResponse(
      (response) => response.url().includes(':9199') && response.request().method() === 'POST',
    )
    await page.locator('#recorte-right').fill('40')
    await reupload
    await expect(page.getByAltText('Prévia da foto')).toHaveCSS('clip-path', 'inset(0% 40% 0% 0%)')
    await expect(page.getByText('Foto enviada.')).toBeVisible()

    await page.locator('#foto-titulo').fill('Faixa recortada')
    await page.getByRole('button', { name: 'Salvar cadastro' }).click()
    await expect(page.getByText('Cadastro salvo sem coleção.')).toBeVisible()
    await page.getByRole('button', { name: 'Sem coleção', exact: true }).click()
    const thumb = page.getByRole('img', { name: 'recorte.png' }).first()
    await expect.poll(() => thumb.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(120)
  })
})
