import { existsSync, readFileSync } from 'node:fs'
import { CSP_LOG } from '../csp.ts'

/** Endereço que só o csp.spec.ts tenta carregar, para provar que o bloqueio funciona. */
export const BLOQUEIO_DE_TESTE = 'https://bloqueado.example.test'

/** Um bloqueio pode não quebrar a tela (uma capa que some), então a suíte inteira falha. */
export default function conferirCsp(): void {
  if (!existsSync(CSP_LOG)) return
  const inesperadas = new Set(
    readFileSync(CSP_LOG, 'utf8')
      .split('\n')
      .filter((linha) => linha && !linha.includes(BLOQUEIO_DE_TESTE)),
  )
  if (inesperadas.size) throw new Error(`A CSP bloqueou:\n${[...inesperadas].join('\n')}`)
}
