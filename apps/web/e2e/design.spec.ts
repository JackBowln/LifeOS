import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { acionarBotao, signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

/** Folha pautada (ADR-091) nos demais módulos: nos dois temas, sem violação, sem seção em caixa e sem rolagem lateral. */
async function conferir(page: Page, tela: string): Promise<void> {
  // Do topo: rolada, a página deixa botões meio cobertos pelo cabeçalho fixo e o axe os acusa.
  await page.evaluate(() => window.scrollTo(0, 0))
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    // As cores mudam com transição: medir no meio dela acusa contraste que ninguém vê.
    await page.waitForFunction(
      (dark) =>
        document.documentElement.classList.contains('dark') === dark &&
        document.getAnimations().every((animation) => animation.playState !== 'running'),
      colorScheme === 'dark',
    )
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em ${tela}, tema ${colorScheme}`).toEqual([])
  }
  await expect(page.locator('main section.bg-card')).toHaveCount(0)
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sobra, `rolagem lateral em ${tela}`).toBeLessThanOrEqual(0)
}

/** O espaço demora um instante a ficar pronto; até lá os botões de gravar ficam desabilitados. */
async function acionar(alvo: Locator): Promise<void> {
  await expect(alvo).toBeEnabled({ timeout: 15_000 })
  await acionarBotao(alvo)
}

async function abrir(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(
    page.locator('main p').filter({ hasText: /^\s*(Carregando|Preparando)/ }),
  ).toHaveCount(0)
}

test.describe('Design comum a todos os módulos (LIFE-23)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('design'))
  })

  test('telas ainda vazias', async ({ page }) => {
    test.setTimeout(120_000)
    for (const path of [
      '/caixa-de-entrada',
      '/projetos',
      '/calendario',
      '/colecoes',
      '/carreira',
      '/habitos',
      '/pratica',
      '/foco',
      '/documentos',
      '/financas',
      '/casa',
      '/automacoes',
      '/espacos',
      '/configuracoes',
      '/estudos',
    ]) {
      await abrir(page, path)
      await conferir(page, path)
    }
  })

  test('caixa de entrada, projetos e calendário com dados', async ({ page }) => {
    test.setTimeout(90_000)
    await abrir(page, '/caixa-de-entrada')
    await page.getByLabel('O que você quer guardar?').fill('Ligar para a escola')
    await acionar(page.getByRole('button', { name: 'Capturar', exact: true }))
    await expect(page.getByRole('status')).toHaveText(/Capturado/)
    await conferir(page, 'caixa de entrada')

    await abrir(page, '/projetos')
    await page.locator('#projeto-titulo').fill('Férias de julho')
    await page.locator('#projeto-modelo').selectOption('viagem')
    await page.locator('#projeto-inicio').fill(todayLisbon(-3))
    await page.locator('#projeto-prazo').fill(todayLisbon(10))
    await acionar(page.getByRole('button', { name: 'Criar projeto', exact: true }))
    await expect(page.getByRole('status')).toHaveText(/Projeto criado/)
    const visoes = page.getByRole('tablist', { name: 'Visões de projetos' }).getByRole('tab')
    for (const nome of await visoes.allInnerTexts()) {
      await acionar(visoes.filter({ hasText: nome.trim() }))
      await conferir(page, `projetos (${nome.trim()})`)
    }

    await abrir(page, '/calendario')
    await page.locator('#dia-titulo').fill('Renovar passaporte')
    await acionar(page.getByRole('button', { name: 'Adicionar neste dia' }))
    await expect(page.getByText('Renovar passaporte')).toBeVisible()
    await conferir(page, 'calendário')
  })

  test('hábitos, prática, carreira e foco com dados', async ({ page }) => {
    test.setTimeout(90_000)
    await abrir(page, '/habitos')
    await page.locator('#habito-nome').fill('Ler')
    for (const dia of ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'])
      await page.getByRole('checkbox', { name: dia }).check()
    await acionar(page.getByRole('button', { name: 'Criar hábito' }))
    await expect(page.getByText('Hábito criado.')).toBeVisible()
    await acionar(page.getByRole('button', { name: /^Editar .*Ler/ }))
    await conferir(page, 'hábitos')

    await abrir(page, '/pratica')
    await page.locator('#pratica-titulo').fill('Dom Casmurro')
    await acionar(page.getByRole('button', { name: 'Criar item' }))
    await expect(page.getByText('Item criado.')).toBeVisible()
    await page.locator('#pratica-item').selectOption({ index: 1 })
    await page.locator('#pratica-minutos').fill('40')
    await acionar(page.getByRole('button', { name: 'Registrar sessão' }))
    await expect(page.getByText('Sessão registrada.')).toBeVisible()
    await conferir(page, 'prática')

    await abrir(page, '/carreira')
    await page.locator('#carreira-empresa').fill('Acme')
    await page.locator('#carreira-vaga').fill('Dev frontend')
    await page.locator('#carreira-etapa').selectOption('aplicada')
    await page.locator('#carreira-envio').fill(todayLisbon(-10))
    await acionar(page.getByRole('button', { name: 'Criar candidatura' }))
    await expect(page.getByText('Candidatura criada.')).toBeVisible()
    await conferir(page, 'carreira')

    await abrir(page, '/foco')
    await page.locator('#foco-assunto').fill('Relatório')
    await acionar(page.getByRole('button', { name: 'Iniciar foco' }))
    await expect(page.getByLabel('Tempo restante')).toBeVisible()
    await conferir(page, 'foco')
  })

  test('documentos, avisos, finanças, coleções e Casa com dados', async ({ page }) => {
    test.setTimeout(120_000)
    await abrir(page, '/documentos')
    await page.locator('#documento-titulo').fill('CNH')
    await page.locator('#documento-vencimento').fill(todayLisbon(-3))
    await acionar(page.getByRole('button', { name: 'Cadastrar documento' }))
    await expect(page.getByText('Documento cadastrado.')).toBeVisible()
    await conferir(page, 'documentos')

    await abrir(page, '/automacoes')
    await expect(page.getByRole('region', { name: /Documentos vencidos/ })).toBeVisible()
    await conferir(page, 'avisos')

    await abrir(page, '/financas')
    await page.locator('#financas-tipo').selectOption('despesa')
    await page.locator('#financas-valor').fill('1250,50')
    await page.locator('#financas-categoria').fill('Moradia')
    await page.locator('#financas-descricao').fill('Aluguel')
    await acionar(page.getByRole('button', { name: 'Registrar lançamento' }))
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toBeVisible()
    await conferir(page, 'finanças')

    await abrir(page, '/colecoes')
    await page.locator('#colecao-nome').fill('Livros')
    await acionar(page.getByRole('button', { name: 'Criar coleção' }))
    await acionar(page.getByRole('button', { name: 'Livros', exact: true }))
    await page.locator('#item-titulo').fill('Dom Casmurro')
    await acionar(page.getByRole('button', { name: 'Adicionar item' }))
    const visoes = page.getByRole('group', { name: 'Visão' }).getByRole('button')
    await expect(page.getByText('Dom Casmurro').first()).toBeVisible()
    for (const nome of await visoes.allInnerTexts()) {
      await acionar(visoes.filter({ hasText: nome.trim() }))
      await conferir(page, `coleções (${nome.trim()})`)
    }

    await abrir(page, '/casa')
    await page.locator('#casa-nova-pessoa').fill('Ana')
    await acionar(page.getByRole('button', { name: 'Adicionar pessoa' }))
    await expect(page.getByText('Ana foi adicionada.')).toBeVisible()
    const secoes = page.getByRole('tablist', { name: 'Seções' }).getByRole('tab')
    for (const nome of await secoes.allInnerTexts()) {
      await acionar(secoes.filter({ hasText: nome.trim() }))
      await conferir(page, `casa (${nome.trim()})`)
    }
  })
})
