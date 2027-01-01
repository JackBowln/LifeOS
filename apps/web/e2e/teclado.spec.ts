import { expect, test } from '@playwright/test'
import { criarTarefa, signUpAndEnter, uniqueEmail } from './fixtures'

const SEM_TAB = 'No WebKit, o Tab pula links e botões por padrão (ajuste do macOS).'

test.describe('Teclado e leitor de tela (LIFE-54)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await signUpAndEnter(page, uniqueEmail('teclado'))
  })

  test('o primeiro Tab oferece pular para o conteúdo', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', SEM_TAB)
    await page.goto('/tarefas')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.keyboard.press('Tab')
    const pular = page.getByRole('link', { name: 'Ir para o conteúdo' })
    await expect(pular).toBeFocused()
    await expect(pular).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page.locator('#conteudo')).toBeFocused()
    // O próximo Tab já cai dentro da página, sem passar pelo menu.
    await page.keyboard.press('Tab')
    await expect(page.locator('#conteudo :focus')).toHaveCount(1)
  })

  test('trocar de tela anuncia o nome da nova', async ({ page }) => {
    await page.goto('/hoje')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const anuncio = page.getByTestId('tela-anunciada')
    await expect(anuncio).toHaveText('')
    await page.getByRole('link', { name: 'Tarefas', exact: true }).first().press('Enter')
    await expect(page).toHaveURL(/\/tarefas$/)
    await expect(anuncio).toHaveText('Tarefas')
  })

  for (const rota of ['/hoje', '/tarefas', '/calendario', '/casa', '/automacoes']) {
    test(`${rota}: nenhuma parada do Tab fica escondida`, async ({ page, browserName }) => {
      test.skip(browserName === 'webkit', SEM_TAB)
      if (rota === '/tarefas') await criarTarefa(page, 'Comprar tinta')
      await page.goto(rota)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByTestId('skeleton')).toHaveCount(0, { timeout: 15_000 })
      await page.locator('#conteudo').focus()
      const cobertas: string[] = []
      let paradas = 0
      for (; paradas < 100; paradas++) {
        await page.keyboard.press('Tab')
        const parada = await page.evaluate(() => {
          const alvo = document.activeElement as HTMLElement
          if (!alvo.closest('#conteudo')) return null
          const caixa = alvo.getBoundingClientRect()
          const topo = document.querySelector('header')!.getBoundingClientRect().bottom
          const barra = document.querySelector('nav[aria-label="Navegação principal"]')
          const base = barra?.checkVisibility()
            ? barra.getBoundingClientRect().top
            : window.innerHeight
          const nome = alvo.getAttribute('aria-label') ?? (alvo.innerText || alvo.id)
          // Mais alto que a área livre (ex.: o quadro inteiro): basta parte dele aparecer.
          const visivel = Math.min(caixa.bottom, base) - Math.max(caixa.top, topo)
          const esperado = Math.min(caixa.height, base - topo) / 2
          const largura = Math.min(caixa.right, window.innerWidth) - Math.max(caixa.left, 0)
          return { nome, coberta: visivel < esperado || largura < caixa.width / 2 }
        })
        if (!parada) break
        if (parada.coberta) cobertas.push(parada.nome)
      }
      expect(paradas).toBeGreaterThan(0)
      expect(cobertas).toEqual([])
    })
  }
})
