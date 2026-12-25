import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { organizarHoje, signUpAndEnter, todayLisbon, uniqueEmail } from './fixtures'

test.describe('Fase 6: finanças pessoais', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('financas'))
    await page.goto('/financas')
  })

  test('receita e despesa entram no saldo; lixeira tira do resumo e restaura', async ({ page }) => {
    const summary = page.getByRole('region', { name: 'Resumo do mês' })
    const saldo = summary.locator('dl > div').filter({ hasText: 'Saldo' })

    await page.locator('#financas-tipo').selectOption('receita')
    await page.locator('#financas-valor').fill('1500,00')
    await page.locator('#financas-categoria').fill('Salário')
    await page.locator('#financas-descricao').fill('Freela')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toBeVisible()

    await page.locator('#financas-tipo').selectOption('despesa')
    await page.locator('#financas-valor').fill('250,50')
    await page.locator('#financas-categoria').fill('Moradia')
    await page.locator('#financas-descricao').fill('Aluguel')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toBeVisible()

    await expect(saldo.locator('dd', { hasText: /1\.249,50/ })).toBeVisible()
    await expect(summary.locator('dd', { hasText: /250,50/ })).toBeVisible()

    await page.getByRole('button', { name: 'Mover para lixeira: Aluguel' }).click()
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
    await page.locator('#financas-valor').fill('1,234')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Informe o valor, por exemplo 25,90.')).toBeVisible()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toHaveCount(0)
  })

  test('edita um lançamento: cancelar não grava, salvar atualiza o resumo', async ({ page }) => {
    const summary = page.getByRole('region', { name: 'Resumo do mês' })
    const despesas = summary.locator('dl > div').filter({ hasText: 'Despesas' })

    await page.locator('#financas-tipo').selectOption('despesa')
    await page.locator('#financas-valor').fill('250,50')
    await page.locator('#financas-categoria').fill('Moradia')
    await page.locator('#financas-descricao').fill('Aluguel')
    await page.getByRole('button', { name: 'Registrar lançamento' }).click()
    await expect(page.getByText('Lançamento registrado.', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Editar: Aluguel' }).click()
    await expect(page.locator('#financas-valor')).toHaveValue('250,50')
    await page.locator('#financas-valor').fill('300,00')
    await page.getByRole('button', { name: 'Cancelar edição' }).click()
    await expect(despesas.locator('dd', { hasText: /250,50/ })).toBeVisible()

    await page.getByRole('button', { name: 'Editar: Aluguel' }).click()
    await page.locator('#financas-valor').fill('300,00')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('Lançamento atualizado.', { exact: true })).toBeVisible()
    await expect(despesas.locator('dd', { hasText: /300,00/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Registrar lançamento' })).toBeVisible()
  })

  test('orçamento por categoria: gráficos, aviso perto e acima do limite e na central (LIFE-38)', async ({
    page,
  }) => {
    const orcamentos = page.getByRole('region', { name: /Orçamentos de/ })
    const resumo = page.getByRole('region', { name: 'Resumo do mês' })
    const salvarLimite = async (categoria: string, valor: string) => {
      await orcamentos.getByLabel('Categoria do orçamento').fill(categoria)
      await orcamentos.getByLabel(/Limite por mês \(/).fill(valor)
      await orcamentos.getByRole('button', { name: 'Salvar orçamento' }).click()
    }
    const gastar = async (categoria: string, valor: string) => {
      await page.locator('#financas-valor').fill(valor)
      await page.locator('#financas-categoria').fill(categoria)
      await page.locator('#financas-descricao').fill('Compra')
      await page.getByRole('button', { name: 'Registrar lançamento' }).click()
      await expect(page.locator('#financas-descricao')).toHaveValue('')
    }

    await expect(orcamentos.getByText('Nenhum orçamento ainda.')).toBeVisible()
    await salvarLimite('Alimentação', 'abc')
    await expect(orcamentos.getByRole('alert')).toContainText('Informe o limite por mês')
    await salvarLimite('Alimentação', '100')
    await expect(orcamentos.getByRole('status')).toHaveText('Orçamento de Alimentação salvo.')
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
    if (process.env.CAPTURA)
      await page.screenshot({
        path: `${process.env.CAPTURA}/l38-${test.info().project.name}.png`,
        fullPage: true,
      })

    await page.goto('/automacoes')
    const central = page.getByRole('region', { name: 'Central de avisos' })
    const aviso = central.getByRole('listitem').filter({ hasText: 'Alimentação' })
    await expect(aviso).toContainText('Passou do limite do mês (120%)')
    await expect(central).not.toContainText('120,00')
    await axe('/automacoes com aviso')
    await aviso.getByRole('link', { name: 'Abrir' }).click()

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
      await page.locator('#financas-tipo').selectOption(tipo)
      await page.locator('#financas-valor').fill(valor)
      await page.locator('#financas-categoria').fill(categoria)
      await page.locator('#financas-descricao').fill(descricao)
      await page.locator('#financas-data').fill(data)
      await page.getByRole('button', { name: 'Registrar lançamento' }).click()
      // O formulário só esvazia quando a gravação termina.
      await expect(page.locator('#financas-descricao')).toHaveValue('')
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

    await page.goto('/espacos')
    await page.getByLabel('Nome do espaço').fill('Casa dividida')
    await page.getByRole('button', { name: 'Criar espaço', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(/Espaço criado/, { timeout: 15_000 })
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
