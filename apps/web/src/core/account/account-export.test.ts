import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildExport, type ExportSection } from './account-export'

const sections: ExportSection[] = [
  {
    name: 'Conta',
    folder: 'conta',
    part: { documents: [{ path: 'users/u', data: { displayName: 'Ana' } }], files: [] },
  },
  {
    name: 'Casa',
    folder: 'casa-ws1',
    part: {
      documents: [
        { path: 'workspaces/ws1', data: { name: 'Casa' } },
        { path: 'workspaces/ws1/notes/n1', data: { body: 'olá' } },
        { path: 'workspaces/ws1/notes/n1/history/1', data: { body: 'oi' } },
      ],
      files: ['workspaces/ws1/attachments/a1/foto.png', 'workspaces/ws1/attachments/a2/some.pdf'],
    },
  },
]

describe('exportação da conta', () => {
  it('junta dados, anexos e a lista do conteúdo, e diz o que faltou', async () => {
    const { content, missing } = await buildExport(
      sections,
      (path) =>
        path.endsWith('.pdf')
          ? Promise.reject(new Error('x'))
          : Promise.resolve(new Uint8Array([7, 8])),
      '02/01/2027 10:00',
    )
    const files = unzipSync(new Uint8Array(await content.arrayBuffer()))
    expect(Object.keys(files).sort()).toEqual([
      'CONTEUDO.txt',
      'casa-ws1/attachments/a1/foto.png',
      'casa-ws1/dados.json',
      'conta/dados.json',
    ])
    expect([...files['casa-ws1/attachments/a1/foto.png']!]).toEqual([7, 8])
    expect(JSON.parse(strFromU8(files['casa-ws1/dados.json']!))).toEqual(
      sections[1]!.part.documents,
    )
    expect(missing).toEqual(['workspaces/ws1/attachments/a2/some.pdf'])
    const list = strFromU8(files['CONTEUDO.txt']!)
    expect(list).toContain('Casa: 3 registros e 2 anexos')
    expect(list).toContain('notes/history: 1')
    expect(list).toContain('NÃO FOI POSSÍVEL BAIXAR')
  })
})
