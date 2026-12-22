import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

async function createTask(
  page: Page,
  title: string,
  options: { due?: string; project?: string } = {},
) {
  await page.goto('/tarefas')
  await page.locator('#tarefa-titulo').fill(title)
  if (options.due) await page.locator('#tarefa-prazo').fill(options.due)
  if (options.project)
    await page.locator('#tarefa-projeto').selectOption({ label: options.project })
  await page.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(/Tarefa criada/)
}

test.describe('Caixa de entrada, tarefas e lixeira', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('trabalho'))
  })

  test('Kanban: densidade e campos do cartão ficam salvos neste aparelho (ADR-078)', async ({
    page,
  }) => {
    await createTask(page, 'Pagar conta', { due: todayLisbon() })
    await page.goto('/tarefas')
    const card = page
      .locator('article')
      .filter({ has: page.getByRole('heading', { name: 'Pagar conta' }) })
    await expect(card.getByText('Vence hoje')).toBeVisible()
    await expect(card).toHaveClass(/space-y-2/)

    await page.getByRole('checkbox', { name: 'Prazo' }).uncheck()
    await expect(card.getByText('Vence hoje')).toHaveCount(0)
    await page.getByLabel('Densidade dos cartões').selectOption('compact')
    await expect(card).toHaveClass(/space-y-1/)

    await page.reload()
    await expect(page.getByLabel('Densidade dos cartões')).toHaveValue('compact')
    await expect(page.getByRole('checkbox', { name: 'Prazo' })).not.toBeChecked()
    await expect(card.getByText('Vence hoje')).toHaveCount(0)
    await expect(card.getByRole('heading', { name: 'Pagar conta' })).toBeVisible()
  })

  test('captura, vira tarefa, muda de coluna e vai e volta da lixeira', async ({ page }) => {
    await page.goto('/caixa-de-entrada')
    await page.getByLabel('O que você quer guardar?').fill('Ligar para a escola')
    await page.getByRole('button', { name: 'Capturar', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Capturado/)

    await page.getByRole('button', { name: 'Virar tarefa', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/transformado em tarefa/)
    await expect(page.getByText('Pendentes (0)')).toBeVisible()

    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Ligar para a escola' })).toBeVisible()

    await page.getByLabel('Mover "Ligar para a escola"').selectOption('done')
    await expect(page.getByRole('status')).toHaveText(/Movida para "Concluído"/)
    const done = page.locator('section[aria-labelledby="coluna-done"]')
    await expect(done.getByRole('heading', { name: 'Ligar para a escola' })).toBeVisible()

    await page.getByRole('button', { name: 'Enviar "Ligar para a escola" para a lixeira' }).click()
    await expect(page.getByRole('status')).toHaveText(/enviada para a lixeira/)
    await page.getByRole('tab', { name: /Lixeira \(1\)/ }).click()
    await expect(page.getByText('Ligar para a escola')).toBeVisible()

    await page.getByRole('button', { name: 'Restaurar', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/restaurada/)
    await page.getByRole('tab', { name: 'Kanban' }).click()
    await expect(done.getByRole('heading', { name: 'Ligar para a escola' })).toBeVisible()
  })

  test('descrição: cria, conta caracteres, mostra uma linha no cartão e edita (LIFE-1)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/tarefas')
    await page.locator('#tarefa-titulo').fill('Renovar passaporte')
    const first = `Levar documentos ${'e fotos '.repeat(40)}`
    await page.locator('#tarefa-descricao').fill(first)
    await expect(page.getByText(`${first.length} de 5000 caracteres`)).toBeVisible()
    await page.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Tarefa criada/)
    await expect(page.locator('#tarefa-descricao')).toHaveValue('')

    const card = page.locator('article', {
      has: page.getByRole('heading', { name: 'Renovar passaporte' }),
    })
    const line = card.getByTestId('descricao-linha')
    await expect(line).toContainText('Levar documentos')
    const box = await line.evaluate((el) => ({
      cut: el.scrollWidth > el.clientWidth,
      lines: el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
    }))
    expect(box.cut).toBe(true)
    expect(Math.round(box.lines)).toBe(1)

    await card.getByText('Descrição', { exact: true }).click()
    const field = card.getByLabel('Descrição de "Renovar passaporte"')
    await expect(field).toHaveValue(first)
    // No limite: título + descrição passam de 5000 e a chave de busca precisa caber nas regras.
    await field.fill('é'.repeat(5000))
    await expect(card.getByText('5000 de 5000 caracteres')).toBeVisible()
    await card.getByRole('button', { name: 'Salvar descrição' }).click()
    await expect(page.getByRole('status')).toHaveText(/Descrição salva/)

    await field.fill('Agendar na conservatória')
    await card.getByRole('button', { name: 'Salvar descrição' }).click()
    await expect(line).toHaveText('Agendar na conservatória')
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações com a descrição aberta').toEqual([])

    await page.reload()
    await expect(line).toHaveText('Agendar na conservatória')
    await page.getByRole('tab', { name: 'Lista' }).click()
    await expect(
      page.getByRole('list', { name: 'Tarefas nesta visão' }).getByTestId('descricao-linha'),
    ).toHaveText('Agendar na conservatória')
  })

  test('busca encontra tarefas sem diferenciar acento', async ({ page }) => {
    await createTask(page, 'Renovação do passaporte')
    await createTask(page, 'Comprar pão')
    await page.getByLabel('Buscar', { exact: true }).fill('renovacao')
    await expect(page.getByRole('heading', { name: 'Renovação do passaporte' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Comprar pão' })).toHaveCount(0)
  })

  test('Hoje: oculta e reordena blocos, lembra a escolha ao recarregar e restaura o padrão', async ({
    page,
  }) => {
    const firstBlock = page.locator('[data-testid^="widget-"]').first()
    await page.goto('/hoje')
    await page.getByText('Personalizar o Hoje').click()
    await page.getByRole('checkbox', { name: 'Preferências ativas' }).uncheck()
    await expect(page.getByTestId('widget-preferencias')).toHaveCount(0)
    await page.getByRole('button', { name: 'Subir Para hoje' }).click()
    await expect(firstBlock).toHaveAttribute('data-testid', 'widget-hoje')
    await page
      .locator('li')
      .filter({ has: page.getByText('Para hoje', { exact: true }) })
      .getByRole('checkbox', { name: 'Largura dupla' })
      .check()
    await expect(page.getByTestId('bloco-hoje')).toHaveClass(/col-span-2/)

    await page.reload()
    await expect(page.getByTestId('widget-preferencias')).toHaveCount(0)
    await expect(firstBlock).toHaveAttribute('data-testid', 'widget-hoje')
    await expect(page.getByTestId('bloco-hoje')).toHaveClass(/col-span-2/)

    await page.getByText('Personalizar o Hoje').click()
    await page.getByRole('button', { name: 'Restaurar padrão' }).click()
    await expect(page.getByTestId('widget-preferencias')).toHaveCount(1)
    await expect(firstBlock).toHaveAttribute('data-testid', 'widget-atrasadas')
  })

  test('tarefa repetida volta a "A fazer" com a próxima ocorrência ao concluir', async ({
    page,
  }) => {
    await page.goto('/tarefas')
    await page.locator('#tarefa-titulo').fill('Pagar aluguel')
    await page.locator('#tarefa-prazo').fill(todayLisbon())
    await page.locator('#tarefa-repeticao').selectOption('month')
    await page.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Tarefa criada/)

    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    const card = page.locator('article', {
      has: page.getByRole('heading', { name: 'Pagar aluguel' }),
    })
    await expect(card.locator('span', { hasText: /^Todo mês$/ })).toBeVisible()

    await card.getByRole('button', { name: 'Concluir', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(
      /Concluída\. Próxima ocorrência em \d{2}\/\d{2}\/\d{4}\./,
    )
    await expect(todo.getByRole('heading', { name: 'Pagar aluguel' })).toBeVisible()
    const done = page.locator('section[aria-labelledby="coluna-done"]')
    await expect(done.getByRole('heading', { name: 'Pagar aluguel' })).toHaveCount(0)
  })

  test('projeto a partir de modelo cria as tarefas em "A fazer"', async ({ page }) => {
    await page.goto('/projetos')
    await page.locator('#projeto-titulo').fill('Férias de julho')
    await page.locator('#projeto-modelo').selectOption('viagem')
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado com 5 tarefas/)

    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Reservar hospedagem' })).toBeVisible()
    await expect(todo.getByText('Férias de julho')).toHaveCount(5)
  })

  test('histórico guarda a versão anterior e restaura uma delas', async ({ page }) => {
    await createTask(page, 'Versão teste')
    const card = page.locator('article', {
      has: page.getByRole('heading', { name: 'Versão teste' }),
    })
    await page.getByLabel('Mover "Versão teste"').selectOption('doing')
    await expect(page.getByRole('status')).toHaveText(/Movida para "Em andamento"/)

    await card.getByText('Histórico', { exact: true }).click()
    await expect(card.getByText('Versão 0')).toBeVisible()
    await expect(
      card
        .getByRole('list', { name: /Versões anteriores/ })
        .getByText('Versão teste', { exact: true }),
    ).toBeVisible()
    await card.getByRole('button', { name: 'Restaurar versão 0 de "Versão teste"' }).click()
    await expect(page.getByRole('status')).toHaveText(/Versão 0 restaurada/)

    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Versão teste' })).toBeVisible()
  })

  test('modelo próprio cria um projeto com as tarefas listadas', async ({ page }) => {
    await page.goto('/projetos')
    await page.locator('#modelo-nome').fill('Festa em casa')
    await page
      .locator('#modelo-tarefas')
      .fill('Convidar amigos\nComprar bebidas\nMontar a playlist')
    await page.getByRole('button', { name: 'Criar modelo', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Modelo criado/)
    await expect(page.getByText('Festa em casa · 3 tarefas')).toBeVisible()

    await page.locator('#projeto-titulo').fill('Aniversário')
    await page.locator('#projeto-modelo').selectOption({ label: 'Festa em casa' })
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado com 3 tarefas/)

    await page.goto('/tarefas')
    const todo = page.locator('section[aria-labelledby="coluna-todo"]')
    await expect(todo.getByRole('heading', { name: 'Comprar bebidas' })).toBeVisible()
    await expect(todo.getByText('Aniversário')).toHaveCount(3)
  })

  test('histórico de projeto restaura o status anterior', async ({ page }) => {
    await page.goto('/projetos')
    await page.getByLabel('Nome', { exact: true }).fill('Reforma da cozinha')
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado/)

    await page.getByLabel('Status de Reforma da cozinha').selectOption('active')
    await expect(page.getByRole('status')).toHaveText(/Status do projeto atualizado/)

    const card = page.locator('li', { has: page.getByLabel('Status de Reforma da cozinha') })
    await card.getByText('Histórico', { exact: true }).click()
    await expect(card.getByText('Versão 0 · Reforma da cozinha · Planejado')).toBeVisible()
    await card.getByRole('button', { name: 'Restaurar versão 0 de "Reforma da cozinha"' }).click()
    await expect(page.getByLabel('Status de Reforma da cozinha')).toHaveValue('planned')
  })

  test('dependência bloqueia a conclusão até a tarefa anterior ser concluída', async ({ page }) => {
    await createTask(page, 'Pagar o seguro')
    await createTask(page, 'Juntar documentos')

    const blocked = page.locator('article', {
      has: page.getByRole('heading', { name: 'Pagar o seguro' }),
    })
    await blocked.getByText('Dependências (0)').click()
    await blocked.getByLabel('Juntar documentos').check()
    await expect(page.getByRole('status')).toHaveText(/Dependências salvas/)
    await expect(blocked.getByText('Bloqueada por: Juntar documentos')).toBeVisible()
    await expect(blocked.getByRole('button', { name: 'Concluir', exact: true })).toBeDisabled()

    const blocker = page.locator('article', {
      has: page.getByRole('heading', { name: 'Juntar documentos' }),
    })
    await blocker.getByRole('button', { name: 'Concluir', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Tarefa concluída/)
    await expect(blocked.getByText(/Bloqueada por/)).toHaveCount(0)
    await expect(blocked.getByRole('button', { name: 'Concluir', exact: true })).toBeEnabled()
  })

  test('Hoje mostra prazos de hoje e atrasados com dados reais', async ({ page }) => {
    await createTask(page, 'Pagar a conta', { due: todayLisbon() })
    await createTask(page, 'Entregar relatório', { due: todayLisbon(-2) })

    await page.goto('/hoje')
    await expect(page.getByTestId('widget-hoje')).toHaveText('1')
    await expect(page.getByTestId('widget-atrasadas')).toHaveText('1')
    await expect(page.getByText('Entregar relatório')).toBeVisible()
  })

  test('projeto mostra progresso a partir das tarefas concluídas', async ({ page }) => {
    await page.goto('/projetos')
    await page.getByLabel('Nome', { exact: true }).fill('Carta de condução')
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado/)

    await createTask(page, 'Aula teórica 1', { project: 'Carta de condução' })
    await createTask(page, 'Aula teórica 2', { project: 'Carta de condução' })
    await page.getByLabel('Mover "Aula teórica 1"').selectOption('done')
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
    await createTask(page, 'Comprar pão')
    await page.getByRole('tab', { name: 'Tabela' }).click()

    const title = page.getByLabel('Título de "Comprar pão"')
    await title.fill('Comprar leite')
    await title.press('Tab')
    await expect(page.getByRole('status')).toHaveText(/Título atualizado/)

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
    await expect(card.getByText(`Prazo ${todayLisbon(2)}`)).toBeVisible()
  })

  test('visões de lista: Próximas, Atrasadas, Backlog e Lista recortam as mesmas tarefas', async ({
    page,
  }) => {
    // Transições de cor do botão de aba terminam antes do axe medir o contraste.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await createTask(page, 'Sem data')
    await createTask(page, 'Entrega hoje', { due: todayLisbon() })
    await createTask(page, 'Vence em breve', { due: todayLisbon(3) })
    await createTask(page, 'Atrasada de verdade', { due: todayLisbon(-2) })

    const list = page.getByRole('list', { name: 'Tarefas nesta visão' })
    const titles = () => list.getByRole('listitem').locator('p.font-medium').allTextContents()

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
    await page.goto('/projetos')
    await page.getByLabel('Nome', { exact: true }).fill('Reforma da sala')
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado/)

    await page.getByRole('tab', { name: 'Kanban' }).click()
    const planned = page.locator('section[aria-labelledby="projeto-coluna-planned"]')
    await expect(planned.getByRole('heading', { name: 'Reforma da sala' })).toBeVisible()
    await planned.getByLabel('Status de Reforma da sala').selectOption('active')
    await expect(page.getByRole('status')).toHaveText(/Status do projeto atualizado/)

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
    await page.goto('/projetos')
    await page.getByLabel('Nome', { exact: true }).fill('Viagem ao norte')
    await page.locator('#projeto-inicio').fill(todayLisbon(-3))
    await page.locator('#projeto-prazo').fill(todayLisbon(10))
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado/)

    await page.getByLabel('Nome', { exact: true }).fill('Ideia sem data')
    await page.getByRole('button', { name: 'Criar projeto', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Projeto criado/)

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

  test('filtro salvo guarda visão e busca, e continua disponível depois de recarregar', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await createTask(page, 'Pagar conta de luz')
    await createTask(page, 'Comprar pão')
    await page.locator('#busca-tarefas').fill('conta')
    await page.getByRole('tab', { name: 'Lista' }).click()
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
    await createTask(page, 'Relatório mensal')
    await createTask(page, 'Revisar contas')
    await page.goto('/tarefas')
    // Foco por teclado precisa aparecer: a classe de utilidade não pode apagar o contorno.
    const toggle = page.getByRole('button', { name: 'Colunas do quadro' })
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
    await page.getByLabel('Mover "Relatório mensal"').selectOption('doing')
    await page.getByLabel('Mover "Revisar contas"').selectOption('doing')
    await expect(page.getByText('Acima do limite de 1 em andamento')).toBeVisible()

    await page.getByLabel('Mover "Revisar contas"').selectOption('waiting')
    const row = page.getByRole('listitem').filter({ hasText: 'Nome de "Aguardando"' })
    await row.getByRole('checkbox', { name: 'Mostrar no quadro' }).uncheck()
    await expect(page.locator('#coluna-waiting')).toHaveCount(0)
    await expect(page.getByText('1 tarefa(s) em colunas ocultas, fora do quadro.')).toBeVisible()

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
    await createTask(page, 'Pagar o seguro')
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
  }) => {
    await createTask(page, 'Pagar o seguro')
    await createTask(page, 'Juntar documentos')
    await createTask(page, 'Renovar passaporte')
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
    const blocked = page.locator('article', {
      has: page.getByRole('heading', { name: 'Pagar o seguro' }),
    })
    await blocked.getByText('Dependências (0)').click()
    await blocked.getByLabel('Juntar documentos').check()
    await expect(page.getByRole('status')).toHaveText(/Dependências salvas/)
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
    await createTask(page, 'Planejar viagem', { due: todayLisbon() })
    await page.goto('/tarefas')
    const card = page.locator('article', {
      has: page.getByRole('heading', { name: 'Planejar viagem' }),
    })
    const status = page.getByRole('status')

    await card.getByText('Capa e etiquetas', { exact: true }).click()
    await card.getByLabel('Escolher capa de Planejar viagem').setInputFiles({
      name: 'capa.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64',
      ),
    })
    await expect(status).toHaveText('Capa salva.')
    const cover = card.getByRole('img', { name: 'Capa de Planejar viagem' })
    await expect(cover).toBeVisible()

    const labelName = card.getByLabel('Nova etiqueta de "Planejar viagem"')
    await labelName.fill('Férias')
    await card.getByLabel('Cor da nova etiqueta').selectOption('rose')
    await card.getByRole('button', { name: 'Adicionar etiqueta' }).click()
    const chips = card.getByRole('list', { name: 'Etiquetas', exact: true })
    await expect(chips.getByText('Férias')).toHaveClass(/text-hue-rose/)
    await expect(labelName).toHaveValue('')
    // Nome repetido é recusado e o texto continua no campo.
    await labelName.fill('férias')
    await card.getByRole('button', { name: 'Adicionar etiqueta' }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'Esta tarefa já tem uma etiqueta com esse nome',
    )

    await card.getByText('Progresso', { exact: true }).click()
    const bar = card.getByRole('progressbar', { name: 'Progresso de Planejar viagem' })
    await expect(bar).toHaveCount(0)
    await card.getByLabel('Ou porcentagem').fill('40')
    await card.getByLabel('Ou porcentagem').blur()
    await expect(card.getByText('40%')).toBeVisible()
    for (const text of ['Comprar passagem', 'Reservar hotel']) {
      await card.getByLabel('Novo passo de "Planejar viagem"').fill(text)
      await card.getByRole('button', { name: 'Adicionar passo' }).click()
      await expect(card.getByRole('checkbox', { name: text })).toBeVisible()
    }
    await card.getByRole('checkbox', { name: 'Comprar passagem' }).click()
    await expect(card.getByText('1 de 2')).toBeVisible()
    await expect(bar).toHaveAttribute('aria-valuenow', '50')

    // Editar a tarefa por outro caminho não apaga os campos do cartão.
    await card.getByLabel('Mover "Planejar viagem"').selectOption('doing')
    await expect(status).toHaveText(/Movida para/)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.reload()
      await expect(cover).toBeVisible()
      await expect(chips.getByText('Férias')).toBeVisible()
      await expect(card.getByText('1 de 2')).toBeVisible()
      await card.getByText('Capa e etiquetas', { exact: true }).click()
      await card.getByText('Progresso', { exact: true }).click()
      const add = card.getByRole('button', { name: 'Adicionar etiqueta' })
      const [button, frame] = [await add.boundingBox(), await card.boundingBox()]
      expect(button!.x + button!.width).toBeLessThanOrEqual(frame!.x + frame!.width)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
    }

    // Repetida e concluída, volta com os passos desmarcados.
    await card.getByText('Repetição', { exact: true }).click()
    await card.getByLabel('Repetição de "Planejar viagem"').selectOption('week')
    await expect(status).toHaveText('Repetição atualizada.')
    await card.getByRole('button', { name: 'Concluir' }).click()
    await expect(card.getByText('0 de 2')).toBeVisible()

    await page.getByRole('checkbox', { name: 'Etiquetas' }).uncheck()
    await expect(chips).toHaveCount(0)
    // O cartão mudou de coluna e voltou com os blocos fechados.
    await card.getByText('Capa e etiquetas', { exact: true }).click()
    await card.getByRole('button', { name: 'Remover capa' }).click()
    await expect(status).toHaveText('Capa removida.')
    await expect(cover).toHaveCount(0)
  })

  test('Kanban: reordena por arraste, teclado e menu, desfaz e mantém ao recarregar (ADR-094)', async ({
    page,
  }) => {
    // Sem prioridade nem prazo, a ordem automática é a do título.
    for (const title of ['Tarefa A', 'Tarefa B', 'Tarefa C']) await createTask(page, title)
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
    const menuB = page.getByLabel('Mover "Tarefa B"', { exact: true })
    await menuB.selectOption('top')
    await expect(titles).toHaveText(['Tarefa B', 'Tarefa A', 'Tarefa C'])
    await expect(menuB).toHaveValue('todo')
    await expect(menuB.locator('option[value="up"]')).toBeDisabled()
    await menuB.selectOption('down')
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B', 'Tarefa C'])

    await page.reload()
    await expect(titles).toHaveText(['Tarefa A', 'Tarefa B', 'Tarefa C'])
  })

  test('Kanban: se a gravação falha, o cartão continua no lugar (ADR-094)', async ({ page }) => {
    for (const title of ['Tarefa A', 'Tarefa B']) await createTask(page, title)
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

  test('Kanban: no celular, o dedo leva o cartão a outra coluna e a página rola (ADR-094)', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Colunas empilhadas e toque só existem no perfil de celular.')
    for (const title of ['Tarefa A', 'Tarefa B', 'Tarefa C']) await createTask(page, title)
    await page.goto('/tarefas')
    const handle = page.getByRole('button', { name: 'Arrastar: Tarefa A' })
    await handle.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const box = (await handle.boundingBox())!
    const touch = await page.context().newCDPSession(page)
    const point = (y: number) => ({ touchPoints: [{ x: box.x + 10, y }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', ...point(box.y + 10) })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point(box.y + 40) })
    const edge = page.viewportSize()!.height - 90
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', ...point(edge) })
    // O dedo fica parado na borda: a página rola até outra coluna passar por baixo dele.
    const elsewhere = page.locator('section[data-status]:not([data-status="todo"]) [data-previa]')
    await expect(elsewhere).toHaveCount(1)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByRole('status')).toHaveText(/Movida para/)
    await expect(
      page.locator('section[data-status="todo"]').getByRole('heading', { name: 'Tarefa A' }),
    ).toHaveCount(0)
  })
})
