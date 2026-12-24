import { expect, test } from '@playwright/test'
import { signUpAndEnter, uniqueEmail } from './fixtures'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
})

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`menu, busca e troca de tela (movimento: ${reducedMotion}) (LIFE-105)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion })
    await signUpAndEnter(page, uniqueEmail('animacoes'))
    // Registra as animações que começam: medir no meio do movimento dependeria da máquina.
    await page.evaluate(() => {
      const seen: string[] = []
      Object.assign(window, { seen })
      document.addEventListener('animationstart', (event) => seen.push(event.animationName))
      const animate = Element.prototype.animate
      Element.prototype.animate = function (...args) {
        seen.push('troca-de-tela')
        return animate.apply(this, args)
      }
    })
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen)
    const menu = page.getByRole('dialog', { name: 'Todos os módulos' })
    const more = page.getByRole('button', { name: 'Mais' })

    await more.click()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(more).toBeFocused()

    await more.click()
    // O Reka só passa a ouvir toques fora instantes depois de abrir; o robô é mais rápido que isso.
    await expect(async () => {
      await page.mouse.click(180, 20)
      await expect(menu).toHaveCount(0, { timeout: 500 })
    }).toPass()

    await more.click()
    await menu.getByRole('link', { name: /Finanças/ }).click()
    await expect(page).toHaveURL(/financas/)
    await expect(menu).toHaveCount(0)

    await page.getByRole('button', { name: 'Buscar ou executar ação' }).click()
    const search = page.getByRole('dialog', { name: 'Buscar ou executar ação' })
    await page.keyboard.type('notas')
    await expect(search.getByRole('combobox')).toHaveValue('notas')
    // Fechar antes do primeiro quadro pularia a entrada.
    if (reducedMotion === 'no-preference') await expect.poll(seen).toContain('motion-dialog-in')
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0)

    const names = [...new Set(await seen())]
    if (reducedMotion === 'reduce') {
      expect(names).toEqual([])
    } else {
      expect(names).toEqual(
        expect.arrayContaining([
          'motion-fade-out',
          'motion-sheet-in',
          'motion-sheet-out',
          'motion-dialog-in',
          'motion-dialog-out',
          'troca-de-tela',
        ]),
      )
    }

    // Mudança só no endereço, dentro da mesma tela, não anima nem remonta a página.
    const title = page.getByRole('heading', { level: 1 })
    await title.evaluate((element) => element.setAttribute('data-mesma-tela', ''))
    const before = (await seen()).filter((name) => name === 'troca-de-tela').length
    await page.evaluate(() => history.pushState(history.state, '', '?teste=1'))
    await page.evaluate(() =>
      dispatchEvent(new PopStateEvent('popstate', { state: history.state })),
    )
    await expect(page).toHaveURL(/teste=1/)
    expect((await seen()).filter((name) => name === 'troca-de-tela')).toHaveLength(before)
    await expect(title).toHaveAttribute('data-mesma-tela', '')

    // A pílula acompanha a tela atual, e o botão encolhe enquanto está pressionado.
    const tab = page.getByRole('link', { name: 'Tarefas', exact: true })
    const pill = () =>
      tab.evaluate((el) => getComputedStyle(el.firstElementChild!, '::before').opacity)
    expect(await pill()).toBe('0')
    await tab.click()
    await expect.poll(pill).toBe('1')
    await page.getByRole('button', { name: 'Buscar ou executar ação' }).hover()
    await page.mouse.down()
    await expect(page.getByRole('button', { name: 'Buscar ou executar ação' })).toHaveCSS(
      'scale',
      reducedMotion === 'reduce' ? 'none' : '0.97',
    )
    await page.mouse.up()
  })
}
