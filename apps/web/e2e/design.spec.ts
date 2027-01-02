import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  abrirColecao,
  abrirFormulario,
  abrirNovoItem,
  acaoDe,
  acionarBotao,
  criarColecao,
  criarEspaco,
  criarProjeto,
  criarTarefa,
  enviarFolha,
  fecharFolha,
  novaMusica,
  novaNota,
  registrarLancamento,
  criarCandidatura,
  criarHabito,
  criarItemDePratica,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
  usarTema,
  verNotas,
} from './fixtures'

/** Com `CAPTURA=<pasta>`, guarda a tela inteira em cada tema, para revisão a olho. */
async function capturar(page: Page, tela: string, tema: string): Promise<void> {
  if (!process.env.CAPTURA) return
  const nome = tela.replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '')
  const { name } = test.info().project
  await page.screenshot({
    path: `${process.env.CAPTURA}/${name}-${nome}-${tema}.png`,
    fullPage: true,
  })
}

/**
 * Seções fora de um cartão e cartões dentro de cartão. Cartão é o que se vê: fundo próprio, canto
 * arredondado e tamanho de bloco. Campo, botão e aba não contam.
 */
function cartoes(page: Page): Promise<{ soltas: string[]; aninhados: string[] }> {
  return page.evaluate(() => {
    const principal = document.querySelector('main') as HTMLElement
    const nome = (el: Element) =>
      `${el.tagName.toLowerCase()} ${el.getAttribute('aria-labelledby') ?? ''} ${el.className}`.slice(
        0,
        120,
      )
    const ehCartao = (el: Element) =>
      el.classList.contains('bg-card') && parseFloat(getComputedStyle(el).borderTopLeftRadius) >= 12
    const cartao = (el: Element | null): Element | null => {
      for (let atual = el; atual && atual !== principal; atual = atual.parentElement)
        if (ehCartao(atual)) return atual
      return null
    }
    return {
      soltas: [...principal.querySelectorAll('section:has(> h2:not(.sr-only))')]
        .filter((el) => !cartao(el) && !el.querySelector('article') && !/coluna-/.test(nome(el)))
        .map(nome),
      aninhados: [...principal.querySelectorAll('.bg-card')]
        .filter((el) => ehCartao(el) && cartao(el.parentElement))
        .map(nome),
    }
  })
}

/**
 * O que passa da largura da tela. A página corta o excesso (`overflow-x: clip`), então
 * `scrollWidth` nunca acusa: mede a posição de cada elemento e de cada texto, que pode passar da
 * própria caixa. Área com rolagem própria não conta.
 */
function foraDaTela(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const largura = document.documentElement.clientWidth
    const temRolagem = (el: Element | null): boolean => {
      for (let atual = el; atual && atual.tagName !== 'BODY'; atual = atual.parentElement)
        if (getComputedStyle(atual).overflowX !== 'visible') return true
      return false
    }
    const textos: string[] = []
    const nos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (nos.nextNode()) {
      const trecho = document.createRange()
      trecho.selectNodeContents(nos.currentNode)
      const { right, width } = trecho.getBoundingClientRect()
      if (width > 1 && right > largura + 1 && !temRolagem(nos.currentNode.parentElement))
        textos.push(`texto ${(nos.currentNode.textContent ?? '').trim().slice(0, 40)}`)
    }
    const elementos = [...document.querySelectorAll('body *')]
      .filter((el) => {
        const { right, width } = el.getBoundingClientRect()
        return width > 1 && right > largura + 1 && !temRolagem(el.parentElement)
      })
      .map((el) => `${el.tagName} ${el.id} ${(el.textContent ?? '').trim().slice(0, 40)}`)
    return [...textos, ...elementos]
  })
}

/** Cartões sobre fundo suave (ADR-130) em todas as telas: nos dois temas e em três larguras. */
async function conferir(page: Page, tela: string): Promise<void> {
  // Do topo: rolada, a página deixa botões meio cobertos pelo cabeçalho fixo e o axe os acusa.
  await page.evaluate(() => window.scrollTo(0, 0))
  for (const colorScheme of ['light', 'dark'] as const) {
    await usarTema(page, colorScheme)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações em ${tela}, tema ${colorScheme}`).toEqual([])
    await capturar(page, tela, colorScheme)
  }
  const { soltas, aninhados } = await cartoes(page)
  expect(soltas, `seção sem cartão em ${tela}`).toEqual([])
  expect(aninhados, `cartão dentro de cartão em ${tela}`).toEqual([])

  // Em milissegundos: com movimento reduzido, nada pode durar o bastante para ser visto.
  const duracao = await page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll('*')].flatMap((el) => {
        const { animationDuration, transitionDuration } = getComputedStyle(el)
        return `${animationDuration},${transitionDuration}`
          .split(',')
          .map((d) => parseFloat(d) * 1000)
      }),
    ),
  )
  expect(duracao, `animação com movimento reduzido em ${tela}`).toBeLessThan(1)

  const original = page.viewportSize()
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await foraDaTela(page), `fora da tela em ${tela}, ${width} px`).toEqual([])
  }
  if (original) await page.setViewportSize(original)
}

/** Folha aberta: sem violações nos dois temas e sem campo fora da tela (LIFE-103). */
async function conferirFolha(page: Page, tela: string): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await usarTema(page, colorScheme)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze()
    expect(violations, `violações na folha ${tela}, tema ${colorScheme}`).toEqual([])
    await capturar(page, `folha ${tela}`, colorScheme)
  }
  expect(await foraDaTela(page), `fora da tela na folha ${tela}`).toEqual([])
}

/** Com um registro, a tela não passa de três alturas de celular (LIFE-103). */
async function alturaNoCelular(page: Page, tela: string): Promise<void> {
  const original = page.viewportSize()
  await page.setViewportSize({ width: 393, height: 851 })
  const telas = await page.evaluate(() => document.documentElement.scrollHeight / 851)
  expect(telas, `altura de ${tela} em telas de celular`).toBeLessThanOrEqual(3)
  if (original) await page.setViewportSize(original)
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
  ).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByTestId('skeleton')).toHaveCount(0, { timeout: 15_000 })
}

test.describe('Design comum a todos os módulos (LIFE-23)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('design'))
  })

  test('telas ainda vazias', async ({ page }) => {
    test.setTimeout(240_000)
    for (const path of [
      '/hoje',
      '/tarefas',
      '/notas',
      '/musica',
      '/viagens',
      '/mapas-mentais',
      '/folgas',
      '/locais',
      '/github',
      '/emails',
      '/caixa-de-entrada',
      '/projetos',
      '/calendario',
      '/revisao',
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
      ...[
        'conta',
        'aparencia',
        'navegacao',
        'regiao',
        'feriados',
        'conexoes',
        'sem-conexao',
        'atalhos',
      ].map((grupo) => `/configuracoes?grupo=${grupo}`),
      '/estudos',
    ]) {
      await abrir(page, path)
      await conferir(page, path)
      if (path.startsWith('/configuracoes')) await alturaNoCelular(page, path)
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
    await criarProjeto(page, 'Férias de julho', async (folha) => {
      await folha.locator('#projeto-inicio').fill(todayLisbon(-3))
      await folha.locator('#projeto-prazo').fill(todayLisbon(10))
      await conferirFolha(page, 'novo projeto')
    })
    await acaoDe(page, 'Projetos', 'Meus modelos')
    await conferirFolha(page, 'modelos de projeto')
    await fecharFolha(page)
    await alturaNoCelular(page, 'projetos')
    const visoes = page.getByRole('tablist', { name: 'Visões de projetos' }).getByRole('tab')
    for (const nome of await visoes.allInnerTexts()) {
      await acionar(visoes.filter({ hasText: nome.trim() }))
      await conferir(page, `projetos (${nome.trim()})`)
    }

    await abrir(page, '/calendario')
    await acionar(page.getByRole('button', { name: 'Nova tarefa neste dia' }))
    await page.locator('#dia-titulo').fill('Renovar passaporte')
    await acionar(page.getByRole('button', { name: 'Adicionar neste dia' }))
    await expect(page.getByText('Renovar passaporte')).toBeVisible()
    await conferir(page, 'calendário')
  })

  test('hábitos, prática, carreira e foco com dados', async ({ page }) => {
    test.setTimeout(90_000)
    await abrir(page, '/habitos')
    await abrirFormulario(page, 'Novo hábito')
    await conferirFolha(page, 'hábito')
    await fecharFolha(page, 'Cancelar')
    await criarHabito(page, 'Ler', { tipo: 'numeric', unidade: 'páginas', meta: '10' })
    await conferir(page, 'hábitos')
    await alturaNoCelular(page, 'hábitos')

    await abrir(page, '/pratica')
    await abrirFormulario(page, 'Novo item')
    await conferirFolha(page, 'item-de-prática')
    await fecharFolha(page, 'Cancelar')
    await criarItemDePratica(page, 'leitura', 'Dom Casmurro')
    await page.locator('#pratica-item').selectOption({ index: 1 })
    await page.locator('#pratica-minutos').fill('40')
    await acionar(page.getByRole('button', { name: 'Registrar sessão' }))
    await expect(page.getByText('Sessão registrada.')).toBeVisible()
    await conferir(page, 'prática')
    await alturaNoCelular(page, 'prática')

    await abrir(page, '/carreira')
    await abrirFormulario(page, 'Nova candidatura')
    await conferirFolha(page, 'candidatura')
    await fecharFolha(page, 'Cancelar')
    await criarCandidatura(page, {
      empresa: 'Acme',
      vaga: 'Dev frontend',
      etapa: 'aplicada',
      envio: todayLisbon(-10),
    })
    await conferir(page, 'carreira')
    await alturaNoCelular(page, 'carreira')
    for (const [aba, botao] of [
      ['Entrevistas', 'Agendar entrevista'],
      ['Currículos', 'Novo currículo'],
    ] as const) {
      await page.getByRole('tab', { name: aba }).click()
      await conferir(page, `carreira-${aba}`)
      await abrirFormulario(page, botao)
      await conferirFolha(page, aba)
      await fecharFolha(page, 'Cancelar')
    }

    await abrir(page, '/estudos')
    let folha = await abrirFormulario(page, 'Novo curso')
    await conferirFolha(page, 'curso')
    await folha.locator('#estudos-nome').fill('Estatística')
    await enviarFolha(page, 'Criar curso')
    await acionar(page.getByRole('button', { name: 'Etapas do curso Estatística' }))
    folha = await abrirFormulario(page, 'Nova etapa de Estatística', 'Nova etapa')
    await conferirFolha(page, 'etapa')
    await folha.getByLabel('O que é').fill('Prova 1')
    await enviarFolha(page, 'Adicionar etapa')
    await expect(page.getByText('0 de 1 etapas')).toBeVisible()
    await conferir(page, 'estudos')
    await alturaNoCelular(page, 'estudos')

    await abrir(page, '/foco')
    await page.locator('#foco-assunto').fill('Relatório')
    await acionar(page.getByRole('button', { name: 'Iniciar foco' }))
    await expect(page.getByLabel('Tempo restante')).toBeVisible()
    await conferir(page, 'foco')
    await alturaNoCelular(page, 'foco')
  })

  test('documentos, avisos, finanças, coleções e Casa com dados', async ({ page }) => {
    test.setTimeout(120_000)
    await abrir(page, '/documentos')
    await acionar(page.getByRole('button', { name: 'Novo documento' }))
    await page.locator('#documento-titulo').fill('CNH')
    await page.locator('#documento-vencimento').fill(todayLisbon(-3))
    await acionar(page.getByRole('button', { name: 'Cadastrar documento' }))
    await expect(page.getByText('Documento cadastrado.')).toBeVisible()
    await conferir(page, 'documentos')
    await alturaNoCelular(page, 'documentos')

    await abrir(page, '/automacoes')
    await expect(page.getByRole('region', { name: /Documentos vencidos/ })).toBeVisible()
    await conferir(page, 'avisos')

    await abrir(page, '/financas')
    await abrirFormulario(page, 'Novo lançamento')
    await conferirFolha(page, 'lançamento')
    await fecharFolha(page, 'Cancelar')
    await registrarLancamento(page, {
      valor: '1250,50',
      categoria: 'Moradia',
      descricao: 'Aluguel',
    })
    await conferir(page, 'finanças')
    await alturaNoCelular(page, 'finanças')

    await abrir(page, '/colecoes')
    await criarColecao(page, 'Livros')
    await abrirColecao(page, 'Livros')
    await abrirNovoItem(page)
    await page.locator('#item-titulo').fill('Dom Casmurro')
    await enviarFolha(page, 'Adicionar item')
    const visoes = page.getByRole('group', { name: 'Visão' }).getByRole('button')
    await expect(page.getByText('Dom Casmurro').first()).toBeVisible()
    for (const nome of await visoes.allInnerTexts()) {
      await acionar(visoes.filter({ hasText: nome.trim() }))
      await conferir(page, `coleções (${nome.trim()})`)
    }

    await abrir(page, '/casa?aba=pessoas')
    await page.locator('#casa-nova-pessoa').fill('Ana')
    await acionar(page.getByRole('button', { name: 'Adicionar pessoa' }))
    await expect(page.getByText('Ana foi adicionada.')).toBeVisible()
    const secoes = page.getByRole('tablist', { name: 'Seções' }).getByRole('tab')
    for (const nome of await secoes.allInnerTexts()) {
      await acionar(secoes.filter({ hasText: nome.trim() }))
      await conferir(page, `casa (${nome.trim()})`)
    }
    const mais = page.getByRole('tablist', { name: 'Mais seções' }).getByRole('tab')
    for (const nome of await mais.allInnerTexts()) {
      await acionar(mais.filter({ hasText: nome.trim() }))
      await conferir(page, `casa (Mais: ${nome.trim()})`)
    }
  })

  test('tarefas, notas, música, viagens, mapas e Hoje com dados', async ({ page }) => {
    test.setTimeout(180_000)
    await abrir(page, '/tarefas')
    await criarTarefa(page, 'Comprar tinta para a sala', { prazo: todayLisbon() })
    const visoes = page.getByRole('tablist', { name: 'Visões de tarefas' }).getByRole('tab')
    for (const nome of ['Kanban', 'Lista', 'Tabela', 'Lixeira']) {
      await acionar(visoes.filter({ hasText: nome }))
      await conferir(page, `tarefas (${nome})`)
    }

    await abrir(page, '/notas')
    await novaNota(page)
    await page.getByRole('button', { name: 'Markdown', exact: true }).click()
    await page.locator('#nota-titulo').fill('Obra')
    await page.locator('#nota-corpo').fill('# Sala\n\n- [ ] medir a parede\n\n> pintar de branco')
    await acionar(page.getByRole('button', { name: 'Salvar agora' }))
    await page.getByRole('button', { name: 'Visual', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Sala' })).toBeVisible()
    await conferir(page, 'nota aberta')
    await verNotas(page)
    await conferir(page, 'notas com dados')
    await acionar(page.getByRole('tab', { name: 'Diário privado' }))
    await conferir(page, 'diário')

    await abrir(page, '/viagens')
    let folha = await abrirFormulario(page, 'Nova viagem')
    await conferirFolha(page, 'viagem')
    await folha.getByLabel('Nome da viagem').fill('Fim de ano no Porto')
    await folha.getByLabel('Ida').fill(todayLisbon(5))
    await folha.getByLabel(/^Volta/).fill(todayLisbon(7))
    await enviarFolha(page, 'Criar viagem')
    await acionar(page.getByRole('button', { name: 'Roteiro de Fim de ano no Porto' }))
    folha = await abrirFormulario(
      page,
      'Novo item no roteiro de Fim de ano no Porto',
      'Novo item do roteiro',
    )
    await conferirFolha(page, 'item do roteiro')
    await folha.getByLabel('O que está planejado').fill('Ribeira')
    await enviarFolha(page, 'Adicionar ao roteiro')
    await expect(page.getByText('Ribeira')).toBeVisible()
    await alturaNoCelular(page, 'viagens')
    await conferir(page, 'viagem com roteiro')

    await abrir(page, '/mapas-mentais')
    folha = await abrirFormulario(page, 'Novo mapa')
    await conferirFolha(page, 'mapa')
    await folha.getByLabel('Nome do novo mapa').fill('Reforma')
    await enviarFolha(page, 'Criar mapa')
    await page.getByLabel('Nova ideia', { exact: true }).fill('Cozinha')
    await page.getByLabel('Nova ideia', { exact: true }).press('Enter')
    await expect(page.getByRole('button', { name: 'Cozinha', exact: true })).toBeVisible()
    await conferir(page, 'mapa aberto')
    await abrir(page, '/mapas-mentais')
    await expect(page.getByText('Reforma').first()).toBeVisible()
    await alturaNoCelular(page, 'mapas mentais')

    await abrir(page, '/folgas')
    folha = await abrirFormulario(page, 'Registrar período')
    await conferirFolha(page, 'período')
    await folha.getByLabel('Seu nome neste espaço').fill('Ana')
    await folha.getByLabel('Primeiro dia').fill(todayLisbon())
    await enviarFolha(page, 'Registrar')
    await conferir(page, 'folgas com dados')
    await alturaNoCelular(page, 'folgas')
    await acaoDe(page, 'Folgas', 'Importar de texto ou planilha')
    await expect(page.getByRole('dialog', { name: 'Importar folgas' })).toBeVisible()
    await conferirFolha(page, 'importar folgas')
    await fecharFolha(page, 'Cancelar')

    await abrir(page, '/musica')
    await novaMusica(page, 'Canção de teste')
    await page.getByRole('button', { name: 'Adicionar cifra' }).click()
    await page.getByLabel('Cifra ou letra').fill('C     G7\nVerso inventado')
    await page.getByLabel('Origem da cifra').fill('Teste')
    await page.getByLabel('Licença da cifra').selectOption({ label: 'Feita por mim' })
    await conferir(page, 'edição da música')
    await acionar(page.getByRole('button', { name: 'Salvar música' }))
    await expect(page.getByTestId('cifra')).toBeVisible()
    await conferir(page, 'página da música')

    await abrir(page, '/hoje')
    await expect(page.getByText('Comprar tinta para a sala')).toBeVisible()
    await conferir(page, 'hoje com dados')

    // Por último: criar o espaço o torna ativo.
    await criarEspaco(page, 'Família')
    await conferir(page, 'espaço ativo')
    await abrirFormulario(page, 'Convidar alguém', /^Convidar para/)
    await conferirFolha(page, 'convite')
    await fecharFolha(page, 'Cancelar')
    await abrirFormulario(page, 'Novo espaço', 'Novo espaço compartilhado')
    await conferirFolha(page, 'espaço')
    await fecharFolha(page, 'Cancelar')
    await alturaNoCelular(page, 'espaços')
  })
})
