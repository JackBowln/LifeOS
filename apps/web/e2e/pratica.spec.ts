import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  criarItemDePratica,
  enviarFolha,
  novaMusica,
  responder,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

test.describe('Fase 5: prática de leitura e violão', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('pratica'))
    await page.goto('/pratica')
  })

  test('livro: páginas somam no progresso; violão: minutos entram no resumo', async ({ page }) => {
    // Sem formulário aberto; com um item, a sessão do dia fica na página (LIFE-103).
    await expect(page.locator('main form')).toHaveCount(0)
    await criarItemDePratica(page, 'leitura', 'Dom Casmurro', '200')
    await expect(page.locator('main form')).toHaveCount(1)

    await page.locator('#pratica-item').selectOption({ label: 'Dom Casmurro (Leitura)' })
    await page.locator('#pratica-minutos').fill('40')
    await page.locator('#pratica-paginas').fill('50')
    await page.getByRole('button', { name: 'Registrar sessão' }).click()
    await expect(page.getByText('Sessão registrada.')).toBeVisible()
    await expect(page.getByText('50 de 200 páginas (25%)')).toBeVisible()

    await criarItemDePratica(page, 'violao', 'Bossa em Sol')

    await page.locator('#pratica-item').selectOption({ label: 'Bossa em Sol (Violão)' })
    await page.locator('#pratica-minutos').fill('30')
    await page.getByRole('button', { name: 'Registrar sessão' }).click()
    await expect(page.getByText('Sessão registrada.')).toBeVisible()
    await expect(page.getByText('30 min em 1 sessão')).toBeVisible()
    await expect(page.getByRole('region', { name: /Resumo/ }).getByText('70')).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /pratica').toEqual([])
  })

  test('excluir uma sessão a tira do progresso; arquivar e reativar o item', async ({ page }) => {
    await criarItemDePratica(page, 'violao', 'Escala de Dó')

    await page.locator('#pratica-item').selectOption({ label: 'Escala de Dó (Violão)' })
    await page.locator('#pratica-minutos').fill('15')
    await page.getByRole('button', { name: 'Registrar sessão' }).click()
    await expect(page.getByText('15 min em 1 sessão')).toBeVisible()

    await page.getByRole('button', { name: /Excluir sessão de Escala de Dó/ }).click()
    await responder(page, 'Excluir sessão')
    await expect(page.getByText('Sessão de Escala de Dó excluída.')).toBeVisible()
    await expect(page.getByText('0 min em 0 sessões')).toBeVisible()

    await acaoDe(page, 'Escala de Dó', 'Arquivar')
    await expect(page.getByText('Escala de Dó foi arquivado.')).toBeVisible()
    await page.getByRole('button', { name: 'Arquivados' }).click()
    await expect(page.getByRole('button', { name: 'Reativar Escala de Dó' })).toBeVisible()
  })

  test('meta semanal, gráfico e música do repertório (LIFE-37)', async ({ page }) => {
    const violao = page.getByRole('group', { name: 'Violão', exact: true })
    const folhaDaMeta = (verbo: string) =>
      abrirFormulario(page, `${verbo} meta de Violão`, 'Meta de Violão')
    const campo = 'Meta por semana, em minutos'
    const semanas = violao.getByRole('list', { name: 'Minutos por semana' }).getByRole('listitem')
    // Sem meta nem minutos, uma frase no lugar de oito barras vazias.
    await expect(violao.getByText('Nenhum minuto nas últimas 8 semanas.')).toBeVisible()
    await expect(semanas).toHaveCount(0)
    await expect(violao.getByText('0 min nesta semana, sem meta definida.')).toBeVisible()
    let folha = await folhaDaMeta('Definir')
    await folha.getByLabel(campo).fill('0')
    await acionarBotao(folha.getByRole('button', { name: 'Salvar meta' }))
    await expect(folha.getByRole('alert')).toHaveText('Use pelo menos 1 minuto')
    await folha.getByLabel(campo).fill('60')
    await enviarFolha(page, 'Salvar meta')
    await expect(aviso(page)).toContainText('Meta salva.')
    await expect(semanas).toHaveCount(8)
    await expect(violao.getByText('0 de 60 min nesta semana: faltam 60 min.')).toBeVisible()

    // Sem música guardada, a tela diz onde guardar.
    folha = await abrirFormulario(page, 'Novo item')
    await folha.locator('#pratica-tipo').selectOption('violao')
    await folha.getByRole('link', { name: 'Música', exact: true }).click()
    await responder(page, 'Descartar')
    await novaMusica(page, 'Barco de papel')

    // Recarregar traz a meta da conta, e a música preenche o título.
    await page.goto('/pratica')
    await expect(violao.getByText('0 de 60 min nesta semana: faltam 60 min.')).toBeVisible()
    await abrirFormulario(page, 'Novo item')
    await page.locator('#pratica-tipo').selectOption('violao')
    await page.getByLabel('Música (opcional)').selectOption({ label: 'Barco de papel' })
    await expect(page.locator('#pratica-titulo')).toHaveValue('Barco de papel')
    await enviarFolha(page, 'Criar item')
    await expect(aviso(page)).toContainText('Item criado.')

    for (const [minutes, text] of [
      ['40', '40 de 60 min nesta semana: faltam 20 min.'],
      ['25', '65 de 60 min nesta semana: meta cumprida.'],
    ] as const) {
      await page.locator('#pratica-item').selectOption({ label: 'Barco de papel (Violão)' })
      await page.locator('#pratica-minutos').fill(minutes)
      await page.getByRole('button', { name: 'Registrar sessão' }).click()
      await expect(violao.getByText(text)).toBeVisible()
    }
    await expect(semanas.last()).toContainText('65 min, meta cumprida')
    // A leitura não conta o tempo do violão.
    await expect(
      page.getByRole('group', { name: 'Leitura', exact: true }).getByText('0 min nesta semana'),
    ).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'sem rolagem lateral',
    ).toBe(true)
    if (process.env['CAPTURA']) {
      await page.screenshot({
        path: `${process.env['CAPTURA']}/l37-${test.info().project.name}.png`,
        fullPage: true,
      })
    }

    // Vai à música; na lixeira, o vínculo fica visível e o tempo continua.
    await page.getByRole('link', { name: 'Abrir a música Barco de papel' }).click()
    await expect(page.getByRole('heading', { name: 'Barco de papel', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Lixeira' }).click()
    await expect(page).toHaveURL(/\/musica$/)
    await page.goto('/pratica')
    await expect(page.getByText('A música ligada está na lixeira.')).toBeVisible()
    await expect(page.getByText('65 min em 2 sessões')).toBeVisible()

    // Campo vazio remove a meta.
    folha = await folhaDaMeta('Mudar')
    await expect(folha.getByLabel(campo)).toHaveValue('60')
    await folha.getByLabel(campo).fill('')
    await enviarFolha(page, 'Salvar meta')
    await expect(violao.getByText('65 min nesta semana, sem meta definida.')).toBeVisible()
  })
})
