import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  abrirColecao,
  abrirNovoItem,
  acaoDaColecao,
  accountDoc,
  acionarBotao,
  criarColecao,
  criarTarefa,
  EMULATOR_ADMIN,
  enviarFolha,
  fecharFolha,
  fecharTarefa,
  novaNota,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

/** Os formulários só liberam o botão depois que o espaço conecta. */
async function acionar(botao: Locator): Promise<void> {
  await expect(botao).toBeEnabled({ timeout: 15_000 })
  await acionarBotao(botao)
}

const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Buscar ou executar ação' })

async function buscar(page: Page, texto: string, tipo?: string): Promise<void> {
  await page.keyboard.press('Control+K')
  await dialogo(page).getByRole('combobox').fill(texto)
  if (tipo) await dialogo(page).getByRole('button', { name: tipo, exact: true }).click()
}

async function criarConteudo(page: Page): Promise<void> {
  await novaNota(page)
  await page.locator('#nota-titulo').fill('Zebra na nota')
  await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/, { timeout: 15_000 })

  await criarTarefa(page, 'Zebra na tarefa')

  await page.goto('/documentos')
  await acionar(page.getByRole('button', { name: 'Novo documento' }))
  await page.locator('#documento-titulo').fill('Zebra no documento')
  await acionar(page.getByRole('button', { name: 'Cadastrar documento' }))
  await expect(page.getByText('Documento cadastrado.')).toBeVisible()

  await page.goto('/colecoes')
  await criarColecao(page, 'Bichos', [['Foto', 'image']])
  await abrirColecao(page, 'Bichos')
  await abrirNovoItem(page)
  await page.locator('#item-titulo').fill('Zebra no item')
  await page
    .getByLabel('Escolher arquivo para Foto')
    .setInputFiles({ name: 'listras.png', mimeType: 'image/png', buffer: PNG })
  // O botão "Ver" só existe depois que o Storage confirmou o envio.
  await expect(page.getByRole('button', { name: 'Ver listras.png', exact: true })).toBeVisible({
    timeout: 15_000,
  })
  await enviarFolha(page, 'Adicionar item')
  await expect(page.getByRole('heading', { name: /Bichos: itens \(1\)/ })).toBeVisible()

  await acaoDaColecao(page, 'Bichos', 'Cadastrar por foto')
  // A coleção aberta é o destino; aqui o item fica avulso.
  await page
    .locator('#foto-arquivo')
    .setInputFiles({ name: 'avulsa.png', mimeType: 'image/png', buffer: PNG })
  await page.locator('#foto-titulo').fill('Girafa avulsa')
  await expect(page.locator('#foto-destino option:checked')).toHaveText('Bichos')
  await page.locator('#foto-destino').selectOption('')
  await enviarFolha(page, 'Salvar cadastro')
}

test('Busca: a paleta acha todo o conteúdo, filtra por tipo e abre o registro (LIFE-25)', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('busca'))
  await criarConteudo(page)

  // Pela página inicial, que não carrega coleções nem documentos: a paleta carrega sozinha.
  await page.goto('/hoje')
  await buscar(page, 'zebra')
  const opcoes = dialogo(page).getByRole('option')
  await expect(opcoes).toHaveCount(5)
  for (const texto of ['nota', 'tarefa', 'documento', 'item'])
    await expect(
      opcoes.filter({ hasText: new RegExp(`Zebra n[ao] ${texto}`) }).first(),
    ).toBeVisible()
  await expect(opcoes.filter({ hasText: 'listras.png' })).toHaveCount(1)
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])
  await dialogo(page).getByRole('button', { name: 'Documentos', exact: true }).click()
  await expect(opcoes).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/documentos$/)
  await expect(page.locator('#documento-titulo')).toHaveValue('Zebra no documento')
  // Com a folha aberta, o atalho não abre a busca por baixo dela (ADR-132).
  await page.keyboard.press('Control+K')
  await expect(dialogo(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await buscar(page, 'zebra', 'Notas')
  await expect(opcoes).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/notas\?nota=/)
  await expect(page.locator('#nota-titulo')).toHaveValue('Zebra na nota')

  await buscar(page, 'zebra', 'Tarefas')
  await expect(opcoes).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/tarefas$/)
  const detalhes = page.getByRole('dialog', { name: 'Detalhes da tarefa' })
  await expect(detalhes.getByLabel('Título', { exact: true })).toHaveValue('Zebra na tarefa')
  await fecharTarefa(page)
  await expect(page.getByRole('button', { name: 'Zebra na tarefa', exact: true })).toBeFocused()
  await expect(page.locator('[data-cartao]')).toBeInViewport()

  await buscar(page, 'listras', 'Arquivos')
  await expect(opcoes).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/colecoes\?colecao=[^&]+$/)
  await expect(page.locator('#item-titulo')).toHaveValue('Zebra no item')
  await expect(page.locator('#item-titulo')).toBeFocused()
  await fecharFolha(page, 'Cancelar')

  await buscar(page, 'girafa', 'Itens')
  await expect(opcoes).toHaveCount(1)
  await page.keyboard.press('Enter')
  const avulso = page.getByRole('listitem').filter({ hasText: 'Girafa avulsa' })
  await expect(avulso).toBeFocused()

  // "Roteiro" é palavra escondida de Viagens: o conteúdo com o termo vem antes do módulo.
  await criarTarefa(page, 'Conferir roteiro do mês')
  await expect(page.locator('[data-cartao]')).toHaveCount(2)
  await buscar(page, 'roteiro')
  await expect(opcoes.first()).toContainText('Conferir roteiro do mês')
  await expect(opcoes.last()).toContainText('Viagens')
  await page.keyboard.press('Escape')

  await buscar(page, 'nada com este nome')
  await expect(dialogo(page).getByRole('status')).toHaveText(/Nenhum resultado/)
})

test('Busca: outra conta e outro espaço não aparecem, e o endereço sozinho não abre (LIFE-25)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const email = uniqueEmail('busca-dona')
  await signUpAndEnter(page, email)
  await criarTarefa(page, 'Zebra secreta')
  const cartao = page.locator('[data-cartao]')
  await expect(cartao).toHaveCount(1)
  const id = await cartao.getAttribute('data-cartao')

  // Outro espaço da mesma pessoa.
  await page.goto('/espacos')
  await page.getByLabel('Nome do espaço').fill('Outro espaço')
  await acionar(page.getByRole('button', { name: 'Criar espaço', exact: true }))
  await expect(page.getByRole('status')).toHaveText(/Espaço criado/, { timeout: 15_000 })
  await buscar(page, 'zebra', 'Tarefas')
  await expect(dialogo(page).getByRole('status')).toHaveText(/Nenhum resultado/)

  // Quem perde o acesso ao espaço perde os resultados na hora, com a paleta aberta.
  await page.keyboard.press('Escape')
  await criarTarefa(page, 'Girafa do outro espaço')
  await expect(cartao).toHaveCount(1)
  await buscar(page, 'girafa', 'Tarefas')
  await expect(dialogo(page).getByRole('option')).toHaveCount(1)
  const vinculos = await accountDoc(page, email, 'memberships')
  const lista = (await (await page.request.get(vinculos, { headers: EMULATOR_ADMIN })).json()) as {
    documents: { name: string; fields: { role: unknown; workspaceId: { stringValue: string } } }[]
  }
  const ativo = await page.evaluate(() => JSON.stringify(Object.values(window.localStorage)))
  const outro = lista.documents.find((entry) =>
    ativo.includes(entry.fields.workspaceId.stringValue),
  )!
  await page.request.delete(`http://localhost:8080/v1/${outro.name}`, { headers: EMULATOR_ADMIN })
  await expect(dialogo(page).getByRole('option')).toHaveCount(0)
  await expect(dialogo(page).getByRole('status')).toHaveText(/Nenhum resultado/)

  // Outra conta, mesmo com o endereço exato.
  const contexto = await browser.newContext()
  const outra = await contexto.newPage()
  await signUpAndEnter(outra, uniqueEmail('busca-outra'))
  await buscar(outra, 'zebra', 'Tarefas')
  await expect(dialogo(outra).getByRole('status')).toHaveText(/Nenhum resultado/)
  await outra.goto(`/tarefas?tarefa=${id}`)
  await expect(outra.getByRole('alert')).toHaveText('Essa tarefa não está mais neste espaço.')
  await contexto.close()
})
