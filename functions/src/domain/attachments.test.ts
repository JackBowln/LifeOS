import { describe, expect, it } from 'vitest'
import {
  attachmentIdOf,
  orphanObjects,
  ORPHAN_MIN_AGE_MS,
  usedBytes,
  type StoredObject,
} from './attachments'

const NOW = new Date('2026-12-19T12:00:00.000Z')
const old = new Date(NOW.getTime() - ORPHAN_MIN_AGE_MS - 1000)
const young = new Date(NOW.getTime() - 60_000)

function object(id: string, created: Date, size = 100): StoredObject {
  return { name: `workspaces/ws1/attachments/${id}/arquivo.pdf`, size, created }
}

describe('limpeza de anexos (ADR-077)', () => {
  it('lê o id do caminho do anexo e recusa caminhos fora do formato', () => {
    expect(attachmentIdOf('workspaces/ws1/attachments/att_1/nota.pdf')).toBe('att_1')
    expect(attachmentIdOf('workspaces/ws1/attachments/att_1')).toBeNull()
    expect(attachmentIdOf('workspaces/ws1/notes/att_1/nota.pdf')).toBeNull()
  })

  it('soma os bytes de todos os objetos do espaço', () => {
    expect(usedBytes([object('a', old, 10), object('b', young, 32)])).toBe(42)
  })

  it('remove só o que é antigo e não é citado por nenhum item', () => {
    const objects = [object('citado', old), object('orfao', old), object('recente', young)]
    const removed = orphanObjects(objects, new Set(['citado']), NOW)
    expect(removed.map((item) => attachmentIdOf(item.name))).toEqual(['orfao'])
  })

  it('nunca remove arquivo de caminho desconhecido', () => {
    const stray: StoredObject = { name: 'workspaces/ws1/outra-pasta/x', size: 1, created: old }
    expect(orphanObjects([stray], new Set(), NOW)).toEqual([])
  })
})
