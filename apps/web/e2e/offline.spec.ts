import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { acionarBotao as acionarJa, signUpAndEnter, TEST_PASSWORD, uniqueEmail } from './fixtures'

const EMULADORES = /:(8080|9099|5001|9199)\//
const faixa = (page: Page) => page.getByRole('complementary', { name: 'Conexão e envio' })

/**
 * Abre o app sem alcançar o servidor. A página em si vem do Vite, porque o service worker, que a
 * serve sem rede em produção, fica bloqueado nos testes.
 */
async function semServidor(page: Page): Promise<void> {
  await page.route(EMULADORES, (route) => route.abort('internetdisconnected'))
  await page.evaluate(() => localStorage.setItem('teste.sem-rede', '1'))
}

async function comServidor(page: Page): Promise<void> {
  await page.unroute(EMULADORES)
  await page.evaluate(() => localStorage.removeItem('teste.sem-rede'))
}

/** Enter em botão ainda desabilitado se perde: espera os dados chegarem. */
async function acionarBotao(alvo: Locator): Promise<void> {
  await expect(alvo).toBeEnabled({ timeout: 15_000 })
  await acionarJa(alvo)
}

/** A lista só mostra o título: abre a nota num estado recém-lido da conta. */
async function verNota(page: Page, texto: string): Promise<void> {
  await page.reload()
  await acionarBotao(page.getByRole('button', { name: 'Abrir nota Viagem' }))
  await expect(page.locator('#nota-corpo')).toHaveText(texto)
}

async function criarTarefa(page: Page, titulo: string): Promise<void> {
  await page.locator('#tarefa-titulo').fill(titulo)
  await acionarBotao(page.getByRole('button', { name: 'Adicionar tarefa', exact: true }))
  await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible()
}

async function entrar(page: Page, email: string): Promise<void> {
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/hoje$/)
}

test('Sem conexão: edita, reinicia, envia ao reconectar e o logout apaga tudo (LIFE-27)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', {
      get: () => localStorage.getItem('teste.sem-rede') !== '1',
    })
  })
  const email = uniqueEmail('offline')
  await signUpAndEnter(page, email)
  await page.goto('/configuracoes')
  await acionarBotao(page.getByRole('button', { name: 'Guardar cópia neste aparelho' }))
  await expect(page.getByText('Cópia neste aparelho: ligada')).toBeVisible()
  await page.goto('/tarefas')
  await criarTarefa(page, 'Comprar pão')

  // Reinício sem servidor: os dados vêm da cópia e a edição fica na fila.
  await semServidor(page)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Comprar pão', exact: true })).toBeVisible()
  await expect(faixa(page)).toContainText('Sem conexão.')
  await criarTarefa(page, 'Lavar o carro')
  await expect(faixa(page)).toContainText('1 alteração espera o envio.')
  // Edição de tarefa que já existia e tarefa que nasce e vai para a lixeira sem conexão.
  await page.getByLabel('Mover "Comprar pão"').selectOption({ label: 'Em andamento' })
  await criarTarefa(page, 'Engano')
  await acionarBotao(page.getByRole('button', { name: 'Enviar "Engano" para a lixeira' }))
  await expect(faixa(page)).toContainText('3 alterações esperam o envio.')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])

  // O que não entra na fila diz que precisa de internet.
  await page.goto('/habitos')
  await page.locator('#habito-nome').fill('Ler')
  await acionarBotao(page.getByRole('button', { name: 'Criar hábito' }))
  await expect(page.getByText('Sem conexão: esta ação precisa de internet.')).toBeVisible()

  // Reinício já com servidor: a fila é enviada e outro aparelho vê a tarefa.
  await comServidor(page)
  await page.goto('/tarefas')
  await expect(page.getByRole('heading', { name: 'Lavar o carro', exact: true })).toBeVisible()
  await expect(faixa(page)).toHaveCount(0)
  const outro = await (await browser.newContext()).newPage()
  await entrar(outro, email)
  await outro.goto('/tarefas')
  await expect(outro.getByRole('heading', { name: 'Lavar o carro', exact: true })).toBeVisible()
  await expect(
    outro
      .locator('section[aria-labelledby="coluna-doing"]')
      .getByRole('heading', { name: 'Comprar pão', exact: true }),
  ).toBeVisible()
  await outro.getByRole('tab', { name: /Lixeira/ }).click()
  await expect(outro.getByText('Engano', { exact: true })).toBeVisible()
  await outro.context().close()

  // Sair com alteração na fila avisa e apaga a fila e a cópia.
  await semServidor(page)
  await page.reload()
  await criarTarefa(page, 'Nunca enviada')
  await page.goto('/configuracoes')
  const avisos: string[] = []
  page.on('dialog', (dialog) => {
    avisos.push(dialog.message())
    void dialog.accept()
  })
  await acionarBotao(page.getByRole('button', { name: 'Sair da conta' }))
  await expect(page).toHaveURL(/\/entrar/)
  await expect(page.getByLabel('E-mail')).toBeVisible()
  expect(avisos[0]).toMatch(/Há 1 alteração/)
  // O app recarrega ao terminar a limpeza: a leitura pode cair no meio e precisa ser repetida.
  await expect(async () => {
    const restos = await page.evaluate(async () => ({
      bancos: (await indexedDB.databases()).filter((db) => db.name?.startsWith('firestore/'))
        .length,
      chaves: Object.keys(localStorage).filter((key) => /lifeos\.(fila|copia)/.test(key)),
    }))
    expect(restos).toEqual({ bancos: 0, chaves: [] })
  }).toPass({ timeout: 10_000 })
})

test('Sem conexão: conflito mostra as duas versões e a pessoa decide (LIFE-27)', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const email = uniqueEmail('conflito')
  await signUpAndEnter(page, email)
  await page.goto('/notas')
  await page.locator('#nota-titulo').fill('Viagem')
  await page.locator('#nota-corpo').fill('Levar casaco')
  await expect(page.getByTestId('nota-estado')).toHaveText(/ainda não enviadas|Salvando/)
  await acionarBotao(page.getByRole('button', { name: 'Salvar agora' }))
  await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

  const outro = await (await browser.newContext()).newPage()
  await entrar(outro, email)
  await outro.goto('/notas')
  await acionarBotao(outro.getByRole('button', { name: 'Abrir nota Viagem' }))
  await expect(outro.locator('#nota-corpo')).toHaveText('Levar casaco')

  const editar = async (alvo: Page, texto: string, estado: RegExp) => {
    await alvo.locator('#nota-corpo').fill(texto)
    // O rascunho deste texto existe quando o editor já o registrou; na fila, quando já foi salvo.
    await expect
      .poll(() => alvo.evaluate(() => Object.values(localStorage).join('\n')))
      .toContain(`"${texto}"`)
    await acionarBotao(alvo.getByRole('button', { name: 'Salvar agora' }))
    await expect(alvo.getByTestId('nota-estado')).toHaveText(estado)
  }

  // Duas edições seguidas sem conexão, enviadas sem conflito com a nota ainda aberta.
  await page.context().setOffline(true)
  await editar(page, 'Levar casaco e guarda-chuva', /Salvo neste aparelho/)
  await editar(page, 'Levar casaco e botas', /Salvo neste aparelho/)
  await page.context().setOffline(false)
  await expect(faixa(page)).toHaveCount(0, { timeout: 20_000 })
  await verNota(outro, 'Levar casaco e botas')
  await editar(page, 'Levar botas', /Salvo às/)

  // Agora a mesma nota muda nos dois lados.
  await verNota(outro, 'Levar botas')
  await page.context().setOffline(true)
  await editar(page, 'Levar chapéu', /Salvo neste aparelho/)
  await editar(outro, 'Levar biquíni', /Salvo às/)
  await page.context().setOffline(false)
  await expect(faixa(page)).toContainText('1 alteração sua não foi enviada', { timeout: 20_000 })
  await acionarBotao(faixa(page).getByRole('button', { name: 'Ver e decidir' }))
  await expect(faixa(page)).toContainText('Sua: Levar chapéu')
  await expect(faixa(page)).toContainText('Na conta: Levar biquíni')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])
  await acionarBotao(faixa(page).getByRole('button', { name: 'Usar a minha' }))
  await expect(faixa(page)).toHaveCount(0)
  await verNota(outro, 'Levar chapéu')
  await outro.context().close()
})
