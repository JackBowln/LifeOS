import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { signUpAndEnter, uniqueEmail } from './fixtures'

const FOTO = readFileSync(join(import.meta.dirname, 'fixtures/foto-200x100.png'))
const EAN = '9780306406157'

async function criarColecao(page: Page, nome: string, tipo: string): Promise<void> {
  await page.locator('#colecao-nome').fill(nome)
  await page.locator('#campo-rotulo-0').fill('Campo')
  await page.locator('#campo-tipo-0').selectOption(tipo)
  await page.getByRole('button', { name: 'Criar coleção' }).click()
  await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible()
  // O formulário é limpo depois de a coleção aparecer: preencher antes disso perderia o texto.
  await expect(page.locator('#colecao-nome')).toHaveValue('')
}

async function escolherFoto(page: Page, name: string, buffer: Buffer, mimeType = 'image/png') {
  await page.locator('#foto-arquivo').setInputFiles({ name, mimeType, buffer })
  await expect(page.getByText('Foto enviada.')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Conferindo duplicatas…')).toHaveCount(0)
}

/** A mesma foto, menor e regravada em JPEG: outros bytes, mesma imagem. */
async function reduzir(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async (dados) => {
    const imagem = new Image()
    imagem.src = `data:image/png;base64,${dados}`
    await imagem.decode()
    const tela = document.createElement('canvas')
    tela.width = 120
    tela.height = 60
    tela.getContext('2d')!.drawImage(imagem, 0, 0, 120, 60)
    return tela.toDataURL('image/jpeg', 0.7).split(',')[1]!
  }, FOTO.toString('base64'))
  return Buffer.from(base64, 'base64')
}

test('Cadastro por foto: sugere o destino e avisa de duplicata sem mesclar (LIFE-26)', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // O leitor de código do navegador não existe em todos: aqui ele é simulado, lendo só a 1ª foto.
  await page.addInitScript((code) => {
    let leituras = 0
    Object.assign(window, {
      BarcodeDetector: class {
        detect() {
          leituras += 1
          return Promise.resolve(leituras === 1 ? [{ rawValue: code }] : [])
        }
      },
    })
  }, EAN)
  await signUpAndEnter(page, uniqueEmail('captura'))
  await page.goto('/colecoes')
  await expect(page.locator('#foto-arquivo')).toBeEnabled()
  await criarColecao(page, 'Livros', 'barcode')
  await criarColecao(page, 'Discos', 'text')

  // Código lido na foto: preenche o campo e leva à única coleção com código.
  const destino = page.locator('#foto-destino')
  const aviso = page.getByText(/Possível duplicata/)
  await escolherFoto(page, 'capa.png', FOTO)
  await expect(page.locator('#foto-codigo')).toHaveValue(EAN)
  await expect(destino.locator('option:checked')).toHaveText('Livros')
  await expect(page.getByText(/Sugestão: Livros, porque só ela tem campo de código/)).toBeVisible()
  await expect(aviso).toHaveCount(0)
  await page.locator('#foto-titulo').fill('Duna')
  await page.getByRole('button', { name: 'Salvar cadastro' }).click()
  await expect(page.getByText('Cadastro salvo em Livros.')).toBeVisible()

  // A mesma imagem com outros bytes: avisa, sugere a mesma coleção e aceita a troca.
  await escolherFoto(page, 'de-novo.jpg', await reduzir(page), 'image/jpeg')
  await expect(aviso).toBeVisible()
  await expect(page.getByText(/Duna \(Livros\): foto parecida/)).toBeVisible()
  await expect(destino.locator('option:checked')).toHaveText('Livros')
  const acessivel = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze()
  expect(acessivel.violations).toEqual([])
  await destino.selectOption({ label: 'Discos' })
  await page.locator('#foto-titulo').fill('Livro repetido')
  await expect(destino.locator('option:checked')).toHaveText('Discos')
  await page.locator('#foto-codigo').fill('123')
  await page.getByRole('button', { name: 'Salvar cadastro' }).click()
  await expect(page.getByRole('alert')).toHaveText(/Corrija ou apague o código/)
  await page.locator('#foto-codigo').fill('')
  await page.getByRole('button', { name: 'Salvar cadastro' }).click()
  await expect(page.getByText('Cadastro salvo em Discos.')).toBeVisible()
  await page.getByRole('button', { name: 'Discos', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Discos: itens \(1\)/ })).toBeVisible()

  // O código foi gravado no item. Repeti-lo no formulário avisa; editar o próprio item, não.
  await page.getByRole('button', { name: 'Livros', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Livros: itens \(1\)/ })).toBeVisible()
  await page.getByRole('button', { name: 'Editar Duna' }).click()
  await expect(page.locator('#item-campo')).toHaveValue(EAN)
  await expect(aviso).toHaveCount(0)
  await page.getByRole('button', { name: 'Discos', exact: true }).click()
  await page.getByRole('button', { name: 'Livros', exact: true }).click()
  await page.locator('#item-campo').fill('978-0-306-40615-7')
  await expect(page.getByText(/Duna \(Livros\): mesmo código de barras/)).toBeVisible()
  const link = page.getByRole('link', { name: 'Ver Duna em outra aba' })
  await expect(link).toHaveAttribute('href', /\/colecoes\?colecao=.+&item=.+/)
})
