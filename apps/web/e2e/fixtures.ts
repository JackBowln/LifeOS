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

export async function uidOf(page: Page, email: string): Promise<string> {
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

/** Bloqueia a conta, como faria o dono do projeto no console do Firebase. */
export async function bloquearConta(page: Page, email: string): Promise<void> {
  const response = await page.request.post(`${AUTH_ADMIN}:update`, {
    headers: EMULATOR_ADMIN,
    data: { localId: await uidOf(page, email), disableUser: true },
  })
  expect(response.ok(), 'conta bloqueada no emulador').toBe(true)
}

/** Endereço REST de um documento da conta no emulador do Firestore. */
export async function accountDoc(page: Page, email: string, path: string): Promise<string> {
  const uid = await uidOf(page, email)
  return `http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents/users/${uid}/${path}`
}

/** Responde no lugar de uma função do backend. */
export async function mockFunction(
  page: Page,
  name: string,
  /** Recebe o que a tela enviou. */
  reply: (data: unknown) => Promise<unknown>,
) {
  await page.route(`**/${name}`, async (route) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST',
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const { data } = route.request().postDataJSON() as { data: unknown }
    await route.fulfill({ headers, json: { result: await reply(data) } })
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
  espera = 5_000,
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
  await expect(folha).toHaveCount(0, { timeout: espera })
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

/** Volta à lista de coleções, se houver uma aberta. */
async function listaDeColecoes(page: Page): Promise<void> {
  if (new URL(page.url()).pathname !== '/colecoes') await page.goto('/colecoes')
  if (new URL(page.url()).searchParams.has('colecao'))
    await acionarBotao(page.getByRole('button', { name: 'Todas as coleções' }))
  await expect(page.getByRole('heading', { name: /^Suas coleções/ })).toBeVisible()
}

/** Cria uma coleção pela folha (ADR-138). Cada campo é [nome, tipo, opções]. */
export async function criarColecao(
  page: Page,
  nome: string,
  campos: [rotulo: string, tipo?: string, opcoes?: string][] = [],
): Promise<void> {
  await listaDeColecoes(page)
  await acionarBotao(page.getByRole('button', { name: 'Nova coleção', exact: true }))
  const folha = page.getByRole('dialog', { name: 'Nova coleção' })
  await folha.locator('#colecao-nome').fill(nome)
  for (const [n, [rotulo, tipo, opcoes]] of campos.entries()) {
    if (n > 0) await acionarBotao(folha.getByRole('button', { name: 'Adicionar campo' }))
    await folha.locator(`#campo-rotulo-${n}`).fill(rotulo)
    if (tipo) await folha.locator(`#campo-tipo-${n}`).selectOption(tipo)
    if (opcoes) await folha.locator(`#campo-opcoes-${n}`).fill(opcoes)
  }
  await acionarBotao(folha.getByRole('button', { name: 'Criar coleção' }))
  await expect(folha).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('link', { name: nome, exact: true })).toBeVisible()
}

export async function abrirColecao(page: Page, nome: string): Promise<void> {
  await listaDeColecoes(page)
  await page.getByRole('main').getByRole('link', { name: nome, exact: true }).press('Enter')
  await expect(page.getByRole('heading', { name: new RegExp(`^${nome}: itens`) })).toBeVisible()
}

/** Abre a folha de item novo da coleção aberta. */
export async function abrirNovoItem(page: Page): Promise<Locator> {
  await acionarBotao(page.getByRole('button', { name: 'Novo item', exact: true }))
  const folha = page.getByRole('dialog', { name: 'Novo item' })
  await expect(folha).toBeVisible()
  return folha
}

/** Envia a folha aberta (Adicionar item, Salvar item, Salvar cadastro) e espera ela fechar. */
export async function enviarFolha(page: Page, botao: string): Promise<void> {
  await acionarBotao(page.getByRole('dialog').getByRole('button', { name: botao, exact: true }))
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

export async function fecharFolha(page: Page, botao = 'Fechar'): Promise<void> {
  await enviarFolha(page, botao)
}

/** Escolhe uma ação do menu "…" de um registro ou da tela: "Mais ações de Projetos". */
export async function acaoDe(page: Page, nome: string, acao: string): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: `Mais ações de ${nome}`, exact: true }))
  await page.getByRole('menuitem', { name: acao, exact: true }).press('Enter')
}

/** Abre a folha do cadastro por foto. */
export async function abrirFoto(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Cadastrar por foto', exact: true }))
  await expect(page.locator('#foto-arquivo')).toBeEnabled()
}

const ABAS_EM_MAIS = ['Pessoas', 'Acordos da casa', 'Acertos', 'Relatórios']

/** Abre uma aba da Casa, passando por "Mais" quando ela mora lá (LIFE-102). */
export async function abrirAbaDaCasa(page: Page, nome: string): Promise<void> {
  const aba = page.getByRole('tab', { name: nome, exact: true })
  if (ABAS_EM_MAIS.includes(nome) && !(await aba.isVisible()))
    await acionarBotao(page.getByRole('tab', { name: 'Mais', exact: true }))
  await acionarBotao(aba)
  await expect(aba).toHaveAttribute('aria-selected', 'true')
}

export async function abrirNovaCompra(page: Page): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: 'Nova compra', exact: true }))
  await expect(page.getByRole('heading', { name: 'Nova compra' })).toBeVisible()
}

/** Vai a uma etapa da compra; a tela recusa se a anterior tiver algo a corrigir. */
export async function irParaEtapa(page: Page, nome: string): Promise<void> {
  await acionarBotao(page.getByRole('button', { name: new RegExp(`^Etapa \\d: ${nome}$`) }))
  await expect(
    page.getByRole('heading', { name: new RegExp(`Etapa \\d de 4: ${nome}`) }),
  ).toBeVisible()
}

/** Revisa, com o valor de cada pessoa à vista, e registra. */
export async function registrarCompra(page: Page): Promise<void> {
  await irParaEtapa(page, 'Revisão')
  await expect(page.getByRole('region', { name: 'Quanto fica para cada um' })).toBeVisible()
  await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
}

/** Abre a folha de um formulário pelo botão da tela (LIFE-103). O título é o do botão, salvo exceção. */
export async function abrirFormulario(
  page: Page,
  botao: string,
  titulo: string | RegExp = botao,
): Promise<Locator> {
  const abrir = page.getByRole('button', { name: botao, exact: true })
  await expect(abrir).toBeEnabled({ timeout: 15_000 })
  await acionarBotao(abrir)
  const folha = page.getByRole('dialog', { name: titulo, exact: true })
  await expect(folha).toBeVisible()
  return folha
}

/** Data civil como as telas mostram: DD/MM/AAAA. */
export const dataBr = (data: string): string => data.split('-').reverse().join('/')

/** Cria um projeto pela folha, com os campos que o teste preencher. */
export async function criarProjeto(
  page: Page,
  nome: string,
  preencher: (folha: Locator) => Promise<void> = async () => {},
): Promise<void> {
  if (new URL(page.url()).pathname !== '/projetos') await page.goto('/projetos')
  const folha = await abrirFormulario(page, 'Novo projeto')
  await folha.locator('#projeto-titulo').fill(nome)
  await preencher(folha)
  await enviarFolha(page, 'Criar projeto')
  await expect(aviso(page)).toContainText('Projeto criado')
}

interface NovoLancamento {
  tipo?: 'despesa' | 'receita'
  valor: string
  categoria: string
  descricao: string
  data?: string
}

/** Registra um lançamento pela folha de Finanças e espera ela fechar. */
export async function registrarLancamento(page: Page, dados: NovoLancamento): Promise<void> {
  const folha = await abrirFormulario(page, 'Novo lançamento')
  if (dados.tipo) await folha.locator('#financas-tipo').selectOption(dados.tipo)
  await folha.locator('#financas-valor').fill(dados.valor)
  await folha.locator('#financas-categoria').fill(dados.categoria)
  await folha.locator('#financas-descricao').fill(dados.descricao)
  if (dados.data) await folha.locator('#financas-data').fill(dados.data)
  await enviarFolha(page, 'Registrar lançamento')
  await expect(aviso(page)).toContainText('Lançamento registrado.')
}

interface NovoHabito {
  tipo?: 'numeric' | 'duration'
  unidade?: string
  meta?: string
  rotina?: string
  lembrete?: string
}

/** Cria um hábito que vale todos os dias, para valer hoje qualquer que seja o dia do teste. */
export async function criarHabito(page: Page, nome: string, dados: NovoHabito = {}): Promise<void> {
  const folha = await abrirFormulario(page, 'Novo hábito')
  await folha.locator('#habito-nome').fill(nome)
  if (dados.tipo) await folha.locator('#habito-tipo').selectOption(dados.tipo)
  if (dados.unidade) await folha.locator('#habito-unidade').fill(dados.unidade)
  if (dados.meta) await folha.locator('#habito-meta').fill(dados.meta)
  for (const dia of ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'])
    await folha.getByRole('checkbox', { name: dia }).check()
  if (dados.rotina) await folha.locator('#habito-rotina').selectOption(dados.rotina)
  if (dados.lembrete) await folha.locator('#habito-lembrete').fill(dados.lembrete)
  await enviarFolha(page, 'Criar hábito')
  await expect(aviso(page)).toContainText('Hábito criado.')
  await expect(page.getByRole('button', { name: `Editar hábito ${nome}` })).toBeVisible()
}

/** Cria um livro ou estudo de violão pela folha de Prática. */
export async function criarItemDePratica(
  page: Page,
  tipo: 'leitura' | 'violao',
  titulo: string,
  paginas = '',
): Promise<void> {
  const folha = await abrirFormulario(page, 'Novo item')
  await folha.locator('#pratica-tipo').selectOption(tipo)
  if (paginas) await folha.locator('#pratica-total').fill(paginas)
  await folha.locator('#pratica-titulo').fill(titulo)
  await enviarFolha(page, 'Criar item')
  await expect(aviso(page)).toContainText('Item criado.')
}

interface NovaCandidatura {
  empresa: string
  vaga: string
  etapa?: string
  envio?: string
  curriculo?: string
}

/** Cria uma candidatura pela folha de Carreira. */
export async function criarCandidatura(page: Page, dados: NovaCandidatura): Promise<void> {
  const folha = await abrirFormulario(page, 'Nova candidatura')
  await folha.locator('#carreira-empresa').fill(dados.empresa)
  await folha.locator('#carreira-vaga').fill(dados.vaga)
  if (dados.etapa) await folha.locator('#carreira-etapa').selectOption(dados.etapa)
  if (dados.envio) await folha.locator('#carreira-envio').fill(dados.envio)
  if (dados.curriculo)
    await folha.locator('#carreira-curriculo').selectOption({ label: dados.curriculo })
  await enviarFolha(page, 'Criar candidatura')
  await expect(aviso(page)).toContainText('Candidatura criada.')
}

/** Cria um espaço compartilhado, que já fica ativo. */
export async function criarEspaco(page: Page, nome: string): Promise<void> {
  await page.goto('/espacos')
  const folha = await abrirFormulario(page, 'Novo espaço', 'Novo espaço compartilhado')
  await folha.getByLabel('Nome do espaço').fill(nome)
  await acionarBotao(folha.getByRole('button', { name: 'Criar espaço' }))
  // Com a suíte completa, o emulador responde mais devagar: 5 s não bastam às vezes.
  await expect(folha).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByRole('status')).toHaveText(/Espaço criado/)
}

/** Preenche a folha de convite, já aberta, e devolve o link. */
export async function enviarConvite(
  page: Page,
  email: string,
  papel?: 'editor' | 'viewer',
): Promise<string> {
  const folha = page.getByRole('dialog', { name: /^Convidar para/ })
  await folha.getByLabel('E-mail da pessoa').fill(email)
  if (papel) await folha.getByLabel('Papel').selectOption(papel)
  await acionarBotao(folha.getByRole('button', { name: 'Criar convite' }))
  await expect(folha).toHaveCount(0, { timeout: 15_000 })
  const link = page.getByLabel('Link do convite')
  await expect(link).toHaveValue(/\/convite\/[A-Za-z0-9_-]{43}$/)
  return link.inputValue()
}

/** Convida `outra` para o espaço ativo de `page` e aceita o convite com uma conta nova. */
export async function convidar(
  page: Page,
  outra: Page,
  papel: 'editor' | 'viewer',
): Promise<string> {
  const email = uniqueEmail('convidado')
  await page.goto('/espacos')
  await acionarBotao(page.getByRole('button', { name: 'Convidar alguém' }))
  const convite = await enviarConvite(page, email, papel)
  await signUpAndEnter(outra, email)
  await confirmEmail(outra, email)
  await outra.goto(convite)
  await outra.getByRole('button', { name: 'Já confirmei o e-mail' }).click()
  await expect(outra.getByRole('status').first()).toBeVisible({ timeout: 15_000 })
  return email
}
