import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  criarEspaco,
  enviarFolha,
  organizarHoje,
  registrarLancamento,
  responder,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

test.describe('Fase 6: finanças pessoais', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('financas'))
    await page.goto('/financas')
  })

  test('receita e despesa entram no saldo; lixeira tira do resumo e restaura', async ({ page }) => {
    const summary = page.getByRole('region', { name: 'Resumo do mês' })
    const saldo = summary.locator('dl > div').filter({ hasText: 'Saldo' })

    // Abre pelo resumo, sem formulário aberto (LIFE-103).
    await expect(summary).toBeVisible()
    await expect(page.locator('main form')).toHaveCount(0)
    await registrarLancamento(page, {
      tipo: 'receita',
      valor: '1500,00',
      categoria: 'Salário',
      descricao: 'Freela',
    })

    await registrarLancamento(page, {
      tipo: 'despesa',
      valor: '250,50',
      categoria: 'Moradia',
      descricao: 'Aluguel',
    })

    await expect(saldo.locator('dd', { hasText: /1\.249,50/ })).toBeVisible()
    await expect(summary.locator('dd', { hasText: /250,50/ })).toBeVisible()

    await acaoDe(page, 'Aluguel', 'Mover para lixeira')
    await expect(page.getByText('Aluguel movido para a lixeira.')).toBeVisible()
    await expect(saldo.locator('dd', { hasText: /1\.500,00/ })).toBeVisible()

    await page.locator('#financas-visao').selectOption('deleted')
    await page.getByRole('button', { name: 'Restaurar: Aluguel' }).click()
    await expect(page.getByText('Aluguel restaurado.')).toBeVisible()
    await expect(saldo.locator('dd', { hasText: /1\.249,50/ })).toBeVisible()

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations).toEqual([])
  })

  test('valor inválido não grava', async ({ page }) => {
    const folha = await abrirFormulario(page, 'Novo lançamento')
    await folha.locator('#financas-valor').fill('1,234')
    await acionarBotao(folha.getByRole('button', { name: 'Registrar lançamento' }))
    await expect(folha.getByRole('alert')).toHaveText('Informe o valor, por exemplo 25,90.')
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toHaveCount(0)
  })

  test('edita um lançamento: cancelar não grava, salvar atualiza o resumo', async ({ page }) => {
    const summary = page.getByRole('region', { name: 'Resumo do mês' })
    const despesas = summary.locator('dl > div').filter({ hasText: 'Despesas' })

    await registrarLancamento(page, {
      tipo: 'despesa',
      valor: '250,50',
      categoria: 'Moradia',
      descricao: 'Aluguel',
    })

    await page.getByRole('button', { name: 'Editar: Aluguel' }).click()
    await expect(page.locator('#financas-valor')).toHaveValue('250,50')
    await page.locator('#financas-valor').fill('300,00')
    await acionarBotao(page.getByRole('button', { name: 'Cancelar', exact: true }))
    await responder(page, 'Descartar')
    await expect(despesas.locator('dd', { hasText: /250,50/ })).toBeVisible()

    await page.getByRole('button', { name: 'Editar: Aluguel' }).click()
    await page.locator('#financas-valor').fill('300,00')
    await enviarFolha(page, 'Salvar alterações')
    await expect(aviso(page)).toContainText('Lançamento atualizado.')
    await expect(despesas.locator('dd', { hasText: /300,00/ })).toBeVisible()
  })

  test('orçamento por categoria: gráficos, aviso perto e acima do limite e na central (LIFE-38)', async ({
    page,
  }) => {
    const orcamentos = page.getByRole('region', { name: /Orçamentos de/ })
    const resumo = page.getByRole('region', { name: 'Resumo do mês' })
    const salvarLimite = async (categoria: string, valor: string) => {
      const folha = await abrirFormulario(page, 'Novo orçamento')
      await folha.getByLabel('Categoria do orçamento').fill(categoria)
      await folha.getByLabel(/Limite por mês \(/).fill(valor)
      await enviarFolha(page, 'Salvar orçamento')
    }
    const gastar = async (categoria: string, valor: string) => {
      await registrarLancamento(page, { valor, categoria, descricao: 'Compra' })
    }

    await expect(orcamentos.getByText('Nenhum orçamento ainda.')).toBeVisible()
    const folha = await abrirFormulario(page, 'Novo orçamento')
    await folha.getByLabel('Categoria do orçamento').fill('Alimentação')
    await folha.getByLabel(/Limite por mês \(/).fill('abc')
    await acionarBotao(folha.getByRole('button', { name: 'Salvar orçamento' }))
    await expect(folha.getByRole('alert')).toContainText('Informe o limite por mês')
    await folha.getByLabel(/Limite por mês \(/).fill('100')
    await enviarFolha(page, 'Salvar orçamento')
    await expect(aviso(page)).toContainText('Orçamento de Alimentação salvo.')
    await expect(orcamentos.getByText(/^Restam .*100,00/)).toBeVisible()

    await gastar('alimentacao', '85,00')
    await expect(orcamentos.getByText(/^Perto do limite: restam .*15,00/)).toBeVisible()
    await gastar('Alimentação', '35,00')
    await expect(orcamentos.getByText(/^Passou .*20,00.* do limite/)).toBeVisible()
    await gastar('Lazer', '10,00')
    // As duas grafias somam numa barra só, e o mês atual soma tudo.
    await expect(resumo.getByRole('listitem').filter({ hasText: /120,00/ })).toHaveCount(1)
    await expect(resumo.getByRole('listitem').filter({ hasText: /130,00/ })).toHaveCount(1)

    const axe = async (tela: string) => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations, tela).toEqual([])
    }
    await axe('/financas com gráficos')
    await acionarBotao(orcamentos.getByRole('button', { name: 'Editar orçamento de Alimentação' }))
    await expect(page.getByLabel(/Limite por mês \(/)).toHaveValue('100,00')
    await axe('folha de orçamento')
    await acionarBotao(page.getByRole('button', { name: 'Cancelar', exact: true }))
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/l38-${test.info().project.name}.png`,
        fullPage: true,
      })

    await page.goto('/automacoes')
    const central = page.getByRole('region', { name: 'Central de avisos' })
    const alerta = central.getByRole('listitem').filter({ hasText: 'Alimentação' })
    await expect(alerta).toContainText('Passou do limite do mês (120%)')
    await expect(central).not.toContainText('120,00')
    await axe('/automacoes com aviso')
    await alerta.getByRole('link', { name: 'Abrir' }).click()

    // Mesma categoria com outra grafia troca o limite; depois de removido, dá para criar de novo.
    await salvarLimite('ALIMENTACAO', '200')
    await expect(orcamentos.getByText(/^Restam .*80,00/)).toBeVisible()
    await expect(orcamentos.getByRole('listitem')).toHaveCount(1)
    await orcamentos.getByRole('button', { name: /^Remover orçamento de/ }).click()
    await expect(orcamentos.getByText('Nenhum orçamento ainda.')).toBeVisible()
    await salvarLimite('Alimentação', '300')
    await expect(orcamentos.getByText(/^Restam .*180,00/)).toBeVisible()
    await page.reload()
    await expect(orcamentos.getByText(/^Restam .*180,00/)).toBeVisible()
  })

  test('Hoje: despesas do mês, mascaradas em espaço compartilhado (LIFE-4)', async ({ page }) => {
    const [ano, mes] = todayLisbon().split('-').map(Number) as [number, number]
    const mesPassado = new Date(Date.UTC(ano, mes - 2, 15)).toISOString().slice(0, 10)
    const lancamentos = [
      ['despesa', '250,50', 'Moradia', 'Aluguel', todayLisbon()],
      ['despesa', '49,50', 'Mercado', 'Feira', todayLisbon()],
      ['receita', '1500,00', 'Salário', 'Freela', todayLisbon()],
      ['despesa', '999,00', 'Viagem', 'Passagem', mesPassado],
    ] as const
    for (const [tipo, valor, categoria, descricao, data] of lancamentos) {
      await registrarLancamento(page, { tipo, valor, categoria, descricao, data })
    }

    await page.goto('/hoje')
    const bloco = page.getByTestId('widget-despesas')
    const total = page.getByTestId('despesas-total')
    await expect(total).toContainText('300,00')
    await expect(bloco.getByRole('listitem')).toHaveText([/Moradia.*250,50/, /Mercado.*49,50/])
    await expect(bloco.getByRole('button', { name: 'Mostrar valores' })).toHaveCount(0)

    // Do Hoje para Finanças sem recarregar: o mês passado também precisa estar lá.
    await bloco.getByRole('link', { name: 'Abrir Finanças' }).click()
    await page.locator('#financas-mes').fill(mesPassado.slice(0, 7))
    await expect(page.getByRole('button', { name: 'Editar: Passagem' })).toBeVisible()

    await criarEspaco(page, 'Casa dividida')
    // Criar o espaço já o torna ativo.
    await page.goto('/hoje')
    await expect(total).toContainText('Valor oculto')
    await expect(bloco).not.toContainText(/300,00|250,50|Moradia/)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(results.violations, 'violações em /hoje com valores ocultos').toEqual([])

    await bloco.getByRole('button', { name: 'Mostrar valores' }).click()
    await expect(total).toContainText('300,00')
    await bloco.getByRole('button', { name: 'Ocultar valores' }).click()
    await expect(total).toContainText('Valor oculto')
    await bloco.getByRole('button', { name: 'Mostrar valores' }).click()
    await page.reload()
    await expect(total).toContainText('Valor oculto')

    await organizarHoje(page, () =>
      page.getByRole('button', { name: 'Mover Despesas do mês para antes' }).click(),
    )
    const ordem = () =>
      page
        .locator('[data-testid^="widget-"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))
    await expect
      .poll(async () => {
        const ids = await ordem()
        return ids.indexOf('widget-habitos') - ids.indexOf('widget-despesas')
      })
      .toBe(1)
    await organizarHoje(page, () =>
      page.getByRole('button', { name: 'Esconder Despesas do mês' }).click(),
    )
    await expect(bloco).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('widget-habitos')).toBeVisible()
    await expect(bloco).toHaveCount(0)
  })
})
