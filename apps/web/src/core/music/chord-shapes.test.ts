import { afterEach, describe, expect, it, vi } from 'vitest'
import { NOTE_NAMES, parseChart, transposeChord } from './chart.logic'
import data from './chord-shapes.json'
import {
  chordsIn,
  describeShape,
  loadChordShapes,
  shapeOf,
  suggestCapo,
  type ChordShapes,
} from './chord-shapes'

const shapes = data.shapes as unknown as ChordShapes
const OPEN = [4, 9, 2, 7, 11, 4]

describe('formas dos acordes (LIFE-79)', () => {
  it('toda forma tem 6 cordas, casas e dedos válidos', () => {
    expect(shapes).toHaveLength(12)
    for (const shape of shapes.flatMap((row) => Object.values(row))) {
      expect(shape.frets).toHaveLength(6)
      expect(shape.fingers).toHaveLength(6)
      expect(shape.frets.every((fret) => fret >= -1 && fret <= 4)).toBe(true)
      expect(shape.fingers.every((finger) => finger >= 0 && finger <= 4)).toBe(true)
      expect(shape.barres.every((fret) => shape.frets.includes(fret))).toBe(true)
      expect(shape.baseFret).toBeGreaterThan(0)
    }
  })

  it.each([
    ['', [0, 4, 7]],
    ['m', [0, 3, 7]],
    ['7', [0, 4, 7, 10]],
    ['m7', [0, 3, 7, 10]],
    ['7M', [0, 4, 7, 11]],
  ])('acorde "%s" soa com as notas certas nos 12 tons', (suffix, degrees) => {
    NOTE_NAMES.forEach((name, root) => {
      const shape = shapeOf(shapes, name + suffix)!
      const notes = shape.frets.flatMap((fret, string) =>
        fret < 0 ? [] : (OPEN[string]! + (fret && fret + shape.baseFret - 1) - root + 24) % 12,
      )
      expect(
        notes.every((note) => degrees.includes(note)),
        name + suffix,
      ).toBe(true)
      expect(notes, name + suffix).toContain(degrees[1])
    })
  })

  it('acha o mesmo acorde escrito de outro jeito', () => {
    const same = (a: string, b: string) => {
      expect(shapeOf(shapes, a), a).not.toBeNull()
      expect(shapeOf(shapes, a), a).toBe(shapeOf(shapes, b))
    }
    same('Db', 'C#')
    same('A#m', 'Bbm')
    same('G#7', 'Ab7')
    same('C7M', 'Cmaj7')
    same('Bº', 'Bdim')
    same('Bø', 'Bm7(b5)')
    same('D4', 'Dsus4')
    same('E/D#', 'E/Eb')
  })

  it('sem forma exata, não aproxima', () => {
    for (const chord of ['D7/A', 'C(9)', 'G7(13)', 'Cconstructor', 'x'])
      expect(shapeOf(shapes, chord), chord).toBeNull()
    // Formas da base com notas erradas ficaram de fora ou foram trocadas pela próxima correta.
    expect(shapeOf(shapes, 'Am/G#')?.frets).not.toEqual([-1, -1, 4, 5, 5, 5])
  })

  it('lista os acordes da cifra sem repetir nem incluir marcas', () => {
    const chart = '[Refrão]\nC  | (Am  G)  C7(b9) 2x\nletra\n\nCom [C]mais [F]letra\ne|--3--|'
    expect(chordsIn(parseChart(chart))).toEqual(['C', 'Am', 'G', 'C7(b9)', 'F'])
  })

  it('descreve a forma em palavras, com a casa real', () => {
    expect(describeShape(shapeOf(shapes, 'C')!)).toBe(
      '6ª muda, 5ª casa 3, 4ª casa 2, 3ª solta, 2ª casa 1, 1ª solta',
    )
    expect(
      describeShape({ frets: [1, 3, 3, 1, 1, 1], fingers: [], baseFret: 4, barres: [1] }),
    ).toBe('6ª casa 4, 5ª casa 6, 4ª casa 6, 3ª casa 4, 2ª casa 4, 1ª casa 4, pestana na casa 4')
  })
})

describe('capotraste (LIFE-79)', () => {
  it('sugere a menor casa que deixa menos acordes difíceis', () => {
    const chords = ['F', 'Bb', 'C', 'Dm']
    expect(suggestCapo(chords)).toBe(3)
    expect(chords.map((chord) => transposeChord(chord, -3))).toEqual(['D', 'G', 'A', 'Bm'])
    // Casas 1 (G), 3 (F), 4 (E)...: em empate, fica a primeira.
    expect(suggestCapo(['G#'])).toBe(1)
  })

  it('não sugere quando já é fácil ou nada melhora', () => {
    expect(suggestCapo(['G', 'D', 'Em', 'C'])).toBeNull()
    expect(suggestCapo(['C7(b9)'])).toBeNull()
    expect(suggestCapo([])).toBeNull()
  })
})

describe('carga das formas (LIFE-79)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uma falha pode ser tentada de novo, e o arquivo é baixado uma vez só', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(data)))
    vi.stubGlobal('fetch', fetchMock)
    await expect(loadChordShapes()).rejects.toThrow('503')
    expect(await loadChordShapes()).toHaveLength(12)
    await loadChordShapes()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
