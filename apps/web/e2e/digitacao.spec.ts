import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  abrirFormulario,
  abrirTarefa,
  acionarBotao,
  criarTarefa,
  enviarFolha,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

/** Digita sem sair do campo, muda o registro em outra aba e confere que o texto ficou. */
async function digitarDuranteMudanca(
  campo: Locator,
  texto: string,
  mudar: () => Promise<void>,
  chegou: () => Promise<void>,
): Promise<void> {
  await campo.fill(texto)
  await mudar()
  await chegou()
  await expect(campo).toHaveValue(texto)
}

async function sairDe(campo: Locator, texto: string): Promise<void> {
  await campo.fill(texto)
  await campo.press('Tab')
}

test.describe('dados novos não apagam o que está sendo digitado (LIFE-109)', () => {
  let outra: Page
  test.beforeEach(async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('digitacao'))
    outra = await context.newPage()
  })

  test('porcentagem da tarefa, com gravação recusada', async ({ page }) => {
    await criarTarefa(page, 'Vistoria')
    await outra.goto('/tarefas')
    const folha = await abrirTarefa(page, 'Vistoria')
    const naOutra = await abrirTarefa(outra, 'Vistoria')
    const campo = folha.getByLabel('Ou porcentagem')
    await digitarDuranteMudanca(
      campo,
      '40',
      async () => {
        await naOutra.getByLabel('Prioridade').selectOption('high')
      },
      () => expect(folha.getByLabel('Prioridade')).toHaveValue('high'),
    )
    await campo.press('Tab')
    await expect(naOutra.getByLabel('Ou porcentagem')).toHaveValue('40')

    await sairDe(campo, '250')
    await expect(folha.getByRole('alert')).toBeVisible()
    await expect(campo).toHaveValue('40')
  })

  test('nome e limite das colunas do quadro', async ({ page }) => {
    await page.goto('/tarefas')
    await acionarBotao(page.getByRole('button', { name: 'Exibir' }))
    const nome = page.getByLabel('Nome de "Em andamento"')
    const limite = page.locator('#coluna-wip-doing')
    const linha = page.getByRole('listitem').filter({ hasText: 'Nome de "Aguardando"' })
    const mostrar = linha.getByRole('checkbox', { name: 'Mostrar no quadro' })
    // As preferências chegam da conta uma vez, ao entrar, e isso não dá para atrasar aqui. O clique por
    // script muda as colunas do mesmo jeito, sem tirar o foco do campo.
    const mudarColunas = () => mostrar.evaluate((caixa: HTMLInputElement) => caixa.click())
    await digitarDuranteMudanca(nome, 'Em curso', mudarColunas, () =>
      expect(page.locator('#coluna-waiting')).toHaveCount(0),
    )
    await nome.press('Tab')
    await expect(page.locator('#coluna-doing')).toContainText('Em curso')
    await digitarDuranteMudanca(limite, '3', mudarColunas, () =>
      expect(page.locator('#coluna-waiting')).toHaveCount(1),
    )
    await limite.press('Tab')
    await expect(page.locator('#coluna-doing')).toContainText('0 / 3')
    // Zero não é aceito: o campo mostra o que foi gravado.
    await sairDe(limite, '0')
    await expect(limite).toHaveValue('1')
  })

  test('nome do mapa mental', async ({ page }) => {
    await page.goto('/mapas-mentais')
    const folha = await abrirFormulario(page, 'Novo mapa')
    await folha.getByLabel('Nome do novo mapa').fill('Reforma')
    await enviarFolha(page, 'Criar mapa')
    await expect(page).toHaveURL(/mapa=/)
    await outra.goto(page.url())
    const nome = page.getByLabel('Nome do mapa')
    await digitarDuranteMudanca(
      nome,
      'Reforma da casa',
      async () => {
        await outra.getByLabel('Nova ideia', { exact: true }).fill('Cozinha')
        await outra.getByLabel('Nova ideia', { exact: true }).press('Enter')
      },
      () =>
        expect(
          page
            .getByRole('group', { name: 'Desenho do mapa' })
            .getByRole('button', { name: 'Cozinha', exact: true }),
        ).toBeVisible(),
    )
    await nome.press('Tab')
    await expect(outra.getByRole('heading', { name: 'Reforma da casa' })).toBeVisible()
    // Nome vazio não é gravado.
    await sairDe(nome, '  ')
    await expect(nome).toHaveValue('Reforma da casa')
  })
})
