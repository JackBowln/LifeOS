import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, rmSync } from 'node:fs'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { loadEnv, type Connect, type Plugin } from 'vite'

const HEADER = 'Content-Security-Policy'
const local = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Bloqueios vistos durante a suíte E2E, um por linha. Ela confere no fim. */
export const CSP_LOG = local('./node_modules/.tmp/csp-violacoes.jsonl')

/** A mesma política do Hosting: uma cópia envelheceria sem ninguém notar. */
function productionPolicy(): string {
  const { hosting } = JSON.parse(readFileSync(local('../../firebase.json'), 'utf8')) as {
    hosting: { headers: { headers: { key: string; value: string }[] }[] }
  }
  const header = hosting.headers.flatMap((rule) => rule.headers).find(({ key }) => key === HEADER)
  if (!header) throw new Error(`firebase.json não define ${HEADER}.`)
  return header.value
}

const EMULATORS = 'http://127.0.0.1:* http://localhost:*'

/** Aplica a CSP de produção nos servidores de desenvolvimento e de prévia (ADR-159). */
export function csp(): Plugin {
  const policy = productionPolicy()

  function serve(middlewares: Connect.Server, mode: string): void {
    const emulated = loadEnv(mode, local('.')).VITE_USE_FIREBASE_EMULATORS === 'true'
    const value = emulated
      ? policy.replace(/(connect-src|frame-src) /g, `$1 ${EMULATORS} `)
      : policy
    // Só o servidor da suíte mexe no registro: outro aberto ao lado o apagaria.
    const recording = process.env.E2E_CSP === '1'
    if (recording) rmSync(CSP_LOG, { force: true })
    middlewares.use((request, response, next) => {
      if (request.url === '/csp-relatorio') {
        let body = ''
        request.on('data', (chunk) => (body += chunk))
        request.on('end', () => {
          if (recording) appendFileSync(CSP_LOG, `${body.replaceAll('\n', ' ')}\n`)
          response.writeHead(204).end()
        })
        return
      }
      response.setHeader(HEADER, value)
      next()
    })
  }

  return {
    name: 'lifeos-csp',
    configureServer: (server) => serve(server.middlewares, server.config.mode),
    configurePreviewServer: (server) => serve(server.middlewares, server.config.mode),
    // O service worker guarda o index.html com os cabeçalhos da época e só o troca se o conteúdo
    // mudar. Sem esta marca, mudar só a política não chegaria a quem já usa o app.
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          name: 'csp-versao',
          content: createHash('sha256').update(policy).digest('hex').slice(0, 12),
        },
      },
    ],
  }
}
