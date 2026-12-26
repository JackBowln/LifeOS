import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import {
  EMULATOR_ADMIN,
  TEST_PASSWORD,
  acionarBotao,
  novaNota,
  signUpAndEnter,
  uniqueEmail,
} from '../e2e/fixtures'

const SCRIPT = join(import.meta.dirname, '../../../tools/backup.mjs')
const AUTH = 'http://127.0.0.1:9099'
const FIRESTORE = 'http://127.0.0.1:8080'
const STORAGE = 'http://127.0.0.1:9199'
const PROJECT = 'demo-lifeos'

const run = (...args: string[]) => execFileSync('node', [SCRIPT, ...args], { encoding: 'utf8' })
const refused = (...args: string[]) => {
  const { status, stderr } = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' })
  expect(status, stderr).toBe(1)
  return stderr
}

/** Só alcança os emuladores: os endereços são locais e fixos. */
async function apagarTudo(page: Page): Promise<void> {
  const { request } = page
  const accounts = `${AUTH}/emulator/v1/projects/${PROJECT}/accounts`
  const database = `${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`
  expect((await request.delete(accounts, { headers: EMULATOR_ADMIN })).ok()).toBe(true)
  expect((await request.delete(database)).ok()).toBe(true)
  const bucket = `${STORAGE}/storage/v1/b/${PROJECT}.appspot.com/o`
  const list = (await (await request.get(bucket, { headers: EMULATOR_ADMIN })).json()) as {
    items?: { name: string }[]
  }
  for (const { name } of list.items ?? []) {
    const url = `${bucket}/${encodeURIComponent(name)}`
    expect((await request.delete(url, { headers: EMULATOR_ADMIN })).ok()).toBe(true)
  }
}

/** Grava como o servidor, sem passar pelas regras. */
async function gravar(page: Page, path: string, fields: Record<string, unknown>): Promise<void> {
  const url = `${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`
  const response = await page.request.patch(url, { headers: EMULATOR_ADMIN, data: { fields } })
  expect(response.ok()).toBe(true)
}

async function entrar(page: Page, email: string): Promise<void> {
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

test('ensaio: salvar, perder tudo, restaurar e voltar a usar (LIFE-53)', async ({ page }) => {
  test.setTimeout(120_000)
  const folder = mkdtempSync(join(tmpdir(), 'lifeos-ensaio-'))
  try {
    await apagarTudo(page)
    const email = uniqueEmail('backup')
    await signUpAndEnter(page, email)

    // Dados de partes diferentes: Firestore pelo cliente, pelo servidor e arquivo no Storage.
    await page.goto('/casa')
    await expect(page.getByRole('heading', { name: 'Casa', level: 1 })).toBeVisible()
    await expect(page.getByText('Carregando a Casa…')).toBeHidden()
    for (const nome of ['Ana', 'Bruno']) {
      await page.locator('#casa-nova-pessoa').fill(nome)
      await acionarBotao(page.getByRole('button', { name: 'Adicionar pessoa' }))
      await expect(page.getByText(`${nome} foi adicionada.`)).toBeVisible()
    }
    await acionarBotao(page.getByRole('tab', { name: 'Compras' }))
    await acionarBotao(page.getByRole('tab', { name: 'Nova compra' }))
    await page.locator('#casa-compra-descricao').fill('Mercado')
    await page.locator('#casa-item-0-nome').fill('Cesta')
    await page.locator('#casa-item-0-preco').fill('10,01')
    await acionarBotao(page.getByRole('button', { name: 'Registrar compra' }))
    await expect(page.getByText('Compra registrada.')).toBeVisible()

    await novaNota(page)
    await page.locator('#nota-titulo').fill('Viagem')
    await page.getByRole('textbox', { name: 'Texto', exact: true }).click()
    await page.keyboard.type('Levar pouco')
    await page.keyboard.press('Enter')
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 120
      return canvas.toDataURL('image/png').split(',')[1] ?? ''
    })
    await page
      .locator('input[type="file"][accept*="image"]')
      .first()
      .setInputFiles({
        name: 'praia.png',
        mimeType: 'image/png',
        buffer: Buffer.from(png, 'base64'),
      })
    await expect(page.getByRole('img', { name: 'praia' })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Salvar agora' }).click()
    await expect(page.getByTestId('nota-estado')).toHaveText(/Salvo às/)

    // Token de integração não pode ir para o backup.
    await gravar(page, 'integrationSecrets/teste_spotify', {
      token: { stringValue: 'token-de-teste' },
    })

    const saved = run('salvar', '--destino', folder).trim().split('\n').at(-1)!
    expect(statSync(saved).mode & 0o777).toBe(0o700)
    expect(statSync(join(saved, 'firestore.json')).mode & 0o777).toBe(0o600)
    const stored = readFileSync(join(saved, 'firestore.json'), 'utf8')
    expect(stored).toContain('Levar pouco')
    expect(stored).not.toContain('token-de-teste')
    expect(readFileSync(join(saved, 'contas.json'), 'utf8')).not.toMatch(/password|salt/i)

    // Não escreve por cima de dados, nem no projeto real sem repetir o nome dele.
    expect(refused('restaurar', saved)).toContain('não está vazio')
    expect(refused('restaurar', saved, '--projeto', 'x', '--bucket', 'x')).toContain('--confirmo x')
    expect(refused('salvar', '--destino', '.')).toContain('dentro do repositório')

    await apagarTudo(page)
    await page.context().clearCookies()
    await page.evaluate(async () => {
      localStorage.clear()
      for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name ?? '')
    })
    await entrar(page, email)
    await expect(page.getByRole('alert')).toBeVisible()

    expect(run('restaurar', saved)).toContain('conferido')

    // A senha não vai no backup: a pessoa cria outra pelo link recebido por e-mail.
    await page.getByRole('button', { name: /Esqueci/ }).click()
    await expect
      .poll(async () => {
        const codes = await page.request.get(`${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`)
        const { oobCodes = [] } = (await codes.json()) as { oobCodes?: { oobLink: string }[] }
        const link = oobCodes.at(-1)?.oobLink
        return link ? (await page.request.get(`${link}&newPassword=${TEST_PASSWORD}`)).ok() : false
      })
      .toBe(true)
    await entrar(page, email)
    await expect(page).toHaveURL(/\/hoje$/)

    await page.goto('/notas')
    await page.getByRole('button', { name: 'Abrir nota Viagem' }).click()
    await expect(page.getByText('Levar pouco').last()).toBeVisible()
    await expect(page.getByRole('img', { name: 'praia' })).toHaveJSProperty('naturalWidth', 120)
    await page.goto('/casa')
    await acionarBotao(page.getByRole('tab', { name: 'Acertos' }))
    await expect(page.getByText(/Bruno paga .*5,00 a Ana/)).toBeVisible()

    // Um byte a mais e o backup deixa de ser aceito.
    expect(run('conferir', saved)).toContain('íntegro')
    appendFileSync(join(saved, 'firestore.json'), ' ')
    expect(refused('conferir', saved)).toContain('corrompido')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
