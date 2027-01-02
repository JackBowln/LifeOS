import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  EMULATOR_ADMIN,
  abrirTarefa,
  acaoDaTarefa,
  acaoDe,
  acionarBotao,
  aviso,
  criarProjeto,
  criarTarefa,
  enviarFolha,
  fecharFolha,
  fecharTarefa,
  responder,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  usarTema,
  verColuna,
  dataBr,
} from './fixtures'

const cartaoDe = (page: Page, titulo: string) =>
  page.locator('article', { has: page.getByRole('heading', { name: titulo }) })

test.describe('Caixa de entrada, tarefas e lixeira', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('trabalho'))
  })

  test('Kanban: densidade e campos do cartão ficam salvos neste aparelho (ADR-078)', async ({
    page,
  }) => {
    await criarTarefa(page, 'Pagar conta', { prazo: todayLisbon() })
    await page.goto('/tarefas')
    const card = page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: 'Pagar conta' }) })
    await expect(card.getByText('Vence hoje')).toBeVisible()
    await expect(card).toHaveClass(/space-y-2/)

    await page.getByRole('button', { name: 'Exibir' }).click()
    await page.getByRole('checkbox', { name: 'Prazo' }).uncheck()
    await expect(card.getByText('Vence hoje')).toHaveCount(0)
    await page.getByLabel('Densidade dos cartões').selectOption('compact')
    await expect(card).toHaveClass(/space-y-1/)

    await page.reload()
    await page.getByRole('button', { name: 'Exibir' }).click()
    await expect(page.getByLabel('Densidade dos cartões')).toHaveValue('compact')
    await expect(page.getByRole('checkbox', { name: 'Prazo' })).not.toBeChecked()
    await expect(card.getByText('Vence hoje')).toHaveCount(0)
    await expect(card.getByRole('heading', { name: 'Pagar conta' })).toBeVisible()
  })

  test('captura, vira tarefa, muda de coluna e vai e volta da lixeira', async ({ page }) => {
    // Único: a conferência no emulador procura pelo texto em todas as contas.
    const texto = `Ligar para a escola ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    await page.goto('/caixa-de-entrada')
    await page.getByLabel('O que você quer guardar?').fill(texto)
    await page.getByRole('button', { name: 'Capturar', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Capturado/)

    await page.getByRole('button', { name: 'Virar tarefa', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/transformado em tarefa/)
    await expect(page.getByText('Pendentes (0)')).toBeVisible()

    // O item sai da caixa, mas o caminho dele continua à vista (LIFE-50).
    const tratados = page.getByRole('region', { name: 'Já tratados (1)' })
    await expect(tratados.getByText(/^Virou tarefa em .+, por você$/)).toBeVisible()
    await tratados.getByText('Histórico', { exact: true }).click()
    const versoes = tratados.getByRole('list', {
      name: `Versões anteriores de ${texto}`,
    })
    await expect(versoes.getByRole('listitem')).toHaveText([/^Capturado em .+, por você$/])
    await expect(versoes.getByRole('button')).toHaveCount(0)
    const gravadas = await page.request.post(
      'http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents:runQuery',
      {
        headers: EMULATOR_ADMIN,
        data: {
          structuredQuery: {
            from: [{ collectionId: 'history', allDescendants: true }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'text' },
                op: 'EQUAL',
                value: { stringValue: texto },
              },
            },
          },
        },
      },
    )
    expect(await gravadas.text()).toContain('/history/0')

    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: texto })).toBeVisible()

    await acaoDaTarefa(page, texto, 'Mover para Concluído')
    await expect(page.getByRole('status')).toHaveText(/Movida para "Concluído"/)
    await verColuna(page, 'Concluído')
    const done = page.locator('section[aria-labelledby="coluna-done"]')
    await expect(done.getByRole('heading', { name: texto })).toBeVisible()

    await acaoDaTarefa(page, texto, 'Enviar para a lixeira')
    await expect(aviso(page)).toContainText('enviada para a lixeira')
    await page.getByRole('tab', { name: /Lixeira \(1\)/ }).click()
    await expect(page.getByText(texto)).toBeVisible()

    await page.getByRole('button', { name: 'Restaurar', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/restaurada/)
    await page.getByRole('tab', { name: 'Kanban' }).click()
    await expect(done.getByRole('heading', { name: texto })).toBeVisible()
  })

  test('descrição: cria em Mais opções, conta caracteres e edita na folha (LIFE-1)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const first = `Levar documentos ${'e fotos '.repeat(40)}`
    await criarTarefa(page, 'Renovar passaporte', { descricao: first })
    // O cartão fica só com o essencial.
    await expect(page.getByText('Levar documentos')).toHaveCount(0)

    const folha = await abrirTarefa(page, 'Renovar passaporte')
    const field = folha.getByLabel('Descrição', { exact: true })
    await expect(field).toHaveValue(first)
    // No limite: título + descrição passam de 5000 e a chave de busca precisa caber nas regras.
    await field.fill('é'.repeat(5000))
    await expect(folha.getByText('5000 de 5000 caracteres')).toBeVisible()
    await folha.getByRole('button', { name: 'Salvar descrição' }).click()
    await expect(folha.getByRole('status')).toHaveText(/Descrição salva/)
    await field.fill('Agendar na conservatória')
    await folha.getByRole('button', { name: 'Salvar descrição' }).click()
    await expect(folha.getByRole('button', { name: 'Salvar descrição' })).toHaveCount(0)

    await page.reload()
    await page.getByRole('tab', { name: 'Lista' }).click()
    await abrirTarefa(page, 'Renovar passaporte')
    await expect(field).toHaveValue('Agendar na conservatória')
  })

  test('busca encontra tarefas sem diferenciar acento', async ({ page }) => {
    await criarTarefa(page, 'Renovação do passaporte')
    await criarTarefa(page, 'Comprar pão')
    await page.getByLabel('Buscar', { exact: true }).fill('renovacao')
    await expect(page.getByRole('heading', { name: 'Renovação do passaporte' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Comprar pão' })).toHaveCount(0)
  })

  test('tarefa repetida volta a "A fazer" com a próxima ocorrência ao concluir', async ({
    page,
  }) => {
    await criarTarefa(page, 'Pagar aluguel', { prazo: todayLisbon(), repete: 'month' })

    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    const card = page.locator('article', {
      has: page.getByRole('heading', { name: 'Pagar aluguel' }),
    })
    await expect(card.locator('span', { hasText: /^Todo mês$/ })).toBeVisible()

    await card.getByRole('button', { name: 'Concluir Pagar aluguel' }).click()
    await expect(page.getByRole('status')).toHaveText(
      /Concluída\. Próxima ocorrência em \d{2}\/\d{2}\/\d{4}\./,
    )
    await expect(todo.getByRole('heading', { name: 'Pagar aluguel' })).toBeVisible()
    const done = page.locator('section[aria-labelledby="coluna-done"]')
    await expect(done.getByRole('heading', { name: 'Pagar aluguel' })).toHaveCount(0)
  })

  test('projeto a partir de modelo cria as tarefas em "A fazer"', async ({ page }) => {
    await criarProjeto(page, 'Férias de julho', async (folha) => {
      await folha.locator('#projeto-modelo').selectOption('viagem')
    })
    await expect(aviso(page)).toContainText('Projeto criado com 5 tarefas')

    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Reservar hospedagem' })).toBeVisible()
    await expect(todo.getByText('Férias de julho')).toHaveCount(5)
  })

  test('histórico guarda a versão anterior e restaura uma delas', async ({ page }) => {
    await criarTarefa(page, 'Versão teste')
    await acaoDaTarefa(page, 'Versão teste', 'Mover para Em andamento')
    await expect(page.getByRole('status')).toHaveText(/Movida para "Em andamento"/)
    await verColuna(page, 'Em andamento')

    const folha = await abrirTarefa(page, 'Versão teste')
    await folha.getByText('Histórico', { exact: true }).click()
    await expect(folha.getByText(/^Versão 0 · Versão teste · A fazer/)).toBeVisible()
    await folha.getByRole('button', { name: 'Restaurar versão 0 de "Versão teste"' }).click()
    await expect(folha.getByRole('status')).toHaveText(/Versão 0 restaurada/)
    await expect(folha.getByLabel('Coluna')).toHaveValue('todo')
    await fecharTarefa(page)
    await verColuna(page, 'A fazer')

    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Versão teste' })).toBeVisible()
  })

  test('modelo próprio cria um projeto com as tarefas listadas', async ({ page }) => {
    await page.goto('/projetos')
    await acaoDe(page, 'Projetos', 'Meus modelos')
    await page.getByRole('button', { name: 'Novo modelo' }).click()
    await expect(page.locator('#modelo-nome')).toBeFocused()
    await page.locator('#modelo-nome').fill('Festa em casa')
    await page
      .locator('#modelo-tarefas')
      .fill('Convidar amigos\nComprar bebidas\nMontar a playlist')
    await page.getByRole('button', { name: 'Criar modelo', exact: true }).click()
    await expect(page.getByText('Festa em casa · 3 tarefas')).toBeVisible()
    await fecharFolha(page)

    await criarProjeto(page, 'Aniversário', async (folha) => {
      await folha.locator('#projeto-modelo').selectOption({ label: 'Festa em casa' })
      // Com modelo, os campos que não seriam gravados somem.
      await expect(folha.locator('#projeto-prazo')).toHaveCount(0)
    })
    await expect(aviso(page)).toContainText('Projeto criado com 3 tarefas')

    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Comprar bebidas' })).toBeVisible()
    await expect(todo.getByText('Aniversário')).toHaveCount(3)
  })

  test('histórico de projeto restaura o status anterior', async ({ page }) => {
    await criarProjeto(page, 'Reforma da cozinha')

    await page.getByLabel('Status de Reforma da cozinha').selectOption('active')
    await expect(aviso(page)).toContainText('Status do projeto atualizado')

    const card = page.locator('li', { has: page.getByLabel('Status de Reforma da cozinha') })
    await card.getByText('Histórico', { exact: true }).click()
    await expect(card.getByText('Versão 0 · Reforma da cozinha · Planejado')).toBeVisible()
    await card.getByRole('button', { name: 'Restaurar versão 0 de "Reforma da cozinha"' }).click()
    await expect(page.getByLabel('Status de Reforma da cozinha')).toHaveValue('planned')
  })

  test('projeto: abre pela lista, edita em folha e pergunta antes de descartar (LIFE-103)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/projetos')
    await expect(page.getByText('Nenhum projeto ainda.')).toBeVisible()
    await expect(page.locator('main form, main input')).toHaveCount(0)
    await criarProjeto(page, 'Horta')

    await acaoDe(page, 'Horta', 'Editar projeto')
    const folha = page.getByRole('dialog', { name: 'Editar projeto' })
    await expect(folha.locator('#projeto-titulo')).toHaveValue('Horta')
    // Sem nome, o erro aparece na folha, que continua aberta.
    await folha.locator('#projeto-titulo').fill('')
    await acionarBotao(folha.getByRole('button', { name: 'Salvar projeto' }))
    await expect(folha.getByRole('alert')).toBeVisible()
    await folha.locator('#projeto-titulo').fill('Horta da varanda')
    await folha.locator('#projeto-descricao').fill('Começar pelos temperos')
    await page.keyboard.press('Escape')
    await responder(page, 'Cancelar')
    await expect(folha.locator('#projeto-titulo')).toHaveValue('Horta da varanda')
    await enviarFolha(page, 'Salvar projeto')
    await expect(page.getByRole('heading', { name: 'Horta da varanda' })).toBeVisible()
    await expect(page.getByText('Começar pelos temperos')).toBeVisible()

    await acaoDe(page, 'Horta da varanda', 'Enviar para a lixeira')
    await expect(page.getByRole('heading', { name: 'Horta da varanda' })).toHaveCount(0)
    await aviso(page).getByRole('button', { name: 'Desfazer' }).click()
    await expect(page.getByRole('heading', { name: 'Horta da varanda' })).toBeVisible()
  })

  test('dependência bloqueia a conclusão até a tarefa anterior ser concluída', async ({ page }) => {
    await criarTarefa(page, 'Pagar o seguro')
    await criarTarefa(page, 'Juntar documentos')

    const blocked = page.locator('article', {
      has: page.getByRole('heading', { name: 'Pagar o seguro' }),
    })
    const folha = await abrirTarefa(page, 'Pagar o seguro')
    await folha.getByText('Dependências (0)').click()
    await folha.getByLabel('Juntar documentos').check()
    await expect(folha.getByRole('status')).toHaveText(/Dependências salvas/)
    await expect(folha.getByRole('button', { name: 'Concluir', exact: true })).toBeDisabled()
    await fecharTarefa(page)
    await expect(blocked.getByText('Bloqueada por: Juntar documentos')).toBeVisible()
    await expect(blocked.getByRole('button', { name: 'Concluir Pagar o seguro' })).toBeDisabled()

    const blocker = page.locator('article', {
      has: page.getByRole('heading', { name: 'Juntar documentos' }),
    })
    await blocker.getByRole('button', { name: 'Concluir Juntar documentos' }).click()
    await expect(page.getByRole('status')).toHaveText(/Tarefa concluída/)
    await expect(blocked.getByText(/Bloqueada por/)).toHaveCount(0)
    await expect(blocked.getByRole('button', { name: 'Concluir Pagar o seguro' })).toBeEnabled()
  })

  test('Hoje mostra prazos de hoje e atrasados com dados reais', async ({ page }) => {
    await criarTarefa(page, 'Pagar a conta', { prazo: todayLisbon() })
    await criarTarefa(page, 'Entregar relatório', { prazo: todayLisbon(-2) })

    await page.goto('/hoje')
    await expect(page.getByTestId('widget-hoje')).toHaveText('1')
    await expect(page.getByTestId('widget-atrasadas')).toHaveText('1')
    await expect(page.getByText('Entregar relatório')).toBeVisible()
  })

  test('projeto mostra progresso a partir das tarefas concluídas', async ({ page }) => {
    await criarProjeto(page, 'Carta de condução')

    await criarTarefa(page, 'Aula teórica 1', { projeto: 'Carta de condução' })
    await criarTarefa(page, 'Aula teórica 2', { projeto: 'Carta de condução' })
    await acaoDaTarefa(page, 'Aula teórica 1', 'Mover para Concluído')
    await expect(page.getByRole('status')).toHaveText(/Movida/)

    await page.goto('/projetos')
    const bar = page.getByRole('progressbar', { name: 'Progresso de Carta de condução' })
    await expect(bar).toHaveAttribute('aria-valuenow', '50')
    await expect(page.getByText('1 de 2 tarefas concluídas')).toBeVisible()
  })

  test('tabela de tarefas edita título, prioridade e prazo, e o Kanban mostra a mudança', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await criarTarefa(page, 'Comprar pão')
    await page.getByRole('tab', { name: 'Tabela' }).click()

    // O título abre a mesma folha; os outros campos se editam na linha.
    const folha = await abrirTarefa(page, 'Comprar pão')
    await folha.getByLabel('Título', { exact: true }).fill('Comprar leite')
    await folha.getByLabel('Título', { exact: true }).press('Tab')
    await expect(folha.getByRole('status')).toHaveText(/Título atualizado/)
    await fecharTarefa(page)

    await page.getByLabel('Prioridade de "Comprar leite"').selectOption('high')
    await expect(page.getByRole('status')).toHaveText(/Prioridade atualizada/)

    const due = page.getByLabel('Prazo de "Comprar leite"')
    await due.fill(todayLisbon(2))
    await due.press('Tab')
    await expect(page.getByRole('status')).toHaveText(/Prazo atualizado/)

    await page.getByRole('tab', { name: 'Kanban' }).click()
    const card = page.locator('article', {
      has: page.getByRole('heading', { name: 'Comprar leite' }),
    })
    await expect(card).toBeVisible()
    await expect(card.getByText('Alta')).toBeVisible()
    await expect(card.getByText(`Prazo ${dataBr(todayLisbon(2))}`)).toBeVisible()
  })

  test('visões de lista: Próximas, Atrasadas, Backlog e Lista recortam as mesmas tarefas', async ({
    page,
  }) => {
    // Transições de cor do botão de aba terminam antes do axe medir o contraste.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await criarTarefa(page, 'Sem data')
    await criarTarefa(page, 'Entrega hoje', { prazo: todayLisbon() })
    await criarTarefa(page, 'Vence em breve', { prazo: todayLisbon(3) })
    await criarTarefa(page, 'Atrasada de verdade', { prazo: todayLisbon(-2) })

    const list = page.getByRole('list', { name: 'Tarefas nesta visão' })
    const titles = () => list.getByRole('listitem').locator('[data-abrir]').allInnerTexts()

    await page.getByRole('tab', { name: 'Próximas (7 dias)' }).click()
    await expect(list.getByText('Entrega hoje', { exact: true })).toBeVisible()
    expect(await titles()).toEqual(['Entrega hoje', 'Vence em breve'])

    await page.getByRole('tab', { name: 'Atrasadas' }).click()
    expect(await titles()).toEqual(['Atrasada de verdade'])

    await page.getByRole('tab', { name: 'Backlog (sem prazo)' }).click()
    expect(await titles()).toEqual(['Sem data'])

    await page.getByRole('tab', { name: 'Lista' }).click()
    expect(await titles()).toEqual([
      'Atrasada de verdade',
      'Entrega hoje',
      'Vence em breve',
      'Sem data',
    ])
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na lista de tarefas').toEqual([])
  })

  test('projetos: lista e Kanban por status mostram o mesmo projeto e aceitam mudança de status', async ({
    page,
  }) => {
    // Transições de cor do botão de aba terminam antes do axe medir o contraste.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await criarProjeto(page, 'Reforma da sala')

    await page.getByRole('tab', { name: 'Kanban' }).click()
    const planned = page.locator('section[aria-labelledby="projeto-coluna-planned"]')
    await expect(planned.getByRole('heading', { name: 'Reforma da sala' })).toBeVisible()
    await planned.getByLabel('Status de Reforma da sala').selectOption('active')
    await expect(aviso(page)).toContainText('Status do projeto atualizado')

    const active = page.locator('section[aria-labelledby="projeto-coluna-active"]')
    await expect(active.getByRole('heading', { name: 'Reforma da sala' })).toBeVisible()
    await expect(planned.getByRole('heading', { name: 'Reforma da sala' })).toHaveCount(0)

    await page.getByRole('tab', { name: 'Lista' }).click()
    const row = page.getByRole('row', { name: /Reforma da sala/ })
    await expect(row.getByLabel('Status de Reforma da sala')).toHaveValue('active')
    await expect(row.getByText('Sem tarefas vinculadas')).toBeVisible()

    for (const view of ['Lista', 'Kanban']) {
      await page.getByRole('tab', { name: view }).click()
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations, `violações na visão ${view} de projetos`).toEqual([])
    }
  })

  test('linha do tempo mostra projetos com datas e lista os que não têm datas', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await criarProjeto(page, 'Viagem ao norte', async (folha) => {
      await folha.locator('#projeto-inicio').fill(todayLisbon(-3))
      await folha.locator('#projeto-prazo').fill(todayLisbon(10))
    })
    await criarProjeto(page, 'Ideia sem data')

    await page.getByRole('tab', { name: 'Linha do tempo' }).click()
    const timeline = page.getByRole('list', { name: 'Linha do tempo dos projetos' })
    await expect(timeline.getByText('Viagem ao norte', { exact: true })).toBeVisible()
    await expect(timeline.getByText('Ideia sem data', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Sem datas: Ideia sem data')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações na linha do tempo de projetos').toEqual([])
  })

  test.describe('em um fuso atrás de UTC', () => {
    test.use({ timezoneId: 'America/Los_Angeles' })

    test('as datas do projeto não mudam de dia (LIFE-77)', async ({ page }) => {
      await criarProjeto(page, 'Viagem ao norte', async (folha) => {
        await folha.locator('#projeto-inicio').fill('2026-03-01')
        await folha.locator('#projeto-prazo').fill('2027-01-01')
      })
      await expect(page.getByText('Início 01/03/2026 · Prazo 01/01/2027')).toBeVisible()
      await page.getByRole('tab', { name: 'Lista' }).click()
      await expect(page.getByRole('cell', { name: '01/01/2027' })).toBeVisible()
    })
  })

  test('filtro salvo guarda visão e busca, e continua disponível depois de recarregar', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await criarTarefa(page, 'Pagar conta de luz')
    await criarTarefa(page, 'Comprar pão')
    await page.locator('#busca-tarefas').fill('conta')
    await page.getByRole('tab', { name: 'Lista' }).click()
    await page.getByRole('button', { name: 'Exibir' }).click()
    await page.locator('#filtro-nome').fill('Contas')
    await page.getByRole('button', { name: 'Salvar filtro atual', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Filtro salvo/)

    await page.locator('#busca-tarefas').fill('')
    await page.getByRole('tab', { name: 'Kanban' }).click()
    await page.getByRole('button', { name: 'Aplicar filtro Contas' }).click()
    await expect(page.getByRole('tab', { name: 'Lista' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('#busca-tarefas')).toHaveValue('conta')
    const list = page.getByRole('list', { name: 'Tarefas nesta visão' })
    await expect(list.getByText('Pagar conta de luz', { exact: true })).toBeVisible()
    await expect(list.getByText('Comprar pão', { exact: true })).toHaveCount(0)

    await page.reload()
    await page.getByRole('button', { name: 'Exibir' }).click()
    await expect(page.getByRole('button', { name: 'Aplicar filtro Contas' })).toBeVisible()
  })

  test('acessibilidade (axe) nas telas de trabalho', async ({ page }) => {
    for (const path of ['/caixa-de-entrada', '/tarefas', '/projetos', '/hoje']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations, `violações em ${path}`).toEqual([])
    }
  })

  test('Kanban: colunas renomeadas, aviso acima do limite e ocultação sem perder tarefas', async ({
    page,
  }) => {
    await criarTarefa(page, 'Relatório mensal')
    await criarTarefa(page, 'Revisar contas')
    await page.goto('/tarefas')
    // Foco por teclado precisa aparecer: a classe de utilidade não pode apagar o contorno.
    const toggle = page.getByRole('button', { name: 'Exibir' })
    // Tab não alcança botões no WebKit com a configuração padrão do macOS: o foco vem por script,
    // depois de uma tecla, que já conta como uso do teclado.
    await page.keyboard.press('Shift+Tab')
    await toggle.focus()
    await expect(toggle).toBeFocused()
    expect(await toggle.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
    await toggle.click()

    await page.getByLabel('Nome de "Em andamento"').fill('Em curso')
    await page.getByLabel('Nome de "Em andamento"').press('Tab')
    await expect(page.locator('#coluna-doing')).toContainText('Em curso')

    await page.locator('#coluna-wip-doing').fill('1')
    await page.locator('#coluna-wip-doing').press('Tab')
    await acaoDaTarefa(page, 'Relatório mensal', 'Mover para Em andamento')
    await expect(page.locator('#coluna-doing')).toContainText('1 / 1')
    await acaoDaTarefa(page, 'Revisar contas', 'Mover para Em andamento')
    await verColuna(page, 'Em curso')
    await expect(page.getByText('Acima do limite de 1 em andamento')).toBeVisible()

    await acaoDaTarefa(page, 'Revisar contas', 'Mover para Aguardando')
    const row = page.getByRole('listitem').filter({ hasText: 'Nome de "Aguardando"' })
    await row.getByRole('checkbox', { name: 'Mostrar no quadro' }).uncheck()
    await expect(page.locator('#coluna-waiting')).toHaveCount(0)
    await expect(page.getByText('1 tarefa(s) em colunas ocultas, fora do quadro.')).toBeVisible()

    // No topo: com a página rolada, o axe mede um botão que passa por baixo do cabeçalho fixo.
    await page.evaluate(() => window.scrollTo(0, 0))
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações no painel de colunas').toEqual([])

    await page.reload()
    await expect(page.locator('#coluna-doing')).toContainText('Em curso')
    await expect(page.locator('#coluna-waiting')).toHaveCount(0)
  })

  test('Kanban: segurar mostra o cartão encolhido; arrastar levanta; soltar grava na coluna (ADR-079)', async ({
    page,
    isMobile,
  }) => {
    await criarTarefa(page, 'Pagar o seguro')
    await page.goto('/tarefas')
    const card = page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: 'Pagar o seguro' }) })
    const handle = page.getByRole('button', { name: 'Arrastar: Pagar o seguro' })
    const doing = page.locator('section[aria-labelledby="coluna-doing"]')

    await handle.scrollIntoViewIfNeeded()
    const from = await handle.boundingBox()
    if (!from) throw new Error('cartão sem área visível')
    const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await expect(card).toHaveAttribute('data-arrasto', 'segurando')

    await page.mouse.move(start.x + 2, start.y + 2, { steps: 2 })
    await expect(card).toHaveAttribute('data-arrasto', 'segurando')
    await page.mouse.move(start.x + 30, start.y + 10, { steps: 4 })
    await expect(card).toHaveAttribute('data-arrasto', 'levantado')

    // No celular a coluna de destino fica fora da tela; o soltar na coluna é coberto no desktop.
    if (isMobile) {
      await page.mouse.up()
      return
    }
    const to = await doing.boundingBox()
    if (!to) throw new Error('coluna sem área visível')
    await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 10 })
    await page.mouse.up()
    await expect(doing.getByRole('heading', { name: 'Pagar o seguro' })).toBeVisible()
  })

  test('Kanban: arrasta com mouse e com teclado, desfaz, e não conclui tarefa bloqueada', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'No celular há uma coluna por vez: mover é pelo menu (ADR-135).')
    await criarTarefa(page, 'Pagar o seguro')
    await criarTarefa(page, 'Juntar documentos')
    await criarTarefa(page, 'Renovar passaporte')
    await page.goto('/tarefas')

    const doing = page.locator('section[aria-labelledby="coluna-doing"]')
    const planned = page.locator('section[aria-labelledby="coluna-planned"]')

    // Mouse: o ponteiro escolhe a coluna pelo ponto da tela.
    await page.getByRole('button', { name: 'Arrastar: Pagar o seguro' }).dragTo(doing)
    await expect(doing.getByRole('heading', { name: 'Pagar o seguro' })).toBeVisible()

    // Teclado: Espaço pega, seta troca de coluna, Espaço solta.
    const handle = page.getByRole('button', { name: 'Arrastar: Juntar documentos' })
    await handle.focus()
    await page.keyboard.press(' ')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press(' ')
    await expect(planned.getByRole('heading', { name: 'Juntar documentos' })).toBeVisible()

    await page.getByRole('button', { name: 'Desfazer movimento' }).click()
    await expect(
      page.locator('section[aria-labelledby="coluna-todo"]').getByRole('heading', {
        name: 'Juntar documentos',
      }),
    ).toBeVisible()

    // Esc cancela o arraste pelo teclado sem gravar nada.
    await page.getByRole('button', { name: 'Arrastar: Renovar passaporte' }).focus()
    await page.keyboard.press(' ')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    await expect(
      page.locator('section[aria-labelledby="coluna-todo"]').getByRole('heading', {
        name: 'Renovar passaporte',
      }),
    ).toBeVisible()

    // Dependência aberta bloqueia também o arraste para "Concluído".
    const folha = await abrirTarefa(page, 'Pagar o seguro')
    await folha.getByText('Dependências (0)').click()
    await folha.getByLabel('Juntar documentos').check()
    await expect(folha.getByRole('status')).toHaveText(/Dependências salvas/)
    await fecharTarefa(page)
    await page
      .getByRole('button', { name: 'Arrastar: Pagar o seguro' })
      .dragTo(page.locator('section[aria-labelledby="coluna-done"]'))
    await expect(page.getByRole('alert')).toContainText('Conclua antes: Juntar documentos')
    await expect(doing.getByRole('heading', { name: 'Pagar o seguro' })).toBeVisible()
  })

  test('Kanban: capa, etiquetas e progresso ficam no cartão depois de recarregar (ADR-093)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await criarTarefa(page, 'Planejar viagem', { prazo: todayLisbon() })
    const card = cartaoDe(page, 'Planejar viagem')
    const folha = await abrirTarefa(page, 'Planejar viagem')
    const status = folha.getByRole('status')

    await folha.getByLabel('Escolher capa de Planejar viagem').setInputFiles({
      name: 'capa.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64',
      ),
    })
    await expect(status).toHaveText('Capa salva.')

    const labelName = folha.getByLabel('Nova etiqueta de "Planejar viagem"')
    await labelName.fill('Férias')
    await folha.getByLabel('Cor da nova etiqueta').selectOption('rose')
    await folha.getByRole('button', { name: 'Adicionar etiqueta' }).click()
    await expect(labelName).toHaveValue('')
    // Nome repetido é recusado e o texto continua no campo.
    await labelName.fill('férias')
    await folha.getByRole('button', { name: 'Adicionar etiqueta' }).click()
    await expect(folha.getByRole('alert')).toHaveText(
      'Esta tarefa já tem uma etiqueta com esse nome',
    )
    await labelName.fill('')

    await folha.getByLabel('Ou porcentagem').fill('40')
    await folha.getByLabel('Ou porcentagem').blur()
    await expect(status).toHaveText('Progresso atualizado.')
    for (const text of ['Comprar passagem', 'Reservar hotel']) {
      await folha.getByLabel('Novo passo de "Planejar viagem"').fill(text)
      await folha.getByRole('button', { name: 'Adicionar passo' }).click()
      await expect(folha.getByRole('checkbox', { name: text })).toBeVisible()
    }
    await folha.getByRole('checkbox', { name: 'Comprar passagem' }).click()
    await expect(folha.getByRole('checkbox', { name: 'Comprar passagem' })).toBeChecked()
    await fecharTarefa(page)

    const cover = card.getByRole('img', { name: 'Capa de Planejar viagem' })
    const chips = card.getByRole('list', { name: 'Etiquetas', exact: true })
    const bar = card.getByRole('progressbar', { name: 'Progresso de Planejar viagem' })
    // Editar a tarefa por outro caminho não apaga os campos do cartão.
    await acaoDaTarefa(page, 'Planejar viagem', 'Mover para Em andamento')
    await expect(page.getByRole('status')).toHaveText(/Movida para/)
    await page.reload()
    await expect(page.locator('[data-cartao]')).toHaveCount(1)
    await verColuna(page, 'Em andamento')
    await expect(cover).toBeVisible()
    await expect(chips.getByText('Férias')).toHaveClass(/text-hue-rose/)
    await expect(card.getByText('1 de 2')).toBeVisible()
    await expect(bar).toHaveAttribute('aria-valuenow', '50')
    // Sem campos nem seções para abrir.
    await expect(card.locator('input, select, textarea, details')).toHaveCount(0)

    // Repetida e concluída, volta com os passos desmarcados.
    await abrirTarefa(page, 'Planejar viagem')
    await folha.getByLabel('Repetir').selectOption('week')
    await expect(status).toHaveText('Alteração salva.')
    await folha.getByRole('button', { name: 'Concluir', exact: true }).click()
    await expect(status).toHaveText(/Próxima ocorrência em/)
    await expect(folha.getByRole('checkbox', { name: 'Comprar passagem' })).not.toBeChecked()
    await folha.getByRole('button', { name: 'Remover capa' }).click()
    await expect(status).toHaveText('Capa removida.')
    await fecharTarefa(page)
    await verColuna(page, 'A fazer')
    await expect(card.getByText('0 de 2')).toBeVisible()
    await expect(cover).toHaveCount(0)

    await page.getByRole('button', { name: 'Exibir' }).click()
    await page.getByRole('checkbox', { name: 'Etiquetas' }).uncheck()
    await expect(chips).toHaveCount(0)
  })

  test('Kanban: reordena por arraste, teclado e menu, desfaz e mantém ao recarregar (ADR-094)', async ({
    page,
  }) => {
    // Sem prioridade nem prazo, a ordem automática é a do título.
    for (const title of ['Tarefa A', 'Tarefa B', 'Tarefa C']) await criarTarefa(page, title)
    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    const titles = todo.locator('article').getByRole('heading')
    const status = page.getByRole('status')
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B', 'Tarefa C'])

    // Arraste: A para depois de B, com a prévia no destino.
    const handle = page.getByRole('button', { name: 'Arrastar: Tarefa A' })
    // A no alto da tela, para B ficar fora da faixa de baixo, que rola a página.
    await handle.evaluate((element) => {
      element.scrollIntoView({ block: 'start' })
      window.scrollBy(0, -110)
    })
    const from = (await handle.boundingBox())!
    await page.mouse.move(from.x + 5, from.y + 5)
    await page.mouse.down()
    await page.mouse.move(from.x + 20, from.y + 30, { steps: 4 })
    await expect(todo.locator('[data-previa]')).toHaveCount(0)
    const cardB = (await todo.locator('article').nth(1).boundingBox())!
    await page.mouse.move(cardB.x + 20, cardB.y + cardB.height * 0.6, { steps: 6 })
    await expect(todo.locator('[data-previa]')).toHaveText('Soltar aqui')
    await page.mouse.up()
    await expect(titles).toHaveText(['Tarefa B', 'Tarefa A', 'Tarefa C'])
    await expect(status).toHaveText('Ordem atualizada.')
    await expect(todo.locator('[data-previa]')).toHaveCount(0)

    await page.getByRole('button', { name: 'Desfazer movimento' }).click()
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B', 'Tarefa C'])
    await expect(status).toHaveText('Movimento desfeito.')

    // Teclado: C sobe um lugar, e o foco continua na alça dela.
    const handleC = page.getByRole('button', { name: 'Arrastar: Tarefa C' })
    await handleC.focus()
    await page.keyboard.press(' ')
    await page.keyboard.press('ArrowUp')
    await expect(todo.locator('[data-previa]')).toBeInViewport()
    await expect(page.getByText('Destino: A fazer, posição 2.')).toBeAttached()
    await page.keyboard.press(' ')
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa C', 'Tarefa B'])
    await expect(handleC).toBeFocused()

    // Menu.
    await acaoDaTarefa(page, 'Tarefa B', 'Levar ao topo')
    await expect(titles).toHaveText(['Tarefa B', 'Tarefa A', 'Tarefa C'])
    const menuB = page.getByRole('button', { name: 'Mais ações de Tarefa B' })
    await expect(menuB).toBeFocused()
    await menuB.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Descer' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Subir' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await acaoDaTarefa(page, 'Tarefa B', 'Descer')
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B', 'Tarefa C'])

    await page.reload()
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B', 'Tarefa C'])
  })

  test('Kanban: se a gravação falha, o cartão continua no lugar (ADR-094)', async ({ page }) => {
    for (const title of ['Tarefa A', 'Tarefa B']) await criarTarefa(page, title)
    await page.goto('/tarefas')
    const titles = page
      .locator('section[aria-labelledby="coluna-todo"] article')
      .getByRole('heading')
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B'])
    await page.route('**/documents:commit*', (route) => {
      return route.fulfill({
        status: 403,
        headers: {
          'access-control-allow-origin': new URL(page.url()).origin,
          'access-control-allow-credentials': 'true',
        },
        json: { error: { code: 403, status: 'PERMISSION_DENIED', message: 'negado' } },
      })
    })
    const handle = page.getByRole('button', { name: 'Arrastar: Tarefa A' })
    await handle.focus()
    await page.keyboard.press(' ')
    await page.keyboard.press('ArrowDown')
    const preview = page.locator('[data-previa]')
    await expect(preview).toHaveCSS('transition-duration', '0.15s')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(preview).toHaveCSS('transition-property', 'none')
    await page.keyboard.press(' ')
    await expect(page.getByRole('alert')).toHaveText('Não foi possível mover a tarefa agora.')
    await expect(page.locator('[data-previa]')).toHaveCount(0)
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B'])
    await expect(page.getByRole('button', { name: 'Desfazer movimento' })).toHaveCount(0)
  })

  test('Kanban: no celular, uma coluna por vez, com seletor, e o dedo reordena (LIFE-100)', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Uma coluna por vez e toque só existem no perfil de celular.')
    for (const title of ['Tarefa A', 'Tarefa B', 'Tarefa C']) await criarTarefa(page, title)
    const abas = page.getByRole('tablist', { name: 'Coluna à vista' }).getByRole('tab')
    await expect(abas).toHaveText([
      'A fazer (3)',
      'Planejado (0)',
      'Em andamento (0)',
      'Aguardando (0)',
      'Concluído (0)',
    ])
    await expect(page.locator('section[data-status]').filter({ visible: true })).toHaveCount(1)

    const handle = page.getByRole('button', { name: 'Arrastar: Tarefa A' })
    await handle.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const box = (await handle.boundingBox())!
    const alvo = (await cartaoDe(page, 'Tarefa B').boundingBox())!
    const touch = await page.context().newCDPSession(page)
    const point = (y: number) => ({ touchPoints: [{ x: box.x + 10, y }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', ...point(box.y + 10) })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point(box.y + 40) })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      ...point(alvo.y + alvo.height * 0.7),
    })
    await expect(page.locator('[data-previa]')).toHaveCount(1)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(
      page.locator('section[data-status="todo"] article').getByRole('heading'),
    ).toHaveText(['Tarefa B', 'Tarefa A', 'Tarefa C'])

    await acaoDaTarefa(page, 'Tarefa A', 'Mover para Em andamento')
    await expect(abas.nth(2)).toHaveText('Em andamento (1)')
    await expect(cartaoDe(page, 'Tarefa A')).toBeHidden()
    await abas.nth(2).click()
    await expect(cartaoDe(page, 'Tarefa A')).toBeVisible()
    // Criar pela coluna já escolhe a coluna.
    await page.getByRole('button', { name: 'Nova tarefa em Em andamento' }).click()
    await expect(page.locator('#tarefa-status')).toHaveValue('doing')
  })
})

/** O que passa da largura da tela, fora de áreas com rolagem própria. */
const foraDaTela = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => {
        const { right, width } = el.getBoundingClientRect()
        if (width <= 1 || right <= document.documentElement.clientWidth + 1) return false
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement)
          if (getComputedStyle(up).overflowX !== 'visible') return false
        return true
      })
      .map((el) => `${el.tagName} ${(el.textContent ?? '').trim().slice(0, 40)}`),
  )

test('Folhas de tarefa: acessíveis nos dois temas e dentro da tela em 360 px (LIFE-100)', async ({
  page,
}, info) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('folhas'))
  await criarTarefa(page, 'Pedir orçamento dos pneus e do alinhamento do carro', {
    prazo: todayLisbon(),
  })
  await criarTarefa(page, 'Comprar tinta', { coluna: 'doing' })
  const conferir = async (nome: string) => {
    for (const tema of ['light', 'dark'] as const) {
      await usarTema(page, tema)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(violations, `violações em ${nome}, ${tema}`).toEqual([])
      if (process.env.CAPTURA)
        await page.screenshot({
          path: `${process.env.CAPTURA}/l100-${nome}-${tema}-${info.project.name}.png`,
        })
    }
    const original = page.viewportSize()!
    await page.setViewportSize({ width: 360, height: 740 })
    // Com movimento reduzido, a largura nova só vale no quadro seguinte.
    await expect.poll(() => foraDaTela(page), `fora da tela em ${nome}`).toEqual([])
    await page.setViewportSize(original)
  }
  await verColuna(page, 'A fazer')
  await conferir('quadro')
  await page.getByRole('button', { name: 'Exibir' }).click()
  await conferir('exibir')
  await page.getByRole('button', { name: 'Exibir' }).click()
  await page.getByRole('button', { name: 'Nova tarefa', exact: true }).first().click()
  await expect(page.locator('#tarefa-titulo')).toBeFocused()
  await page.getByText('Mais opções').click()
  await conferir('nova')
  await page.keyboard.press('Escape')
  const folha = await abrirTarefa(page, 'Pedir orçamento dos pneus e do alinhamento do carro')
  // Consultar não pode abrir o teclado do celular.
  await expect(folha).toBeFocused()
  await conferir('detalhes')
  await page.keyboard.press('Escape')
  for (const visao of ['Lista', 'Tabela']) {
    await page.getByRole('tab', { name: visao, exact: true }).click()
    await conferir(visao.toLowerCase())
  }
})

test('Folha aberta: mudança de outra sessão avisa e não apaga o que foi digitado (LIFE-100)', async ({
  page,
  context,
}) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('sessoes'))
  await criarTarefa(page, 'Vistoria')
  const outra = await context.newPage()
  await outra.goto('/tarefas')
  await expect(outra.getByRole('heading', { name: 'Vistoria' })).toBeVisible()

  const folha = await abrirTarefa(page, 'Vistoria')
  const descricao = folha.getByLabel('Descrição', { exact: true })
  // Duas gravações seguidas da própria folha não são mudança de outro lugar.
  await folha.getByLabel('Título', { exact: true }).fill('Vistoria do carro')
  await folha.getByLabel('Título', { exact: true }).press('Tab')
  await folha.getByLabel('Prioridade').selectOption('high')
  await folha.getByLabel('Minutos estimados').fill('30')
  await folha.getByLabel('Minutos estimados').press('Tab')
  await expect(folha.getByRole('status')).toHaveText('Alteração salva.')
  await expect(page.getByText('mudou em outro lugar')).toHaveCount(0)
  await descricao.fill('Levar os documentos')

  const naOutra = await abrirTarefa(outra, 'Vistoria do carro')
  await expect(naOutra.getByLabel('Prioridade')).toHaveValue('high')
  await naOutra.getByLabel('Descrição', { exact: true }).fill('Só às 9h')
  await naOutra.getByRole('button', { name: 'Salvar descrição' }).click()
  await expect(naOutra.getByRole('status')).toHaveText('Descrição salva.')

  await expect(folha.getByText('Esta tarefa mudou em outro lugar agora.')).toBeVisible()
  await expect(folha.getByRole('alert')).toContainText('Só às 9h')
  await expect(descricao).toHaveValue('Levar os documentos')
  // Fechar pergunta; recusar mantém o texto. Salvar vale sobre a versão nova.
  await page.keyboard.press('Escape')
  await responder(page, 'Cancelar')
  await folha.getByRole('button', { name: 'Salvar descrição' }).click()
  await expect(folha.getByRole('alert')).toHaveCount(0)
  await expect(naOutra.getByLabel('Descrição', { exact: true })).toHaveValue('Levar os documentos')

  // Apagada na outra sessão: o texto fica para copiar e nada mais pode ser gravado.
  await descricao.fill('Levar os documentos e o seguro')
  await acaoNaFolha(outra, 'Enviar para a lixeira')
  await expect(folha.getByRole('alert')).toContainText('não está mais disponível')
  await expect(descricao).toHaveValue('Levar os documentos e o seguro')
  await expect(descricao).not.toBeEditable()
  await expect(folha.getByRole('button', { name: 'Salvar descrição' })).toHaveCount(0)
})

async function acaoNaFolha(page: Page, acao: string): Promise<void> {
  const folha = page.getByRole('dialog', { name: 'Detalhes da tarefa' })
  await folha.getByRole('button', { name: /^Mais ações de/ }).click()
  await page.getByRole('menuitem', { name: acao }).click()
  await expect(folha).toHaveCount(0)
}
