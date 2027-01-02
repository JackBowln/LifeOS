import { expect, test, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  convidar,
  criarEspaco,
  criarProjeto,
  enviarFolha,
  fecharFolha,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  usarTema,
} from './fixtures'

/** Abre a lixeira recolhida e devolve a linha do item. */
async function naLixeira(page: Page, titulo: string, item: string | RegExp): Promise<Locator> {
  await page.getByRole('main').getByText(`${titulo} (1)`, { exact: true }).click()
  const linha = page.getByRole('list', { name: titulo, exact: true }).getByRole('listitem')
  await expect(linha).toHaveText(item instanceof RegExp ? item : new RegExp(item))
  return linha
}

async function restaurar(page: Page, titulo: string, item: string): Promise<void> {
  const linha = await naLixeira(page, titulo, item)
  await acionarBotao(linha.getByRole('button', { name: `Restaurar ${item}` }))
  await expect(aviso(page)).toContainText(`Restaurado: ${item}`)
  await expect(page.getByText(`${titulo} (1)`, { exact: true })).toHaveCount(0)
}

async function criarModelo(page: Page, nome: string): Promise<void> {
  await acaoDe(page, 'Projetos', 'Meus modelos')
  await page.getByRole('button', { name: 'Novo modelo' }).click()
  await page.locator('#modelo-nome').fill(nome)
  await page.locator('#modelo-tarefas').fill('Convidar amigos')
  await page.getByRole('button', { name: 'Criar modelo', exact: true }).click()
  await expect(page.getByText(`${nome} · 1 tarefa`)).toBeVisible()
}

test('lixeira: quem edita restaura, e o leitor só vê (LIFE-106)', async ({ page, browser }) => {
  test.setTimeout(150_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('lixeira'))
  await criarEspaco(page, 'Família')

  await page.goto('/projetos')
  await criarProjeto(page, 'Horta')
  await acaoDe(page, 'Horta', 'Enviar para a lixeira')
  await expect(aviso(page)).toContainText('Horta enviado para a lixeira')
  await criarModelo(page, 'Festa')
  await acionarBotao(page.getByRole('button', { name: 'Enviar modelo Festa para a lixeira' }))
  await expect(aviso(page)).toContainText('Festa enviado para a lixeira')

  await page.goto('/caixa-de-entrada')
  await page.locator('#captura-texto').fill('Comprar terra\ncom adubo')
  await acionarBotao(page.getByRole('button', { name: 'Capturar', exact: true }))
  await expect(page.getByRole('status')).toHaveText(/Capturado/)
  await acionarBotao(page.getByRole('button', { name: 'Lixeira', exact: true }))
  await expect(aviso(page)).toContainText('enviado para a lixeira')

  await page.goto('/viagens')
  let folha = await abrirFormulario(page, 'Nova viagem')
  await folha.getByLabel('Nome da viagem').fill('Porto')
  await folha.getByLabel('Ida').fill(todayLisbon(5))
  await enviarFolha(page, 'Criar viagem')
  await acionarBotao(page.getByRole('button', { name: 'Roteiro de Porto' }))
  folha = await abrirFormulario(page, 'Novo item no roteiro de Porto', 'Novo item do roteiro')
  await folha.getByLabel('O que está planejado').fill('Museu')
  await enviarFolha(page, 'Adicionar ao roteiro')
  await acionarBotao(page.getByRole('button', { name: 'Excluir: Museu' }))
  await expect(aviso(page)).toContainText('fora do roteiro')

  await page.goto('/casa')
  await page.locator('#casa-item-nome').fill('Leite')
  await page.locator('#casa-item-nome').press('Enter')
  await acionarBotao(page.getByRole('button', { name: 'Remover Leite da lista' }))
  await expect(aviso(page)).toContainText('Leite saiu da lista')

  const abrirViagem = (quem: Page) =>
    acionarBotao(quem.getByRole('button', { name: 'Roteiro de Porto' }))
  const lixeiras = [
    ['/projetos', 'Lixeira de projetos', 'Horta'],
    ['/projetos', 'Lixeira de modelos', 'Festa'],
    ['/caixa-de-entrada', 'Lixeira', 'Comprar terra'],
    ['/viagens', 'Lixeira do roteiro', 'Museu'],
    ['/casa', 'Retirados e comprados', 'Leite'],
  ] as const

  const leitor: Page = await (await browser.newContext()).newPage()
  await convidar(page, leitor, 'viewer')
  for (const [rota, titulo, item] of lixeiras) {
    await leitor.goto(rota)
    if (rota === '/viagens') await abrirViagem(leitor)
    await naLixeira(leitor, titulo, item)
    await expect(leitor.getByRole('button', { name: /^Restaurar/ }), rota).toHaveCount(0)
  }

  for (const [rota, titulo, item] of lixeiras) {
    await page.goto(rota)
    if (rota === '/viagens') await abrirViagem(page)
    if (titulo === 'Lixeira de projetos') {
      await naLixeira(page, titulo, item)
      for (const tema of ['light', 'dark'] as const) {
        await usarTema(page, tema)
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
          .analyze()
        expect(violations, `violações no tema ${tema}`).toEqual([])
      }
      if (process.env['CAPTURA'])
        await page.screenshot({
          path: `${process.env['CAPTURA']}/l106-${test.info().project.name}.png`,
        })
      await page.reload()
    }
    await restaurar(page, titulo, item)
  }

  await expect(page.getByRole('checkbox', { name: 'Leite' })).not.toBeChecked()
  await page.goto('/projetos')
  await expect(page.getByRole('heading', { name: 'Horta' })).toBeVisible()
  await acaoDe(page, 'Projetos', 'Meus modelos')
  await expect(page.getByText('Festa · 1 tarefa')).toBeVisible()
  await fecharFolha(page)
  await page.goto('/caixa-de-entrada')
  await expect(page.getByRole('region', { name: 'Pendentes (1)' })).toContainText('com adubo')
  await page.goto('/viagens')
  await abrirViagem(page)
  await expect(page.getByRole('button', { name: 'Excluir: Museu' })).toBeVisible()
})

test('lixeira de etapas de curso (LIFE-106)', async ({ page }) => {
  await signUpAndEnter(page, uniqueEmail('etapas'))
  await page.goto('/estudos')
  let folha = await abrirFormulario(page, 'Novo curso')
  await folha.locator('#estudos-nome').fill('Estatística')
  await enviarFolha(page, 'Criar curso')
  const abrir = () =>
    acionarBotao(page.getByRole('button', { name: 'Etapas do curso Estatística' }))
  await abrir()
  folha = await abrirFormulario(page, 'Nova etapa de Estatística', 'Nova etapa')
  await folha.getByLabel('O que é').fill('Prova 1')
  await enviarFolha(page, 'Adicionar etapa')
  await acionarBotao(page.getByRole('button', { name: 'Excluir: Prova 1' }))
  await expect(aviso(page)).toContainText('Prova 1: excluída.')
  await page.reload()
  await abrir()
  await restaurar(page, 'Lixeira de etapas', 'Prova 1')
  await expect(page.getByRole('list', { name: 'Etapas de Estatística' })).toContainText('Prova 1')
})

test('lixeira de listas de compras: volta com os itens, e o leitor só vê (LIFE-126)', async ({
  page,
  browser,
}) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('listas'))
  await criarEspaco(page, 'Família')
  await page.goto('/casa')
  const folha = await abrirFormulario(page, 'Nova lista')
  await folha.getByLabel('Nome da lista').fill('Churrasco')
  await enviarFolha(page, 'Criar lista')
  const botao = page.getByRole('button', { name: 'Churrasco', exact: true })
  await expect(botao).toHaveAttribute('aria-pressed', 'true')
  for (const item of ['Carvão', 'Sal grosso']) {
    await page.locator('#casa-item-nome').fill(item)
    await page.locator('#casa-item-nome').press('Enter')
  }
  await page.getByRole('checkbox', { name: 'Carvão' }).check()
  await acaoDe(page, 'Churrasco', 'Remover lista')
  await expect(aviso(page)).toContainText('A lista Churrasco foi removida.')
  await expect(botao).toHaveCount(0)

  const leitor: Page = await (await browser.newContext()).newPage()
  await convidar(page, leitor, 'viewer')
  await leitor.goto('/casa')
  await naLixeira(leitor, 'Listas removidas', /Churrasco \(2 itens\)/)
  await expect(leitor.getByRole('button', { name: /^Restaurar/ })).toHaveCount(0)

  await page.goto('/casa')
  await naLixeira(page, 'Listas removidas', /Churrasco \(2 itens\)/)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
  if (process.env['CAPTURA'])
    await page.screenshot({
      path: `${process.env['CAPTURA']}/l126-${test.info().project.name}.png`,
      fullPage: true,
    })
  await acionarBotao(page.getByRole('button', { name: 'Restaurar Churrasco (2 itens)' }))
  await expect(aviso(page)).toContainText('Restaurado: Churrasco')
  await expect(page.getByText('Listas removidas (1)')).toHaveCount(0)
  await acionarBotao(botao)
  await expect(page.getByRole('checkbox', { name: 'Carvão' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Sal grosso' })).not.toBeChecked()
})
