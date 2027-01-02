import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { abrirAbaDaCasa, signUpAndEnter, uidOf, uniqueEmail } from './fixtures'

const RAIZ = join(import.meta.dirname, '../../..')
const EXEMPLO = join(RAIZ, 'tools/exemplos/casa6.json')

/** Roda a ferramenta do ensaio, que só escreve no emulador. */
function migrar(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    'node',
    [join(RAIZ, 'tools/migrar-casa.mjs'), ...args],
    { encoding: 'utf8', env: { ...process.env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080' } },
  )
  return { status, saida: stdout + stderr }
}

test('Ensaio da migração da Casa 6: importa, repete, desfaz e restaura (LIFE-64)', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const pasta = mkdtempSync(join(tmpdir(), 'lifeos-casa6-'))
  try {
    const email = uniqueEmail('migracao')
    await signUpAndEnter(page, email)
    await page.goto('/casa')
    await expect(page.getByText('Carregando a Casa…')).toBeHidden()
    const espaco = `personal-${await uidOf(page, email)}`
    const destino = ['--espaco', espaco, '--conta', 'ensaio']
    const relatorio = join(pasta, 'relatorio.json')

    const primeira = migrar('importar', EXEMPLO, ...destino, '--relatorio', relatorio)
    expect(primeira.status, primeira.saida).toBe(0)
    expect(primeira.saida).toContain('Diferenças: 0.')
    // Nomes e valores só no relatório.
    expect(primeira.saida).not.toContain('Ana')
    const { checks } = JSON.parse(readFileSync(relatorio, 'utf8')) as { checks: unknown[] }
    expect(checks).toContainEqual({ kind: 'saldo', key: 'caio', before: -1913, after: -1913 })

    // O app lê o que foi importado, com as próprias regras e contas.
    await abrirAbaDaCasa(page, 'Acertos')
    await expect(page.getByText(/Caio paga .*10[,.]70 a Bruno/)).toBeVisible()
    await expect(page.getByText(/Caio paga .*8[,.]43 a Ana/)).toBeVisible()

    expect(migrar('importar', EXEMPLO, ...destino).saida).toContain('Novos: 0.')

    expect(migrar('desfazer', EXEMPLO, ...destino).saida).toContain('depois: 0.')
    await expect(page.getByText(/Caio paga/)).toHaveCount(0)
    expect(migrar('importar', EXEMPLO, ...destino).status).toBe(0)
    await expect(page.getByText(/Caio paga .*10[,.]70 a Bruno/)).toBeVisible()

    const noRepositorio = migrar('importar', EXEMPLO, '--relatorio', join(RAIZ, 'relatorio.json'))
    expect(noRepositorio.saida).toContain('não pode ficar no repositório')
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
})
