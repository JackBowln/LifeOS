import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { criarTarefa, novaNota, signUpAndEnter, uniqueEmail } from './fixtures'

test.describe('Shell e navegação', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('shell'))
  })

  test('abre em Hoje com saudação em PT-BR', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/hoje$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /^(Bom dia|Boa tarde|Boa noite)!$/,
    )
    await expect(page).toHaveTitle('Hoje · LifeOS')
  })

  test('o espaço ativo aparece uma vez no Hoje, com ou sem o seletor (LIFE-22)', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/hoje')
    const linha = page.getByTestId('hoje-espaco')
    const seletor = page.getByLabel('Espaço ativo', { exact: true })
    await expect(linha).toContainText('Pessoal')
    if (isMobile) {
      await expect(linha).toBeVisible()
      await expect(seletor).toBeHidden()
      return
    }
    await expect(seletor).toBeVisible()
    await expect(linha).toBeHidden()
    // Recolhida, a barra esconde o seletor: a linha volta para o espaço continuar identificável.
    await page.getByRole('button', { name: 'Recolher menu lateral' }).click()
    await expect(seletor).toHaveCount(0)
    await expect(linha).toBeVisible()
  })

  test('Ctrl+Shift+S recolhe e expande o menu, sem disparar ao digitar', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'o menu lateral só aparece em telas médias e grandes')
    await page.goto('/notas')
    await page.keyboard.press('Control+Shift+S')
    await expect(page.getByRole('button', { name: 'Expandir menu lateral' })).toBeVisible()
    await novaNota(page)

    await page.locator('#nota-corpo').focus()
    await page.keyboard.press('Control+Shift+S')
    await expect(page.getByRole('button', { name: 'Expandir menu lateral' })).toBeVisible()

    await page.getByRole('button', { name: 'Expandir menu lateral' }).click()
    await expect(page.getByRole('button', { name: 'Recolher menu lateral' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Recolher menu lateral' })).toBeVisible()
  })

  test('alterna o tema e mantém a escolha após recarregar', async ({ page }) => {
    await page.goto('/hoje')
    await page.getByRole('button', { name: 'Mudar para tema escuro' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)

    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.getByRole('button', { name: 'Mudar para tema claro' })).toBeVisible()
  })

  test('Ctrl/Cmd+K abre a busca e navega para um módulo', async ({ page }) => {
    await page.goto('/hoje')
    await page.keyboard.press('Control+K')

    const dialog = page.getByRole('dialog', { name: 'Buscar ou executar ação' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('combobox').fill('Assistente de IA')
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/assistente$/)
    await expect(
      page.getByRole('heading', { level: 2, name: 'Ainda não disponível' }),
    ).toBeVisible()
  })

  test('módulos em construção mostram a fase, sem dados de exemplo', async ({ page }) => {
    await page.goto('/assistente')
    await expect(
      page.getByRole('heading', { level: 2, name: 'Ainda não disponível' }),
    ).toBeVisible()
    await expect(page.getByText('Fase 7')).toBeVisible()
  })

  test('página inexistente mostra erro amigável com retorno', async ({ page }) => {
    await page.goto('/nao-existe')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Ir para Hoje' }).click()
    await expect(page).toHaveURL(/\/hoje$/)
  })

  test('layout responsivo: barra inferior no celular e sidebar no desktop', async ({ page }) => {
    const sidebar = page.getByRole('navigation', { name: 'Módulos' })
    const bottomNav = page.getByRole('navigation', { name: 'Navegação principal' })

    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/hoje')
    await expect(bottomNav).toBeVisible()
    await expect(sidebar).toBeHidden()

    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(sidebar).toBeVisible()
    await expect(bottomNav).toBeHidden()
  })

  test('menu "Mais" no celular lista os módulos que não estão na barra', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/hoje')
    await page.getByRole('button', { name: 'Mais' }).click()
    await expect(page.getByRole('dialog', { name: 'Todos os módulos' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Finanças/ })).toBeVisible()
  })
})

test.describe('Configurações', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('shell'))
  })

  test('abre pelos grupos, com resumo, voltar e links diretos (LIFE-103)', async ({ page }) => {
    await page.goto('/hoje')
    await page.goto('/configuracoes')
    const grupos = page.getByRole('navigation', { name: 'Grupos de configurações' })
    await expect(grupos.getByRole('link')).toHaveCount(10)
    await expect(grupos.getByRole('link', { name: /^Conta/ })).toContainText('@')
    const abas = { Aparência: 'Tema', 'Região e formatos': 'Fuso horário' }
    for (const [nome, campo] of Object.entries(abas)) {
      await grupos.getByRole('link', { name: nome }).click()
      const area = page.getByRole('region', { name: nome })
      await expect(area.getByText(campo, { exact: true })).toBeVisible()
      await expect(grupos).toHaveCount(0)
      const voltar = page.getByRole('link', { name: 'Todas as configurações' })
      await expect(voltar).toBeFocused()
      await voltar.click()
      await expect(grupos.getByRole('link', { name: nome })).toBeFocused()
    }
    // O voltar do navegador também leva à lista; grupo desconhecido mostra a lista.
    await grupos.getByRole('link', { name: 'Conexões' }).click()
    await expect(page.getByRole('region', { name: 'Contas conectadas' })).toBeVisible()
    await page.goBack()
    await expect(grupos).toBeVisible()
    await page.goto('/configuracoes?grupo=nao-existe')
    await expect(grupos).toBeVisible()
  })

  test('desativar atalhos impede a abertura da busca', async ({ page }) => {
    await page.goto('/configuracoes?grupo=atalhos')
    const toggle = page.getByRole('switch', { name: /Ativar atalhos/ })
    await toggle.uncheck()
    await expect(toggle).not.toBeChecked()

    await page.keyboard.press('Control+K')
    await expect(page.getByRole('dialog', { name: 'Buscar ou executar ação' })).toBeHidden()
  })

  test('fuso horário escolhido persiste após recarregar', async ({ page }) => {
    await page.goto('/configuracoes?grupo=regiao')
    await page.getByLabel('Fuso horário').selectOption('America/Sao_Paulo')
    await page.reload()
    await expect(page.getByLabel('Fuso horário')).toHaveValue('America/Sao_Paulo')
  })
})

test.describe('Acessibilidade (WCAG 2.2 AA via axe)', () => {
  test.beforeEach(async ({ page }) => {
    await signUpAndEnter(page, uniqueEmail('shell'))
  })

  for (const path of ['/hoje', '/notas', '/musica', '/configuracoes', '/financas']) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`sem violações em ${path} (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme })
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
          .analyze()
        expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
      })
    }
  }

  for (const scheme of ['light', 'dark'] as const) {
    test(`sem violações no Kanban com tarefas (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/tarefas')
      for (const [title, status] of [
        ['Renovar passaporte', 'todo'],
        ['Marcar dentista', 'done'],
      ] as const) {
        await criarTarefa(page, title, { prazo: '2026-01-10', coluna: status })
        await expect(page.locator('article').getByRole('heading', { name: title })).toBeVisible()
      }
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
    })
  }
})
