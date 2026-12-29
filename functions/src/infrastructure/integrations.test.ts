import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { declaredParams } from 'firebase-functions/params'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as secrets from './integrations'

const { INTEGRATION_SECRET_NAMES } = secrets

const example = readFileSync(join(import.meta.dirname, '../../../apps/web/.env.example'), 'utf8')

describe('segredos das integrações', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('espaços e quebras de linha nas pontas são ignorados em todos (LIFE-115)', () => {
    for (const name of INTEGRATION_SECRET_NAMES) {
      vi.stubEnv(name, ' chave 1\n')
      expect(secrets[name].value(), name).toBe('chave 1')
    }
  })

  it('nenhum é registrado no projeto inteiro, o que travaria toda publicação (LIFE-116)', () => {
    expect(declaredParams).toEqual([])
  })

  it('cada segredo está documentado no .env.example, como comentário, sem valor', () => {
    for (const name of INTEGRATION_SECRET_NAMES) {
      expect(example).toMatch(new RegExp(`^# ${name}=`, 'm'))
    }
  })

  it('nenhum segredo usa o prefixo VITE_, que iria para o bundle do navegador', () => {
    for (const name of INTEGRATION_SECRET_NAMES) {
      expect(name.startsWith('VITE_')).toBe(false)
    }
  })
})
