import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INTEGRATION_SECRET_NAMES } from './integrations'

const example = readFileSync(join(import.meta.dirname, '../../../apps/web/.env.example'), 'utf8')

describe('segredos das integrações', () => {
  it('cada segredo está documentado no .env.example, como comentário, sem valor', () => {
    for (const name of INTEGRATION_SECRET_NAMES) {
      expect(example).toMatch(new RegExp(`^# ${name}=\\s*$`, 'm'))
    }
  })

  it('nenhum segredo usa o prefixo VITE_, que iria para o bundle do navegador', () => {
    for (const name of INTEGRATION_SECRET_NAMES) {
      expect(name.startsWith('VITE_')).toBe(false)
    }
  })
})
