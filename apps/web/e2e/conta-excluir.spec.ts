import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import {
  EMULATOR_ADMIN,
  TEST_PASSWORD,
  accountDoc,
  acionarBotao,
  convidar,
  criarEspaco,
  criarTarefa,
  signUpAndEnter,
  uidOf,
  uniqueEmail,
} from './fixtures'

const BANCO = 'http://localhost:8080/v1/projects/demo-lifeos/databases/(default)/documents'
/** A primeira chamada carrega a função no emulador. */
const DEMORADO = { timeout: 30_000 }

test('baixar os dados e excluir a conta, sem tocar no espaço da outra pessoa (LIFE-69)', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // A dona do espaço fica; quem exclui a conta é a pessoa convidada.
  await signUpAndEnter(page, uniqueEmail('dona'))
  await criarEspaco(page, 'Família')
  await page.goto('/configuracoes?grupo=conta')
  await expect(page.getByRole('button', { name: 'Excluir minha conta' })).toBeDisabled()
  await expect(page.getByText('Você é dono de Família.')).toBeVisible()

  const outra = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  const email = await convidar(page, outra, 'editor')
  await criarTarefa(outra, 'Levar o lixo')
  const uid = await uidOf(outra, email)

  await outra.goto('/configuracoes?grupo=conta')
  const baixado = outra.waitForEvent('download', DEMORADO)
  await acionarBotao(outra.getByRole('button', { name: 'Baixar meus dados', exact: true }))
  const arquivo = await baixado
  expect(arquivo.suggestedFilename()).toMatch(/^lifeos-\d{4}-\d{2}-\d{2}\.zip$/)
  const zip = unzipSync(new Uint8Array(readFileSync(await arquivo.path())))
  const lista = strFromU8(zip['CONTEUDO.txt']!)
  expect(lista).toContain('Conta: ')
  expect(lista).toContain('Espaço Família: ')
  const textos = Object.entries(zip).filter(([nome]) => nome.endsWith('dados.json'))
  expect(textos).toHaveLength(3)
  expect(textos.map(([, dados]) => strFromU8(dados)).join()).toContain('Levar o lixo')
  await expect(outra.getByText('Arquivo baixado com:')).toBeVisible()

  const acesso = await new AxeBuilder({ page: outra }).include('main').analyze()
  expect(acesso.violations).toEqual([])

  await acionarBotao(outra.getByRole('button', { name: 'Excluir minha conta' }))
  const folha = outra.getByRole('dialog', { name: 'Excluir minha conta' })
  await expect(folha.getByRole('button', { name: 'Baixar meus dados antes' })).toBeVisible()
  const naFolha = await new AxeBuilder({ page: outra }).include('[role=dialog]').analyze()
  expect(naFolha.violations).toEqual([])
  const excluir = folha.getByRole('button', { name: 'Excluir para sempre' })
  await acionarBotao(excluir)
  await expect(folha.getByRole('alert')).toHaveText('Digite o e-mail da sua conta para confirmar.')
  await folha.locator('#excluir-email').fill(email)
  await folha.locator('#excluir-senha').fill('senha-errada-123')
  await acionarBotao(excluir)
  await expect(folha.getByRole('alert')).toHaveText('E-mail ou senha incorretos.')
  const perfil = await accountDoc(outra, email, 'preferences/current')
  await folha.locator('#excluir-senha').fill(TEST_PASSWORD)
  await acionarBotao(excluir)
  await expect(outra).toHaveURL(/\/entrar/, DEMORADO)
  await expect(outra.getByText('Conta excluída.')).toBeVisible()

  // Nem a conta nem os dados: a senha não entra mais, e o banco responde que não existe.
  await outra.getByLabel('E-mail').fill(email)
  await outra.getByLabel('Senha').fill(TEST_PASSWORD)
  await outra.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(outra.getByRole('alert')).toHaveText('E-mail ou senha incorretos.')
  for (const url of [
    perfil,
    `${BANCO}/users/${uid}`,
    `${BANCO}/workspaces/personal-${uid}`,
    `${BANCO}/workspaces/personal-${uid}/members/${uid}`,
  ])
    expect((await page.request.get(url, { headers: EMULATOR_ADMIN })).status(), url).toBe(404)
  await outra.context().close()

  // A tarefa estava no espaço da dona, e continua lá.
  await page.goto('/tarefas')
  await expect(page.getByText('Levar o lixo').first()).toBeVisible()
})
