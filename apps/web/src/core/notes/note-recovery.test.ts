import { describe, expect, it } from 'vitest'
import {
  clearUserDrafts,
  countUnsavedDrafts,
  createRecoveryStore,
  type RecoveryStorage,
} from './note-recovery'

/** Armazenamento em memória, com opção de falhar para simular navegador bloqueado. */
function memoryStorage(
  options: { fail?: boolean } = {},
): RecoveryStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get length() {
      return data.size
    },
    key(index) {
      return [...data.keys()][index] ?? null
    },
    getItem(key) {
      if (options.fail) throw new Error('bloqueado')
      return data.get(key) ?? null
    },
    setItem(key, value) {
      if (options.fail) throw new Error('cheio')
      data.set(key, value)
    },
    removeItem(key) {
      if (options.fail) throw new Error('bloqueado')
      data.delete(key)
    },
  }
}

const FIELDS = { title: 'Ideia', tags: ['casa'], body: 'texto' }

describe('cópia de recuperação de notas', () => {
  it('guarda e lê o último texto da nota', () => {
    const store = createRecoveryStore(memoryStorage(), 'uid-a/ws-1')
    store.write('nota-1', FIELDS, '2026-12-18T10:00:00.000Z')
    expect(store.read('nota-1')).toEqual({
      fields: FIELDS,
      savedAt: '2026-12-18T10:00:00.000Z',
    })
    store.remove('nota-1')
    expect(store.read('nota-1')).toBeNull()
  })

  it('separa conta e espaço: outra conta não lê o rascunho', () => {
    const storage = memoryStorage()
    createRecoveryStore(storage, 'uid-a/ws-1').write('nota-1', FIELDS, 'x')
    expect(createRecoveryStore(storage, 'uid-b/ws-1').read('nota-1')).toBeNull()
    expect(createRecoveryStore(storage, 'uid-a/ws-2').read('nota-1')).toBeNull()
  })

  it('valor corrompido ou com formato errado vira ausência, não erro', () => {
    const storage = memoryStorage()
    storage.setItem('lifeos.notas.rascunho.v1:uid-a/ws-1:nota-1', '{não é json')
    storage.setItem(
      'lifeos.notas.rascunho.v1:uid-a/ws-1:nota-2',
      JSON.stringify({ fields: { title: 1 }, savedAt: 'x' }),
    )
    const store = createRecoveryStore(storage, 'uid-a/ws-1')
    expect(store.read('nota-1')).toBeNull()
    expect(store.read('nota-2')).toBeNull()
  })

  it('lista só os rascunhos da conta e do espaço atuais', () => {
    const storage = memoryStorage()
    createRecoveryStore(storage, 'uid-a/ws-1').write('nota-1', FIELDS, 'x')
    createRecoveryStore(storage, 'uid-a/ws-1').write('local-9', FIELDS, 'y')
    createRecoveryStore(storage, 'uid-b/ws-1').write('nota-2', FIELDS, 'z')
    const listed = createRecoveryStore(storage, 'uid-a/ws-1').list()
    expect(listed.map((entry) => entry.noteKey).sort()).toEqual(['local-9', 'nota-1'])
  })

  it('armazenamento bloqueado ou cheio não derruba a tela', () => {
    const store = createRecoveryStore(memoryStorage({ fail: true }), 'uid-a/ws-1')
    expect(() => store.write('nota-1', FIELDS, 'x')).not.toThrow()
    expect(store.read('nota-1')).toBeNull()
    expect(() => store.remove('nota-1')).not.toThrow()
    expect(() => createRecoveryStore(null, 'uid-a/ws-1').write('n', FIELDS, 'x')).not.toThrow()
  })

  it('saída conta e limpa só os rascunhos da própria conta, em todos os espaços', () => {
    const storage = memoryStorage()
    createRecoveryStore(storage, 'uid-a/ws-1').write('nota-1', FIELDS, '2026-12-18T10:00:00.000Z')
    createRecoveryStore(storage, 'uid-a/ws-2').write('local-2', FIELDS, '2026-12-18T10:00:00.000Z')
    createRecoveryStore(storage, 'uid-b/ws-1').write('nota-3', FIELDS, '2026-12-18T10:00:00.000Z')

    expect(countUnsavedDrafts(storage, 'uid-a')).toBe(2)
    clearUserDrafts(storage, 'uid-a')
    expect(countUnsavedDrafts(storage, 'uid-a')).toBe(0)
    expect(createRecoveryStore(storage, 'uid-b/ws-1').read('nota-3')).not.toBeNull()
  })

  it('sem armazenamento, contagem é zero e limpeza não falha', () => {
    expect(countUnsavedDrafts(null, 'uid-a')).toBe(0)
    expect(() => clearUserDrafts(null, 'uid-a')).not.toThrow()
  })
})
