import shapesUrl from './chord-shapes.json?url'
import { isChord, NOTE_NAMES, noteIndex, transposeChord, type ChartLine } from './chart.logic'

/** Formas dos acordes no violão (ADR-129): afinação padrão, uma posição por acorde. */

export interface ChordShape {
  /** Da 6ª à 1ª corda: -1 muda, 0 solta; as demais contam a partir de `baseFret`. */
  frets: number[]
  /** Dedo de cada corda, de 1 (indicador) a 4 (mínimo); 0 sem dedo. */
  fingers: number[]
  baseFret: number
  barres: number[]
}

/** Uma entrada por nota, de dó a si, com as formas pelo tipo do acorde. */
export type ChordShapes = Record<string, ChordShape>[]

let loading: Promise<ChordShapes> | undefined

/**
 * Baixa as formas na primeira cifra aberta. É um arquivo à parte, e não um módulo: assim ele fica
 * fora do que o app guarda ao instalar, e uma falha pode ser tentada de novo.
 */
export function loadChordShapes(): Promise<ChordShapes> {
  loading ??= fetch(shapesUrl)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Formas dos acordes: ${response.status}`)
      return ((await response.json()) as { shapes: ChordShapes }).shapes
    })
    .catch((cause: unknown) => {
      loading = undefined
      throw cause
    })
  return loading
}

const TYPE_NAMES: Record<string, string> = {
  '': 'major',
  m: 'minor',
  '7M': 'maj7',
  M7: 'maj7',
  º: 'dim',
  '°': 'dim',
  ø: 'm7b5',
  '+': 'aug',
  '4': 'sus4',
}

/** Tira os parênteses que envolvem o acorde, ou metade deles: "(Am", "G)". */
function bareChord(chord: string): string {
  const bare = chord.replace(/^\(/, '')
  const opened = bare.split('(').length
  return bare.split(')').length > opened ? bare.replace(/\)$/, '') : bare
}

/** Nota, tipo e baixo, com os nomes que a base usa. */
function identify(chord: string): { root: number; type: string } | null {
  const match = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(chord)
  if (!match) return null
  const [, root, suffix, bass] = match
  // "m7(b5)" é só outra escrita de "m7b5". Já "C(9)" não é "C9": número sem alteração fica como está.
  const plain = suffix!.replace(/\(([#b]\d+)\)/g, '$1')
  const type = bass ? `${plain}/${NOTE_NAMES[noteIndex(bass)]!}` : (TYPE_NAMES[plain] ?? plain)
  return { root: noteIndex(root!), type }
}

/** Forma do acorde, ou nulo quando a base não tem esse acorde exato. Nunca aproxima. */
export function shapeOf(shapes: ChordShapes, chord: string): ChordShape | null {
  const id = identify(chord)
  const row = id && shapes[id.root]
  return row && Object.hasOwn(row, id.type) ? row[id.type]! : null
}

/** Acordes da cifra, sem repetição, na ordem em que aparecem. */
export function chordsIn(lines: readonly ChartLine[]): string[] {
  const chords = lines.flatMap((line) =>
    line.kind === 'line' ? line.words.flat().map(({ chord }) => chord) : [],
  )
  return [...new Set(chords.filter(isChord).map(bareChord))]
}

const fretOf = (shape: ChordShape, fret: number): number => fret + shape.baseFret - 1

/** A forma em palavras, da 6ª à 1ª corda. */
export function describeShape(shape: ChordShape): string {
  const strings = shape.frets.map((fret, index) => {
    const string = `${6 - index}ª`
    if (fret < 0) return `${string} muda`
    return fret === 0 ? `${string} solta` : `${string} casa ${fretOf(shape, fret)}`
  })
  const barres = shape.barres.map((fret) => `pestana na casa ${fretOf(shape, fret)}`)
  return [...strings, ...barres].join(', ')
}

const EASY = new Set(
  ['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em', 'A7', 'B7', 'C7', 'D7', 'E7', 'G7'].map((chord) =>
    JSON.stringify(identify(chord)),
  ),
)
const CAPO_MAX = 7

/**
 * Casa do capotraste que deixa menos acordes fora da lista fácil; em empate, a menor.
 * Nulo quando nenhuma melhora. O som não muda: as formas descem o que o capotraste sobe.
 */
export function suggestCapo(chords: readonly string[]): number | null {
  const hardWith = (capo: number) =>
    chords.filter((chord) => !EASY.has(JSON.stringify(identify(transposeChord(chord, -capo)))))
      .length
  let best: number | null = null
  let fewest = hardWith(0)
  for (let capo = 1; capo <= CAPO_MAX; capo += 1) {
    const hard = hardWith(capo)
    if (hard < fewest) {
      best = capo
      fewest = hard
    }
  }
  return best
}
