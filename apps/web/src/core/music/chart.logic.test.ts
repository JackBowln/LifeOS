import { describe, expect, it } from 'vitest'
import { isChord, parseChart, spotifyTrackIdFrom, transposeChord } from './chart.logic'

/** Versos inventados para o teste. */
const only = (source: string) => {
  const line = parseChart(source)[0]
  if (line?.kind !== 'line') throw new Error(`esperava uma linha, veio ${line?.kind}`)
  return line.words
}

describe('acordes', () => {
  it('reconhece a escrita brasileira e a internacional', () => {
    for (const chord of 'C Am F#m Bb7 C7M Am7(b5) E7(9) D7/9 Bm7/F# Gsus4 Cadd9 B° Dm7(9/11) A4/7 Fmaj7 (C G)'.split(
      ' ',
    ))
      expect(isChord(chord), chord).toBe(true)
  })

  it('palavra não é acorde', () => {
    for (const word of ['Amor', 'Era', 'De', 'Cada', 'H', 'Bem', 'Fim', 'Intro', ''])
      expect(isChord(word), word).toBe(false)
  })
})

describe('leitura da cifra', () => {
  it('põe cada acorde sobre a sílaba da coluna, sem partir a palavra', () => {
    expect(only('C     G\nBarco na água')).toEqual([
      [{ chord: 'C', text: 'Barco ' }],
      [{ chord: 'G', text: 'na ' }],
      [{ chord: '', text: 'água' }],
    ])
    expect(only('   Am\nBarco')).toEqual([
      [
        { chord: '', text: 'Bar' },
        { chord: 'Am', text: 'co' },
      ],
    ])
  })

  it('acordes depois do fim da letra e linha só de acordes não se perdem', () => {
    const chords = (source: string) =>
      only(source)
        .flat()
        .map((segment) => segment.chord)
    expect(chords('C    G    Am\nMar')).toEqual(['C', 'G', 'Am'])
    expect(chords('| C  G | (2x)')).toEqual(['|', 'C', 'G', '|', '(2x)'])
  })

  it('lê ChordPro e ignora diretivas que não são de exibição', () => {
    const lines = parseChart('{title: Teste}\n{soc}\n[C]Barco na [G7]água\n{eoc}')
    expect(lines).toEqual([
      { kind: 'section', text: 'Refrão' },
      {
        kind: 'line',
        words: [
          [{ chord: 'C', text: 'Barco ' }],
          [{ chord: '', text: 'na ' }],
          [{ chord: 'G7', text: 'água' }],
        ],
      },
    ])
  })

  it('parte entre colchetes vira título, e o resto da linha continua', () => {
    const lines = parseChart('[Intro] C G\n\n[Refrão]\nLetra simples')
    expect(lines.map((line) => line.kind)).toEqual(['section', 'line', 'blank', 'section', 'line'])
    expect(lines[0]).toEqual({ kind: 'section', text: 'Intro' })
  })

  it('tablatura fica como foi escrita', () => {
    expect(parseChart('e|--3--2-|')).toEqual([{ kind: 'tab', text: 'e|--3--2-|' }])
  })
})

describe('troca de tom', () => {
  it('muda a nota e o baixo, preserva o resto', () => {
    expect(transposeChord('Bm7/F#', 2)).toBe('C#m7/G#')
    expect(transposeChord('D7/9', -2)).toBe('C7/9')
    expect(transposeChord('Am7(b5)', 1)).toBe('Bbm7(b5)')
    expect(transposeChord('Cb', -1)).toBe('Bb')
    expect(transposeChord('B', 1)).toBe('C')
  })

  it('zero, doze e marcas de repetição não mudam nada', () => {
    expect(transposeChord('Db', 0)).toBe('Db')
    expect(transposeChord('Db', 12)).toBe('Db')
    expect(transposeChord('(2x)', 3)).toBe('(2x)')
  })
})

describe('link do Spotify', () => {
  const ID = '4uLU6hMCjMI75M1A2tKUQC'
  it('aceita link, link com idioma e URI', () => {
    expect(spotifyTrackIdFrom(` https://open.spotify.com/track/${ID}?si=abc `)).toBe(ID)
    expect(spotifyTrackIdFrom(`https://open.spotify.com/intl-pt/track/${ID}`)).toBe(ID)
    expect(spotifyTrackIdFrom(`spotify:track:${ID}`)).toBe(ID)
  })
  it('recusa álbum, outro site e texto solto', () => {
    expect(spotifyTrackIdFrom(`https://open.spotify.com/album/${ID}`)).toBeNull()
    expect(spotifyTrackIdFrom(`https://exemplo.test/track/${ID}`)).toBeNull()
    expect(spotifyTrackIdFrom('Asa Branca')).toBeNull()
  })
})
