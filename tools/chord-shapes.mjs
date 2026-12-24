/**
 * Gera apps/web/src/core/music/chord-shapes.json a partir do chords-db (MIT), baixado à parte:
 *
 *   npm pack @tombatossals/chords-db@0.5.1 && tar xzf tombatossals-chords-db-0.5.1.tgz
 *   node tools/chord-shapes.mjs package
 *
 * Guarda uma posição por acorde: a primeira cujas notas batem com o nome. A base tem algumas erradas,
 * e um desenho errado é pior que nenhum.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = process.argv[2]
if (!source) throw new Error('Informe a pasta do pacote chords-db.')

const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const SOURCE_KEYS = ['C', 'Csharp', 'D', 'Eb', 'E', 'F', 'Fsharp', 'G', 'Ab', 'A', 'Bb', 'B']
/** Mi, lá, ré, sol, si, mi: da 6ª à 1ª corda. */
const OPEN_STRINGS = [40, 45, 50, 55, 59, 64]
/** Semitons de cada tipo, a partir da nota do acorde. Tipo fora daqui não entra. */
const INTERVALS = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7sus4': [0, 5, 7, 10],
  aug: [0, 4, 8],
  6: [0, 4, 7, 9],
  69: [0, 2, 4, 7, 9],
  7: [0, 4, 7, 10],
  '7b5': [0, 4, 6, 10],
  aug7: [0, 4, 8, 10],
  9: [0, 2, 4, 7, 10],
  '9b5': [0, 2, 4, 6, 10],
  aug9: [0, 2, 4, 8, 10],
  '7b9': [0, 1, 4, 7, 10],
  '7#9': [0, 3, 4, 7, 10],
  11: [0, 2, 4, 5, 7, 10],
  '9#11': [0, 2, 4, 6, 7, 10],
  13: [0, 2, 4, 5, 7, 9, 10],
  maj7: [0, 4, 7, 11],
  maj7b5: [0, 4, 6, 11],
  'maj7#5': [0, 4, 8, 11],
  maj9: [0, 2, 4, 7, 11],
  maj11: [0, 2, 4, 5, 7, 11],
  maj13: [0, 2, 4, 5, 7, 9, 11],
  m6: [0, 3, 7, 9],
  m69: [0, 2, 3, 7, 9],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  m9: [0, 2, 3, 7, 10],
  m11: [0, 2, 3, 5, 7, 10],
  mmaj7: [0, 3, 7, 11],
  mmaj7b5: [0, 3, 6, 11],
  mmaj9: [0, 2, 3, 7, 11],
  mmaj11: [0, 2, 3, 5, 7, 11],
  add9: [0, 2, 4, 7],
  madd9: [0, 2, 3, 7],
}

/** Só notas do acorde, com a terça (ou a que a substitui) e, no baixo invertido, o baixo pedido. */
function matchesName({ frets, fingers, baseFret, midi }, root, type, bass) {
  if (frets.length !== 6 || fingers.length !== 6) return false
  const notes = frets.flatMap((fret, string) =>
    fret < 0 ? [] : OPEN_STRINGS[string] + (fret && fret + baseFret - 1),
  )
  if ([...notes].sort().join() !== [...midi].sort().join()) return false
  const degrees = notes.map((note) => (note - root + 120) % 12)
  const expected = INTERVALS[type]
  const bassDegree = bass === undefined ? null : (NOTES.indexOf(bass) - root + 12) % 12
  if (bassDegree !== null && degrees[0] !== bassDegree) return false
  // Acorde de 3 notas precisa de todas; nos maiores, é comum faltar alguma, mas não a terça.
  const third = [4, 3].find((degree) => expected.includes(degree))
  const required = expected.length === 3 ? expected : third ? [third] : []
  return (
    degrees.every((degree) => expected.includes(degree) || degree === bassDegree) &&
    required.every((degree) => degrees.includes(degree))
  )
}

const { chords } = JSON.parse(readFileSync(join(source, 'lib/guitar.json'), 'utf8'))
const skipped = []
const shapes = SOURCE_KEYS.map((key, root) =>
  Object.fromEntries(
    chords[key].flatMap(({ suffix, positions }) => {
      const [prefix, sourceBass] = suffix.split('/')
      const bass = sourceBass === 'D#' ? 'Eb' : sourceBass
      const type = bass === undefined ? suffix : prefix === 'm' ? 'minor' : 'major'
      const found =
        INTERVALS[type] && positions.find((position) => matchesName(position, root, type, bass))
      if (found !== positions[0])
        skipped.push(`${NOTES[root]} ${suffix}${found ? ' (outra posição)' : ''}`)
      if (!found) return []
      const { frets, fingers, baseFret, barres } = found
      const name = bass === undefined ? suffix : `${prefix}/${bass}`
      return [[name, { frets, fingers, baseFret, barres }]]
    }),
  ),
)

const license = readFileSync(join(source, 'LICENSE'), 'utf8').trim()
const target = fileURLToPath(
  new URL('../apps/web/src/core/music/chord-shapes.json', import.meta.url),
)
const rows = shapes.map((row) => `    ${JSON.stringify(row)}`).join(',\n')
writeFileSync(
  target,
  `{\n  "license": ${JSON.stringify(`chords-db. ${license}`)},\n  "shapes": [\n${rows}\n  ]\n}\n`,
)
console.log(`${shapes.reduce((sum, row) => sum + Object.keys(row).length, 0)} acordes gravados.`)
console.log(`Primeira posição recusada em: ${skipped.join(', ')}`)
