import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { acionarBotao, criarTarefa, signUpAndEnter, uniqueEmail } from './fixtures'

/**
 * O app instalado, com o service worker de verdade (LIFE-55). Um servidor próprio entrega o build como
 * o Hosting, sai do ar e publica uma segunda versão, sem os arquivos da primeira.
 */
const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const TIPOS: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}

/** Na segunda versão, todo script muda de nome, e o índice muda de revisão. */
function publicar(versao: 1 | 2): Map<string, Buffer> {
  const arquivos = new Map<string, Buffer>()
  for (const item of readdirSync(DIST, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue
    const caminho = join(item.parentPath, item.name)
    let nome = `/${caminho.slice(DIST.length)}`
    let corpo = readFileSync(caminho)
    if (versao === 2 && /\.(js|css|html)$/.test(nome)) {
      const trocar = (texto: string) =>
        texto.replace(/([\w.-]+-[\w-]{8})\.js/g, (nome, base: string) =>
          existsSync(join(DIST, 'assets', nome)) ? `${base}v2.js` : nome,
        )
      nome = trocar(nome)
      corpo = Buffer.from(
        trocar(corpo.toString()).replace(
          /(url:"index\.html",revision:")\w+|(revision:")\w+(",url:"index\.html")/,
          '$1$2versao2$3',
        ),
      )
    }
    arquivos.set(nome, corpo)
  }
  return arquivos
}

let servidor: Server
let site: Map<string, Buffer>
let noAr: boolean

test.use({
  serviceWorkers: 'allow',
  // O endereço só existe depois que o servidor sobe.
  // eslint-disable-next-line no-empty-pattern -- o Playwright exige o objeto, mesmo vazio.
  baseURL: async ({}, use) => {
    site = publicar(1)
    noAr = true
    servidor = createServer((pedido, resposta) => {
      if (!noAr) return void pedido.socket.destroy()
      const nome = new URL(pedido.url!, 'http://localhost').pathname
      const achado = site.has(nome) ? nome : '/index.html'
      resposta.setHeader('content-type', TIPOS[extname(achado)] ?? 'application/octet-stream')
      resposta.end(site.get(achado))
    })
    await new Promise<void>((pronto) => servidor.listen(0, 'localhost', pronto))
    await use(`http://localhost:${(servidor.address() as AddressInfo).port}`)
    servidor.closeAllConnections()
    servidor.close()
  },
})

test.skip(!process.env.CI, 'Precisa do build: rode com CI=1.')

/** O app só abre sem rede depois que o service worker guardou os arquivos e assumiu a página. */
const instalado = (page: Page) =>
  page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')

/**
 * Sem rede, o login do Firebase espera até 5 s pela conta quando o navegador deixa o pedido pendente em
 * vez de recusar na hora, como o Firefox do CI (ADR-161). O app abre depois disso.
 */
const ABERTURA_SEM_REDE = { timeout: 20_000 }

test('abre sem rede, edita e envia ao reconectar', async ({ page, context }) => {
  test.setTimeout(120_000)
  await signUpAndEnter(page, uniqueEmail('pwa'))
  await instalado(page)
  await page.goto('/configuracoes?grupo=sem-conexao')
  await acionarBotao(page.getByRole('button', { name: 'Guardar cópia neste aparelho' }))
  await expect(page.getByText('Cópia neste aparelho: ligada')).toBeVisible()
  await page.goto('/tarefas')
  await criarTarefa(page, 'Comprar pão')

  noAr = false
  await context.setOffline(true)
  await page.goto('/tarefas')
  await expect(page.getByRole('heading', { name: 'Comprar pão', exact: true })).toBeVisible(
    ABERTURA_SEM_REDE,
  )
  await criarTarefa(page, 'Lavar o carro')
  const faixa = page.getByRole('complementary', { name: 'Conexão e envio' })
  await expect(faixa).toContainText('1 alteração espera o envio.')
  // Uma tela que nunca foi aberta também vem do aparelho.
  await page.goto('/habitos')
  await expect(page.getByRole('heading', { level: 1, name: 'Hábitos' })).toBeVisible(
    ABERTURA_SEM_REDE,
  )

  noAr = true
  await context.setOffline(false)
  await expect(faixa).toHaveCount(0, { timeout: 40_000 })
})

test('versão nova com o app aberto: a tela seguinte abre', async ({ page }) => {
  await signUpAndEnter(page, uniqueEmail('versao'))
  await instalado(page)
  site = publicar(2)
  await page.evaluate(async () => {
    const registro = await navigator.serviceWorker.ready
    const trocou = new Promise((pronto) =>
      navigator.serviceWorker.addEventListener('controllerchange', pronto, { once: true }),
    )
    await registro.update()
    await trocou
  })
  await instalado(page)
  await page.getByRole('link', { name: 'Tarefas', exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tarefas' })).toBeVisible()
  await expect(page.locator('script[src*="v2.js"]')).toHaveCount(1)
})

test('sair não deixa dados da conta no aparelho', async ({ page, context }) => {
  const email = uniqueEmail('saida')
  await signUpAndEnter(page, email)
  await instalado(page)
  await page.goto('/tarefas')
  await criarTarefa(page, 'Segredo da tarefa')
  await page.getByRole('button', { name: 'Exibir' }).click()
  await page.getByLabel('Nome de "Em andamento"').fill('Segredo da coluna')
  await page.getByLabel('Nome de "Em andamento"').press('Tab')
  await expect(page.locator('#coluna-doing')).toContainText('Segredo da coluna')
  const uid = await page.evaluate(async () => {
    const espaco = document.querySelector<HTMLSelectElement>('#espaco-ativo')
    return espaco?.value.replace('personal-', '') ?? ''
  })

  await page.goto('/configuracoes?grupo=conta')
  await acionarBotao(page.getByRole('button', { name: 'Sair da conta', exact: true }))
  await expect(page).toHaveURL(/\/entrar/)
  await expect(page.getByLabel('E-mail')).toBeVisible()

  /** Tudo o que o navegador guarda para o app, como texto. */
  const guardado = () =>
    page.evaluate(async () => {
      const textos = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })]
      textos.push(document.cookie)
      for (const nome of await caches.keys()) {
        const pedidos = await (await caches.open(nome)).keys()
        textos.push(...pedidos.map((pedido) => pedido.url))
      }
      for (const { name } of await indexedDB.databases()) {
        const banco = await new Promise<IDBDatabase>((pronto, falhou) => {
          const pedido = indexedDB.open(name!)
          pedido.onsuccess = () => pronto(pedido.result)
          pedido.onerror = () => falhou(pedido.error)
        })
        for (const tabela of banco.objectStoreNames) {
          const linhas = await new Promise<unknown[]>((pronto, falhou) => {
            const pedido = banco.transaction(tabela).objectStore(tabela).getAll()
            pedido.onsuccess = () => pronto(pedido.result)
            pedido.onerror = () => falhou(pedido.error)
          })
          textos.push(`${name}/${tabela}: ${JSON.stringify(linhas)}`)
        }
        banco.close()
      }
      return textos.join('\n')
    })
  const restos = await guardado()
  expect(restos).not.toContain('Segredo')
  expect(restos).not.toContain(email)
  if (uid) expect(restos).not.toContain(uid)

  // Aberto de novo sem rede, só há a tela de entrada.
  noAr = false
  await context.setOffline(true)
  await page.goto('/tarefas')
  await expect(page.getByLabel('E-mail')).toBeVisible(ABERTURA_SEM_REDE)
  await expect(page.getByText('Segredo')).toHaveCount(0)
  noAr = true
  await context.setOffline(false)

  // Outra conta no mesmo aparelho não herda as escolhas da anterior.
  await signUpAndEnter(page, uniqueEmail('outra'))
  await page.goto('/tarefas')
  await expect(page.locator('#coluna-doing')).toContainText('Em andamento')
})
