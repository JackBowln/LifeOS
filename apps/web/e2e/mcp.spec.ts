import AxeBuilder from '@axe-core/playwright'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, criarTarefa, responder, signUpAndEnter, uniqueEmail } from './fixtures'

/** A primeira chamada carrega a função no emulador, o que demora com a suíte em paralelo. */
const PRIMEIRA_CHAMADA = { timeout: 15_000 }

/** Cria um acesso pela tela e devolve o que a pessoa copiaria para o Claude. */
async function criarAcesso(page: Page, nome: string, permissoes: string[]) {
  await page.goto('/configuracoes?grupo=assistentes')
  // O Firebase guarda em segundos inteiros desde quando as sessões valem, e no empate o acesso cai.
  await page.waitForTimeout(1_100)
  await acionarBotao(page.getByRole('button', { name: 'Novo acesso' }))
  const folha = page.getByRole('dialog', { name: 'Novo acesso' })
  await folha.getByLabel('Nome do acesso').fill(nome)
  await folha.getByRole('group', { name: 'Espaços' }).getByRole('checkbox').first().check()
  for (const permissao of permissoes) await folha.getByLabel(permissao, { exact: true }).check()
  await acionarBotao(folha.getByRole('button', { name: 'Criar acesso', exact: true }))
  const token = page.getByLabel('Token', { exact: true })
  await expect(token).toHaveValue(/^[\w-]{43}$/, PRIMEIRA_CHAMADA)
  await expect(folha).toHaveCount(0)
  return {
    token: await token.inputValue(),
    url: await page.getByLabel('Endereço do servidor', { exact: true }).inputValue(),
  }
}

async function conectar({ url, token }: { url: string; token: string }): Promise<Client> {
  const client = new Client(
    { name: 'e2e', version: '1.0.0' },
    { versionNegotiation: { mode: 'auto' } },
  )
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  )
  return client
}

async function chamar(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args })
  return { erro: result.isError === true, texto: (result.content as { text: string }[])[0]!.text }
}

test('assistente lê e captura pelo MCP até o acesso ser revogado (LIFE-48)', async ({
  page,
  browser,
}) => {
  test.slow()
  await signUpAndEnter(page, uniqueEmail('mcp'))
  await criarTarefa(page, 'Renovar o passaporte')
  const acesso = await criarAcesso(page, 'Claude de teste', [
    'Ler tarefas',
    'Criar itens na caixa de entrada',
  ])
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])

  const client = await conectar(acesso)
  const { tools } = await client.listTools()
  expect(tools.map(({ name }) => name)).toEqual(['listar_espacos', 'buscar', 'ler', 'capturar'])
  const espacos = JSON.parse((await chamar(client, 'listar_espacos')).texto) as { id: string }[]
  const workspaceId = espacos[0]!.id
  const busca = await chamar(client, 'buscar', { workspaceId, kind: 'tasks', query: 'passaporte' })
  expect(busca.texto).toContain('Renovar o passaporte')
  const captura = { workspaceId, text: 'Ideia vinda do assistente' }
  expect((await chamar(client, 'capturar', captura)).erro).toBe(false)

  // Outra conta, com acesso próprio, não alcança este espaço.
  const outra = await (await browser.newContext()).newPage()
  await signUpAndEnter(outra, uniqueEmail('mcp-outra'))
  const alheio = await conectar(await criarAcesso(outra, 'Outra conta', ['Ler tarefas']))
  const negada = await chamar(alheio, 'buscar', { workspaceId, kind: 'tasks' })
  expect(negada).toEqual({ erro: true, texto: 'Espaço não encontrado.' })
  await outra.context().close()

  await page.goto('/caixa-de-entrada')
  await expect(page.getByText('Ideia vinda do assistente').first()).toBeVisible()

  await page.goto('/configuracoes?grupo=assistentes')
  await expect(page.getByLabel('Token', { exact: true })).toHaveCount(0)
  await acionarBotao(page.getByRole('button', { name: 'Revogar Claude de teste' }))
  await responder(page, 'Revogar acesso')
  await expect(page.getByRole('status')).toHaveText('Acesso revogado.', PRIMEIRA_CHAMADA)
  await expect(page.getByText('Nenhum acesso criado.')).toBeVisible()
  await expect(chamar(client, 'listar_espacos')).rejects.toThrow()
  await expect(conectar({ ...acesso, token: 'x'.repeat(43) })).rejects.toThrow()
})

test('encerrar as sessões da conta também derruba o assistente (LIFE-48)', async ({ page }) => {
  await signUpAndEnter(page, uniqueEmail('mcp-sessoes'))
  const acesso = await criarAcesso(page, 'Claude antigo', ['Ler notas'])
  const client = await conectar(acesso)
  expect((await chamar(client, 'listar_espacos')).erro).toBe(false)
  await page.goto('/configuracoes?grupo=conta')
  await acionarBotao(
    page.getByRole('button', { name: 'Encerrar sessões em todos os dispositivos' }),
  )
  await responder(page, 'Encerrar sessões')
  await expect(page).toHaveURL(/\/entrar/, PRIMEIRA_CHAMADA)
  await expect(chamar(client, 'listar_espacos')).rejects.toThrow()
})
