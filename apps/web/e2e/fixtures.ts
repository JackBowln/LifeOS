import { expect, type Locator, type Page } from '@playwright/test'

/** Gera um e-mail único por teste, para que cada cenário tenha a própria conta no emulador. */
export function uniqueEmail(label: string): string {
  const random = Math.random().toString(36).slice(2, 8)
  return `${label}-${Date.now()}-${random}@example.test`
}

export const TEST_PASSWORD = 'senha-forte-123'

/** Preenche o formulário de criação de conta, sem navegar (preserva a query de retorno). */
export async function fillSignUpForm(page: Page, email: string): Promise<void> {
  await page.getByRole('button', { name: 'Criar uma conta', exact: true }).click()
  await page.getByLabel('Nome').fill('Pessoa de teste')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
}

/** Cria uma conta pela própria tela de entrada e termina em /hoje. */
export async function signUpAndEnter(page: Page, email: string): Promise<void> {
  await page.goto('/entrar')
  await fillSignUpForm(page, email)
  await expect(page).toHaveURL(/\/hoje$/)
}

/** Data civil de hoje, mais `offsetDays`, em Europe/Lisbon (fuso padrão do app). */
export function todayLisbon(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Lisbon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/**
 * Ativa um botão pelo teclado (foco e Enter), sem depender do ponto do clique. No celular do CI
 * (viewport 412 x 763) a barra inferior fixa e um texto de ajuda cobriam o botão de envio, e o
 * clique caía no elemento errado. ADR-082.
 */
export async function acionarBotao(alvo: Locator): Promise<void> {
  // Botão desabilitado engole o Enter sem avisar: acontece enquanto o espaço carrega.
  await expect(alvo).toBeEnabled()
  await alvo.focus()
  await alvo.press('Enter')
}

/** Responde ao diálogo de confirmação do app (ADR-132): pelo verbo do botão, ou por Cancelar. */
export async function responder(page: Page, botao: string): Promise<void> {
  const dialogo = page.getByRole('alertdialog')
  await dialogo.getByRole('button', { name: botao, exact: true }).click()
  await expect(dialogo).toHaveCount(0)
}

/** Aviso curto do app, com ou sem Desfazer (ADR-132). */
export const aviso = (page: Page): Locator => page.getByTestId('aviso')

/** Acesso de administrador aos emuladores: não passa pelas regras. Só existe em teste. */
export const EMULATOR_ADMIN = { authorization: 'Bearer owner' }

const AUTH_ADMIN =
  'http://localhost:9099/identitytoolkit.googleapis.com/v1/projects/demo-lifeos/accounts'

async function uidOf(page: Page, email: string): Promise<string> {
  const response = await page.request.post(`${AUTH_ADMIN}:lookup`, {
    headers: EMULATOR_ADMIN,
    data: { email: [email] },
  })
  return ((await response.json()) as { users: { localId: string }[] }).users[0]!.localId
}

/** Confirma o e-mail da conta, como faria o link recebido por ela. */
export async function confirmEmail(page: Page, email: string): Promise<void> {
  const response = await page.request.post(`${AUTH_ADMIN}:update`, {
    headers: EMULATOR_ADMIN,
    data: { localId: await uidOf(page, email), emailVerified: true },
  })
  expect(response.ok(), 'e-mail confirmado no emulador').toBe(true)
}

/** Endereço REST de um documento da conta no emulador do Firestore. */
export async function accountDoc(page: Page, email: string, path: string): Promise<string> {
  const uid = await uidOf(page, email)
  return `http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents/users/${uid}/${path}`
}

/** Responde no lugar de uma função do backend. */
export async function mockFunction(page: Page, name: string, reply: () => Promise<unknown>) {
  await page.route(`**/${name}`, async (route) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST',
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    await route.fulfill({ headers, json: { result: await reply() } })
  })
}

/** Troca o tema e espera as transições visíveis acabarem, para o axe medir a cor final. */
export async function usarTema(page: Page, colorScheme: 'light' | 'dark'): Promise<void> {
  await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
  await page.waitForFunction(
    (dark) =>
      document.documentElement.classList.contains('dark') === dark &&
      // No Firefox, transição dentro de um <details> fechado nunca termina: só conta o que se vê.
      document
        .getAnimations()
        .every(
          ({ playState, effect }) =>
            playState !== 'running' || !(effect as KeyframeEffect).target?.checkVisibility(),
        ),
    colorScheme === 'dark',
  )
}

/** Organiza os cartões do Hoje e salva com Concluído (ADR-134). */
export async function organizarHoje(page: Page, mudar: () => Promise<void>): Promise<void> {
  await page.getByRole('button', { name: 'Editar o Hoje' }).click()
  await mudar()
  await page.getByRole('button', { name: 'Concluído', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Editar o Hoje' })).toBeFocused()
}

interface NovaTarefa {
  prazo?: string
  projeto?: string
  coluna?: string
  estimativa?: number
  repete?: 'day' | 'week' | 'month'
  descricao?: string
}

/** Cria uma tarefa pela folha de Nova tarefa (ADR-135) e espera a folha fechar. */
export async function criarTarefa(
  page: Page,
  titulo: string,
  opcoes: NovaTarefa = {},
): Promise<void> {
  if (new URL(page.url()).pathname !== '/tarefas') await page.goto('/tarefas')
  await acionarBotao(page.getByRole('button', { name: 'Nova tarefa', exact: true }).first())
  const folha = page.getByRole('dialog', { name: 'Nova tarefa' })
  await folha.locator('#tarefa-titulo').fill(titulo)
  const { prazo, ...resto } = opcoes
  if (prazo) await folha.locator('#tarefa-prazo').fill(prazo)
  if (Object.keys(resto).length) await folha.getByText('Mais opções').click()
  if (resto.projeto) await folha.locator('#tarefa-projeto').selectOption({ label: resto.projeto })
  if (resto.coluna) await folha.locator('#tarefa-status').selectOption(resto.coluna)
  if (resto.estimativa) await folha.locator('#tarefa-estimativa').fill(String(resto.estimativa))
  if (resto.repete) await folha.locator('#tarefa-repeticao').selectOption(resto.repete)
  if (resto.descricao) await folha.locator('#tarefa-descricao').fill(resto.descricao)
  const adicionar = folha.getByRole('button', { name: 'Adicionar tarefa', exact: true })
  // O espaço demora um instante a ficar pronto em página recém-aberta.
  await expect(adicionar).toBeEnabled({ timeout: 15_000 })
  // O que foi digitado antes de o espaço carregar continua no campo.
  if (resto.estimativa)
    await expect(folha.locator('#tarefa-estimativa')).toHaveValue(String(resto.estimativa))
  await acionarBotao(adicionar)
  await expect(folha).toHaveCount(0)
  await expect(page.getByText('Tarefa criada.', { exact: true })).toBeVisible()
}

/** Abre a folha de detalhes tocando no título, no quadro ou na lista. */
export async function abrirTarefa(page: Page, titulo: string): Promise<Locator> {
  await page
    .locator('[data-cartao]')
    .getByRole('button', { name: titulo, exact: true })
    .press('Enter')
  const folha = page.getByRole('dialog', { name: 'Detalhes da tarefa' })
  await expect(folha).toBeVisible()
  return folha
}

export async function fecharTarefa(page: Page): Promise<void> {
  const folha = page.getByRole('dialog', { name: 'Detalhes da tarefa' })
  await acionarBotao(folha.getByRole('button', { name: 'Fechar', exact: true }))
  await expect(folha).toHaveCount(0)
}

/** Escolhe uma ação do menu "…" do cartão ou da linha. */
export async function acaoDaTarefa(page: Page, titulo: string, acao: string): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: `Mais ações de ${titulo}`, exact: true }))
  await page.getByRole('menuitem', { name: acao, exact: true }).press('Enter')
}

/** No celular o quadro mostra uma coluna por vez; no computador, todas já estão à vista. */
export async function verColuna(page: Page, nome: string): Promise<void> {
  const aba = page
    .getByRole('tablist', { name: 'Coluna à vista' })
    .getByRole('tab', { name: new RegExp(`^${nome} \\(`) })
  await expect(page.locator('section[data-status]').first()).toBeAttached()
  if (await aba.isVisible()) await aba.press('Enter')
}

/** Volta para a lista de notas, no celular; no computador ela já está ao lado. */
export async function verNotas(page: Page): Promise<void> {
  const voltar = page.getByRole('button', { name: 'Voltar para as notas' })
  const busca = page.locator('#notas-busca')
  await expect(voltar.or(busca).filter({ visible: true }).first()).toBeVisible()
  if (await voltar.isVisible()) await voltar.click()
  await expect(busca).toBeVisible()
}

/** Abre uma nota nova na tela de Notas. */
export async function novaNota(page: Page): Promise<void> {
  if (!/\/notas/.test(page.url())) await page.goto('/notas')
  await verNotas(page)
  await acionarBotao(page.getByRole('button', { name: 'Nova nota' }).first())
  await expect(page.locator('#nota-titulo')).toBeFocused()
  // O espaço demora um instante a ficar pronto em página recém-aberta.
  await expect(page.getByRole('button', { name: 'Salvar agora' })).toBeEnabled({ timeout: 15_000 })
}

export async function abrirNota(page: Page, nome: string): Promise<void> {
  await verNotas(page)
  await acionarBotao(page.getByRole('button', { name: `Abrir nota ${nome}`, exact: true }))
  await expect(page.locator('#nota-titulo')).toBeVisible()
}

/** Guarda uma música pela folha de Música e espera a página dela. */
export async function novaMusica(page: Page, titulo: string, artista = ''): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Nova música' }))
  const folha = page.getByRole('dialog', { name: 'Nova música' })
  await folha.getByLabel('Título').fill(titulo)
  await folha.getByLabel('Artista (opcional)').fill(artista)
  await acionarBotao(folha.getByRole('button', { name: 'Adicionar música' }))
  await expect(page.getByRole('heading', { name: titulo, level: 1 })).toBeVisible()
}
