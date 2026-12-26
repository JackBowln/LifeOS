import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  acionarBotao,
  novaNota,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  verNotas,
} from './fixtures'

const FIRESTORE_DOCS = 'http://127.0.0.1:8080/v1/projects/demo-lifeos/databases/(default)/documents'

/**
 * Troca o espaço pessoal da conta de teste para leitor, pelo emulador (token de administrador).
 * O uid vem do emulador de Auth, pelo e-mail: a página não importa código de src, porque no CI
 * ela roda do build de preview. ADR-073.
 */
async function demoteOwnSpaceToViewer(email: string): Promise<void> {
  const lookup = (await (
    await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-lifeos/accounts:lookup',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: [email] }),
      },
    )
  ).json()) as { users?: { localId: string }[] }
  const uid = lookup.users?.[0]?.localId
  if (!uid) throw new Error('usuário de teste não encontrado no Auth do emulador')
  const admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
  const memberships = (await (
    await fetch(`${FIRESTORE_DOCS}/users/${uid}/memberships`, { headers: admin })
  ).json()) as { documents?: { name: string }[] }
  const body = JSON.stringify({ fields: { role: { stringValue: 'viewer' } } })
  for (const doc of memberships.documents ?? []) {
    const workspaceId = doc.name.split('/').pop() ?? ''
    for (const path of [
      `users/${uid}/memberships/${workspaceId}`,
      `workspaces/${workspaceId}/members/${uid}`,
    ]) {
      const response = await fetch(`${FIRESTORE_DOCS}/${path}?updateMask.fieldPaths=role`, {
        method: 'PATCH',
        headers: admin,
        body,
      })
      if (!response.ok) throw new Error(`não trocou o papel em ${path}: ${response.status}`)
    }
  }
}

test.describe('Fase 4: notas, diário, documentos e coleções', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('organizacao'))
  })

  test('nota em Markdown: leitura segura no editor visual, etiquetas, busca e lixeira', async ({
    page,
  }) => {
    await novaNota(page)
    await page.locator('#nota-titulo').fill('Ideias da semana')
    await page.locator('summary', { hasText: 'Etiquetas' }).click()
    await page.locator('#nota-etiquetas').fill('Casa, Trabalho, casa')
    const markdown =
      '# Plano\n\nFaça **isto** e veja [o site](https://exemplo.com)\n\n<b>texto cru</b>'
    await page.getByRole('button', { name: 'Markdown', exact: true }).click()
    await page.locator('#nota-corpo').fill(markdown)
    await page.getByRole('button', { name: 'Visual', exact: true }).click()

    const visual = page.getByRole('textbox', { name: 'Texto', exact: true })
    await expect(visual.getByRole('heading', { name: 'Plano' })).toBeVisible()
    await expect(visual.locator('strong')).toHaveText('isto')
    await expect(visual.getByRole('link', { name: 'o site' })).toHaveAttribute(
      'href',
      'https://exemplo.com',
    )
    // HTML digitado pelo usuário aparece como texto, não como elemento.
    await expect(visual.getByText('<b>texto cru</b>')).toBeVisible()
    await expect(visual.locator('b')).toHaveCount(0)

    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)
    await verNotas(page)
    await expect(page.getByText('#casa #trabalho')).toBeVisible()

    await page.locator('#notas-busca').fill('trabalho')
    await expect(page.getByRole('heading', { name: /Notas \(1\)/ })).toBeVisible()
    await page.locator('#notas-busca').fill('nada disso')
    await expect(page.getByText('Nenhuma nota com essa busca.')).toBeVisible()
    await page.locator('#notas-busca').fill('')

    await acionarBotao(page.getByRole('button', { name: 'Mais ações de Ideias da semana' }))
    await page.getByRole('menuitem', { name: 'Enviar para a lixeira' }).click()
    await expect(page.getByText('Nota enviada para a lixeira.')).toBeVisible()
    await page.getByRole('button', { name: 'Ver lixeira' }).click()
    await page.getByRole('button', { name: 'Restaurar nota Ideias da semana' }).click()
    await expect(page.getByText('Nota restaurada.')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /notas').toEqual([])
  })

  test('diário privado: entrada fica salva e aparece depois de recarregar', async ({ page }) => {
    await page.goto('/notas')
    await page.getByRole('tab', { name: 'Diário privado' }).click()
    await page.locator('#diario-texto').fill('Hoje foi um bom dia para caminhar.')
    await page.getByRole('button', { name: 'Adicionar entrada' }).click()
    await expect(page.getByText('Entrada criada.')).toBeVisible()

    await page.reload()
    await page.getByRole('tab', { name: 'Diário privado' }).click()
    await expect(page.getByText('Hoje foi um bom dia para caminhar.')).toBeVisible()
    await expect(page.getByText(/Privado: só você vê/)).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no diário').toEqual([])
  })

  test('documento vencido aparece na lista e na central de avisos', async ({ page }) => {
    await page.goto('/documentos')
    await acionarBotao(page.getByRole('button', { name: 'Novo documento' }))
    await page.locator('#documento-titulo').fill('CNH')
    await page.locator('#documento-categoria').selectOption('conducao')
    await page.locator('#documento-vencimento').fill(todayLisbon(-3))
    await page.locator('#documento-lembrete').fill('30')
    await page.getByRole('button', { name: 'Cadastrar documento' }).click()
    await expect(page.getByText('Documento cadastrado.')).toBeVisible()
    await expect(page.getByText('Vencido há 3 dias')).toBeVisible()

    await page.goto('/automacoes')
    const centre = page.getByRole('region', { name: /Documentos vencidos/ })
    await expect(centre.getByText(/^CNH/)).toBeVisible()
    await expect(centre.getByText('Venceu há 3 dias')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /automacoes com documentos').toEqual([])
  })

  test('coleção com campos: item, importação com erro bloqueia, depois importa', async ({
    page,
  }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('LPs da casa')
    await page.locator('#campo-rotulo-0').fill('Artista')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-1').fill('Estado')
    await page.locator('#campo-tipo-1').selectOption('enum')
    await page.locator('#campo-opcoes-1').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()

    await page.getByRole('button', { name: 'LPs da casa', exact: true }).click()
    await page.locator('#item-titulo').fill('Abbey Road')
    await page.locator('#item-artista').fill('The Beatles')
    await page.locator('#item-estado').selectOption('novo')
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByText('Item adicionado.')).toBeVisible()
    const row = page.getByRole('row', { name: /Abbey Road/ })
    await expect(row.getByRole('cell', { name: 'The Beatles' })).toBeVisible()
    await expect(row.getByRole('cell', { name: 'novo' })).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'CSV', exact: true }).click()
    expect((await download).suggestedFilename()).toBe('lps-da-casa.csv')

    // Linha com estado fora da lista: a prévia mostra o erro e nada pode ser importado.
    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'lote-ruim.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Título;Artista;Estado\nDark Side;Pink Floyd;usado\nRuim;Foo;quebrado'),
    })
    await expect(page.getByText('2 linhas lidas · 1 com erro')).toBeVisible()
    await expect(page.getByText('Nada será importado enquanto houver erro.')).toBeVisible()
    await expect(
      page.getByRole('button', { name: /Importar 0 itens|Importar 1 item/ }),
    ).toBeDisabled()

    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'lote-bom.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Título;Artista;Estado\nDark Side;Pink Floyd;usado'),
    })
    await expect(page.getByText('0 com erro · 0 já existem')).toBeVisible()
    await page.getByRole('button', { name: 'Importar 1 item', exact: true }).click()
    await expect(page.getByText('1 item importado.')).toBeVisible()
    await expect(page.getByRole('row', { name: /Dark Side/ })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /colecoes').toEqual([])
  })

  test('livro por código de barras: consulta, sugestão confirmada antes de gravar', async ({
    page,
  }) => {
    // A consulta vai para o Open Library; aqui ela é interceptada com uma resposta de exemplo.
    let consulted = 0
    await page.route('https://openlibrary.org/**', (route) => {
      consulted += 1
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          'ISBN:9780306406157': {
            title: 'Fundamentos de Teste',
            authors: [{ name: 'Ana Silva' }, { name: 'Bruno Lima' }],
            publishers: [{ name: 'Editora X' }],
            publish_date: 'March 2001',
            number_of_pages: 320,
          },
        }),
      })
    })

    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Livros')
    await page.locator('#campo-rotulo-0').fill('Autor')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-1').fill('Editora')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-2').fill('Código de barras')
    await page.locator('#campo-tipo-2').selectOption('barcode')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Livros', exact: true }).click()

    const consult = page.getByRole('button', { name: 'Buscar no Open Library' })
    await page.locator('#item-codigo_de_barras').fill('123')
    await expect(consult).toBeDisabled()
    await expect(consult).toBeDisabled()
    expect(consulted).toBe(0)

    await page.locator('#item-codigo_de_barras').fill('978-0-306-40615-7')
    await expect(consult).toBeEnabled()
    await consult.click()
    const suggestion = page.getByRole('region', { name: 'Sugestão do catálogo' })
    await expect(suggestion.getByText('Fundamentos de Teste')).toBeVisible()
    await expect(page.getByText('Dados do Open Library (openlibrary.org).')).toBeVisible()
    expect(consulted).toBe(1)

    // Usar a sugestão só preenche o formulário: nada é gravado antes de "Adicionar item".
    await page.getByRole('button', { name: 'Usar sugestão' }).click()
    await expect(page.locator('#item-titulo')).toHaveValue('Fundamentos de Teste')
    await expect(page.locator('#item-autor')).toHaveValue('Ana Silva, Bruno Lima')
    await expect(page.locator('#item-editora')).toHaveValue('Editora X')
    await expect(page.getByRole('row', { name: /Fundamentos de Teste/ })).toHaveCount(0)

    await page.getByRole('button', { name: 'Adicionar item' }).click()
    const row = page.getByRole('row', { name: /Fundamentos de Teste/ })
    await expect(row.getByRole('cell', { name: 'Ana Silva, Bruno Lima' })).toBeVisible()
    await expect(row.getByRole('cell', { name: '9780306406157' })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no catálogo de livros').toEqual([])
  })

  test('coleção: filtra por lista e ordena por número, com vazios no fim', async ({ page }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Discos de filtro')
    await page.locator('#campo-rotulo-0').fill('Ano')
    await page.locator('#campo-tipo-0').selectOption('number')
    await page.getByRole('button', { name: 'Adicionar campo' }).click()
    await page.locator('#campo-rotulo-1').fill('Estado')
    await page.locator('#campo-tipo-1').selectOption('enum')
    await page.locator('#campo-opcoes-1').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Discos de filtro', exact: true }).click()

    const add = async (title: string, year: string, state: string): Promise<void> => {
      await page.locator('#item-titulo').fill(title)
      await page.locator('#item-ano').fill(year)
      await page.locator('#item-estado').selectOption(state)
      await page.getByRole('button', { name: 'Adicionar item' }).click()
      // O formulário só é limpo depois de salvar; esperar isso evita apagar o próximo item.
      await expect(page.locator('#item-titulo')).toHaveValue('')
      await expect(page.getByRole('row', { name: new RegExp(title) })).toBeVisible()
    }
    await add('Abbey Road', '1969', 'novo')
    await add('Kind of Blue', '1959', 'usado')
    await add('Dark Side', '1973', 'novo')

    await page.locator('#filtro-estado').selectOption('novo')
    await expect(page.getByRole('row', { name: /Kind of Blue/ })).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Abbey Road/ })).toBeVisible()
    await page.locator('#filtro-estado').selectOption('')

    // Número com mínimo e máximo: 1960 a 1970 deixa só Abbey Road (1969).
    await page.locator('#filtro-ano').fill('1960')
    await page.locator('#filtro-ano-max').fill('1970')
    await expect(page.getByRole('row', { name: /Kind of Blue/ })).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Dark Side/ })).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Abbey Road/ })).toBeVisible()
    await page.locator('#filtro-ano').fill('')
    await page.locator('#filtro-ano-max').fill('')

    await page.locator('#itens-ordem').selectOption('ano')
    await page.locator('#itens-direcao').selectOption('desc')
    await expect(page.locator('tbody tr').first()).toContainText('Dark Side')
    await page.locator('#itens-direcao').selectOption('asc')
    await expect(page.locator('tbody tr').first()).toContainText('Kind of Blue')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /colecoes com filtros').toEqual([])
  })

  test('mover item: troca de coleção avisa o que sai e leva o item para outra coleção', async ({
    page,
  }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Discos origem')
    await page.locator('#campo-rotulo-0').fill('Estado')
    await page.locator('#campo-tipo-0').selectOption('enum')
    await page.locator('#campo-opcoes-0').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.locator('#colecao-nome').fill('Discos destino')
    await page.locator('#campo-rotulo-0').fill('Obs')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByRole('button', { name: 'Discos destino', exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Discos origem', exact: true }).click()
    await page.locator('#item-titulo').fill('Abbey Road')
    await page.locator('#item-estado').selectOption('novo')
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.locator('#item-titulo')).toHaveValue('')

    await page.getByRole('button', { name: 'Editar Abbey Road' }).click()
    await page.locator('#item-colecao').selectOption({ label: 'Discos destino' })
    await expect(
      page.getByText('Ao salvar nesta coleção, estes valores saem do item: Estado.'),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Salvar item' }).click()
    await expect(page.getByText('Item movido para Discos destino.')).toBeVisible()

    await page.getByRole('button', { name: 'Discos destino', exact: true }).click()
    await expect(page.getByRole('row', { name: /Abbey Road/ })).toBeVisible()

    await page.getByRole('button', { name: 'Editar Abbey Road' }).click()
    await page.locator('#item-colecao').selectOption('')
    await page.getByRole('button', { name: 'Salvar item' }).click()
    await expect(page.getByText('Item movido para Sem coleção.')).toBeVisible()
    await page.getByRole('button', { name: 'Sem coleção', exact: true }).click()
    await expect(page.getByText('Abbey Road', { exact: true })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações ao mover item').toEqual([])
  })

  test('lista grande: mostra 50 itens e "Mostrar mais" traz o resto (ADR-076)', async ({
    page,
  }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Muitos')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Muitos', exact: true }).click()
    const linhas = Array.from(
      { length: 55 },
      (_, index) => `Item ${String(index + 1).padStart(2, '0')}`,
    )
    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'muitos.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(['Título', ...linhas].join('\n')),
    })
    await page.getByRole('button', { name: 'Importar 55 itens', exact: true }).click()
    await expect(page.getByText('55 itens importados.')).toBeVisible()

    await expect(page.getByText('Mostrando 50 de 55 itens.')).toBeVisible()
    await expect(page.getByText(/^Item \d{2}$/)).toHaveCount(50)
    await page.getByRole('button', { name: 'Mostrar mais', exact: true }).click()
    await expect(page.getByText('Mostrando 50 de 55 itens.')).toHaveCount(0)
    await expect(page.getByText(/^Item \d{2}$/)).toHaveCount(55)
  })

  test('importa .xlsx: lê a primeira planilha, mostra a prévia e grava como o CSV', async ({
    page,
  }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Lote xlsx')
    await page.locator('#campo-rotulo-0').fill('Estado')
    await page.locator('#campo-tipo-0').selectOption('enum')
    await page.locator('#campo-opcoes-0').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Lote xlsx', exact: true }).click()

    const buffer = readFileSync(join(process.cwd(), 'e2e/fixtures/lote-bom.xlsx'))
    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'lote-bom.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    })
    await expect(page.getByText('2 linhas lidas · 0 com erro')).toBeVisible()
    await page.getByRole('button', { name: 'Importar 2 itens', exact: true }).click()
    await expect(page.getByText('2 itens importados.')).toBeVisible()
    await expect(page.getByRole('row', { name: /Kind of Blue/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Dark Side/ })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na importação .xlsx').toEqual([])
  })

  test('exporta XLSX e reimporta em outra coleção com os mesmos itens (ADR-072)', async ({
    page,
  }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Origem xlsx')
    await page.locator('#campo-rotulo-0').fill('Estado')
    await page.locator('#campo-tipo-0').selectOption('enum')
    await page.locator('#campo-opcoes-0').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Origem xlsx', exact: true }).click()
    const add = async (title: string, state: string): Promise<void> => {
      await page.locator('#item-titulo').fill(title)
      await page.locator('#item-estado').selectOption(state)
      await page.getByRole('button', { name: 'Adicionar item' }).click()
      await expect(page.locator('#item-titulo')).toHaveValue('')
    }
    await add('Abbey Road', 'novo')
    await add('Kind of Blue', 'usado')

    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'XLSX', exact: true }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toBe('origem-xlsx.xlsx')
    const exported = readFileSync(await download.path())

    await page.locator('#colecao-nome').fill('Destino xlsx')
    await page.locator('#campo-rotulo-0').fill('Estado')
    await page.locator('#campo-tipo-0').selectOption('enum')
    await page.locator('#campo-opcoes-0').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Destino xlsx', exact: true }).click()
    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'origem-xlsx.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: exported,
    })
    await expect(page.getByText('2 linhas lidas · 0 com erro')).toBeVisible()
    await page.getByRole('button', { name: 'Importar 2 itens', exact: true }).click()
    await expect(page.getByText('2 itens importados.')).toBeVisible()
    await expect(page.getByRole('row', { name: /Abbey Road/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Kind of Blue/ })).toBeVisible()
  })

  test('importa .xlsx inválido: recusa com mensagem e não mostra prévia', async ({ page }) => {
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Lote inválido')
    await page.locator('#campo-rotulo-0').fill('Estado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Lote inválido', exact: true }).click()

    const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    // Texto qualquer: não é um pacote zip.
    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'texto.xlsx',
      mimeType: xlsxType,
      buffer: Buffer.from('isto não é uma planilha'),
    })
    await expect(page.getByText('Não foi possível ler este .xlsx.')).toBeVisible()
    // Contêiner OLE: é como o Excel guarda planilhas protegidas por senha (e .xls antigo).
    await page.locator('#colecao-arquivo').setInputFiles({
      name: 'protegido.xlsx',
      mimeType: xlsxType,
      buffer: Buffer.from(
        'd0cf11e0a1b11ae1000000000000000000000000000000000000000000000000',
        'hex',
      ),
    })
    await expect(page.getByText('Não foi possível ler este .xlsx.')).toBeVisible()
    await expect(page.getByRole('button', { name: /Importar \d+ itens?/ })).toHaveCount(0)
  })
})

const READER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

test.describe('Leitor de coleções (ADR-073)', () => {
  test('leitor baixa o anexo de um item, sem poder editar (ADR-076)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const email = uniqueEmail('leitor-anexo')
    await signUpAndEnter(page, email)
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Capas')
    await page.locator('#campo-rotulo-0').fill('Capa')
    await page.locator('#campo-tipo-0').selectOption('image')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Capas', exact: true }).click()
    await page.locator('#item-titulo').fill('Disco')
    const capa = page.getByRole('group', { name: 'Capa' })
    await capa
      .getByLabel('Escolher arquivo para Capa')
      .setInputFiles({ name: 'capa.png', mimeType: 'image/png', buffer: READER_PNG })
    await expect(capa.getByRole('button', { name: 'Ver capa.png', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByRole('row', { name: /Disco/ })).toBeVisible()

    await demoteOwnSpaceToViewer(email)
    await page.reload()
    await page.getByRole('button', { name: 'Capas', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Editar Disco' })).toHaveCount(0)

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Baixar capa.png' }).locator('visible=true').click()
    expect((await download).suggestedFilename()).toBe('capa.png')
  })

  test('leitor vê coleções e itens, mas não cria, edita nem importa (ADR-073)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const email = uniqueEmail('leitor')
    await signUpAndEnter(page, email)
    await page.goto('/colecoes')
    await page.locator('#colecao-nome').fill('Leitura')
    await page.locator('#campo-rotulo-0').fill('Estado')
    await page.locator('#campo-tipo-0').selectOption('enum')
    await page.locator('#campo-opcoes-0').fill('novo, usado')
    await page.getByRole('button', { name: 'Criar coleção' }).click()
    await expect(page.getByText('Coleção criada.')).toBeVisible()
    await page.getByRole('button', { name: 'Leitura', exact: true }).click()
    await page.locator('#item-titulo').fill('Abbey Road')
    await page.locator('#item-estado').selectOption('novo')
    await page.getByRole('button', { name: 'Adicionar item' }).click()
    await expect(page.getByRole('row', { name: /Abbey Road/ })).toBeVisible()

    await demoteOwnSpaceToViewer(email)
    await page.reload()
    await page.getByRole('button', { name: 'Leitura', exact: true }).click()

    await expect(page.getByRole('status').filter({ hasText: 'Você lê este espaço' })).toBeVisible()
    await expect(page.getByRole('row', { name: /Abbey Road/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'XLSX', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Criar coleção' })).toHaveCount(0)
    await expect(page.locator('#item-titulo')).toHaveCount(0)
    await expect(page.locator('#colecao-arquivo')).toHaveCount(0)
    await expect(page.locator('#foto-arquivo')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Editar Abbey Road' })).toHaveCount(0)

    await page.mouse.move(0, 0)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na visão de leitor').toEqual([])
  })
})
