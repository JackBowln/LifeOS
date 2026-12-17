import { describe, expect, it } from 'vitest'
import { resolveFirebaseMode } from './mode'

describe('resolveFirebaseMode', () => {
  it('usa emuladores quando habilitados, mesmo sem credenciais', () => {
    expect(
      resolveFirebaseMode({ useEmulators: true, apiKey: undefined, projectId: undefined }),
    ).toBe('emulator')
  })

  it('usa projeto remoto somente com chave e projeto', () => {
    expect(resolveFirebaseMode({ useEmulators: false, apiKey: 'k', projectId: 'p' })).toBe('remote')
    expect(resolveFirebaseMode({ useEmulators: false, apiKey: 'k', projectId: undefined })).toBe(
      'unavailable',
    )
    expect(resolveFirebaseMode({ useEmulators: false, apiKey: undefined, projectId: 'p' })).toBe(
      'unavailable',
    )
  })

  it('sem configuração, o app segue em modo local (indisponível), sem erro global', () => {
    expect(resolveFirebaseMode({ useEmulators: false, apiKey: '', projectId: '' })).toBe(
      'unavailable',
    )
  })
})
