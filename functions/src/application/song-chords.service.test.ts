import { describe, expect, it, vi } from 'vitest'
import { SongChordsSchema } from '@lifeos/contracts'
import { chordsFileOf, toChordName, toSongParts } from '../domain/song-chords'
import { findSongChords } from './song-chords.service'

const ID = '4uLU6hMCjMI75M1A2tKUQC'

describe('acordes da base', () => {
  it.each([
    ['Fsmin', 'F#m'],
    ['Cs', 'C#'],
    ['Csus4', 'Csus4'],
    ['Cssus4', 'C#sus4'],
    ['Bbmin7', 'Bbm7'],
    ['Dmaj7', 'Dmaj7'],
    ['Asno3d', 'A#5'],
    ['Csmin/Gs', 'C#m/G#'],
    ['Amin7/G', 'Am7/G'],
    ['Emajs9', 'Emaj#9'],
    ['Cs/', 'C#'],
    ['A13b', 'A13b'],
  ])('escreve %s como %s', (source, name) => expect(toChordName(source)).toBe(name))

  it('separa as partes numeradas e aceita faixa sem partes', () => {
    expect(toSongParts('<intro_1> <verse_2> C Fs <chorus_1> G')).toEqual([
      { kind: 'verse', number: 2, chords: ['C', 'F#'] },
      { kind: 'chorus', number: 1, chords: ['G'] },
    ])
    expect(toSongParts('C G')).toEqual([{ kind: null, number: null, chords: ['C', 'G'] }])
  })

  it('usa arquivos diferentes para prefixos que só mudam a caixa', () => {
    expect(chordsFileOf('0a')).toBe('private/chords/v1/3061.json.gz')
    expect(chordsFileOf('0A')).toBe('private/chords/v1/3041.json.gz')
  })

  it('entrega os acordes só a contas da lista, sem ler o arquivo para as outras', async () => {
    const readFile = vi.fn(async () => ({ [ID]: '<verse_1> C G' }))
    for (const allowedUids of ['', ' , ', 'outra', 'dono2']) {
      expect(await findSongChords({ allowedUids, readFile }, 'dono', ID)).toEqual({
        status: 'unavailable',
      })
    }
    expect(readFile).not.toHaveBeenCalled()
    const found = await findSongChords({ allowedUids: 'outra, dono', readFile }, 'dono', ID)
    expect(SongChordsSchema.parse(found)).toEqual({
      status: 'found',
      parts: [{ kind: 'verse', number: 1, chords: ['C', 'G'] }],
    })
  })

  it('distingue faixa ausente de base não instalada', async () => {
    const find = (songs: Record<string, string> | null) =>
      findSongChords({ allowedUids: 'dono', readFile: async () => songs }, 'dono', ID)
    expect(await find({})).toEqual({ status: 'not_found' })
    expect(await find(null)).toEqual({ status: 'unavailable' })
  })
})
