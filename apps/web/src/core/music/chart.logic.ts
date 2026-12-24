/**
 * Leitor de cifra (ADR-092). Aceita os dois jeitos comuns de escrever: acordes em uma linha acima da
 * letra, ou entre colchetes no meio dela (ChordPro). O texto guardado nunca muda: tom e quebra de
 * linha são só da exibição.
 */

export interface ChartSegment {
  chord: string
  text: string
}

export type ChartLine =
  | { kind: 'section'; text: string }
  | { kind: 'tab'; text: string }
  | { kind: 'blank' }
  /** Grupos que não quebram no meio: uma palavra, com os acordes que caem nela. */
  | { kind: 'line'; words: ChartSegment[][] }

const CHORD =
  /^\(?[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-|[#b]?\d+|\/\d+|\([^()\s]*\))*(?:\/[A-G][#b]?)?\)?$/
/** Marcas que aparecem em linhas de acordes sem serem acordes: compasso, repetição e parênteses. */
const CHORD_LINE_MARK = /^(?:\|+|%|-|\(|\)|\(?\d+x\)?|\(?x\d+\)?)$/i
const TAB_LINE = /^\s*(?:[A-Ga-g][#b]?)?\s*\|.*-{2,}/
const DIRECTIVE = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i

const SECTION_NAMES: Record<string, string> = {
  start_of_chorus: 'Refrão',
  soc: 'Refrão',
  chorus: 'Refrão',
  start_of_verse: 'Verso',
  sov: 'Verso',
  start_of_bridge: 'Ponte',
  sob: 'Ponte',
}

export function isChord(token: string): boolean {
  return CHORD.test(token)
}

function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/)
  return tokens.some(isChord) && tokens.every((t) => isChord(t) || CHORD_LINE_MARK.test(t))
}

/** Separa em palavras, para a linha quebrar só entre elas. */
function toWords(segments: ChartSegment[]): ChartSegment[][] {
  const words: ChartSegment[][] = []
  let word: ChartSegment[] = []
  for (const segment of segments) {
    const pieces = segment.text.split(/(?<=\s)(?=\S)/)
    pieces.forEach((text, index) => {
      word.push({ chord: index === 0 ? segment.chord : '', text })
      if (text === '' || /\s$/.test(text)) {
        words.push(word)
        word = []
      }
    })
  }
  if (word.length) words.push(word)
  return words
}

/** Linha de acordes, com a letra logo abaixo (ou sem letra): cada acorde fica na sua coluna. */
function mergeColumns(chords: string, lyric: string): ChartSegment[] {
  const marks = [...chords.matchAll(/\S+/g)]
  const segments: ChartSegment[] = []
  const lead = lyric.slice(0, marks[0]!.index)
  if (lead.trim()) segments.push({ chord: '', text: lead })
  marks.forEach((mark, index) => {
    segments.push({
      chord: mark[0],
      text: lyric.slice(mark.index, marks[index + 1]?.index),
    })
  })
  return segments
}

function inlineSegments(line: string): ChartSegment[] {
  const segments: ChartSegment[] = []
  let chord = ''
  let last = 0
  for (const match of line.matchAll(/\[([^\]]*)\]/g)) {
    if (!isChord(match[1]!)) continue
    const text = line.slice(last, match.index)
    if (chord || text) segments.push({ chord, text })
    chord = match[1]!
    last = match.index + match[0].length
  }
  segments.push({ chord, text: line.slice(last) })
  return segments
}

export function parseChart(source: string): ChartLine[] {
  const lines = source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').trimEnd().split('\n')
  const result: ChartLine[] = []
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index]!.trimEnd()
    if (!line.trim()) {
      result.push({ kind: 'blank' })
      continue
    }
    const directive = DIRECTIVE.exec(line)
    if (directive) {
      const name = directive[1]!.toLowerCase()
      const text = ['comment', 'c'].includes(name)
        ? directive[2]
        : SECTION_NAMES[name] && (directive[2] || SECTION_NAMES[name])
      if (text) result.push({ kind: 'section', text })
      continue
    }
    if (TAB_LINE.test(line)) {
      result.push({ kind: 'tab', text: line })
      continue
    }
    // "[Intro] C G" ou "[Refrão]": colchete que não é acorde abre uma parte.
    const section = /^\s*\[([^\]]+)\]/.exec(line)
    if (section && !isChord(section[1]!.trim())) {
      result.push({ kind: 'section', text: section[1]!.trim() })
      line = line.slice(section[0].length)
      if (!line.trim()) continue
    }
    if (isChordLine(line)) {
      const next = lines[index + 1] ?? ''
      const hasLyric =
        next.trim() !== '' && !isChordLine(next) && !TAB_LINE.test(next) && !/^\s*[[{]/.test(next)
      result.push({ kind: 'line', words: toWords(mergeColumns(line, hasLyric ? next : '')) })
      if (hasLyric) index += 1
      continue
    }
    result.push({ kind: 'line', words: toWords(inlineSegments(line)) })
  }
  return result
}

const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** Nome de cada nota no app, de dó a si. */
export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

/** Posição da nota na escala, de 0 (dó) a 11 (si). */
export function noteIndex(name: string): number {
  const shift = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0
  return (NATURAL[name[0]!]! + shift + 12) % 12
}

/**
 * Muda o tom de um acorde. Marcas que não são acordes ficam iguais.
 * shortcut: usa um nome fixo por nota (C#, Eb, F#, G#, Bb), sem olhar a tonalidade; trocar se for
 * preciso escrever, por exemplo, Db em Láb maior.
 */
export function transposeChord(chord: string, semitones: number): string {
  if (semitones % 12 === 0 || !isChord(chord)) return chord
  return chord.replace(
    /(^\(?|\/)([A-G][#b]?)/g,
    (_, before: string, note: string) =>
      before + NOTE_NAMES[(((noteIndex(note) + semitones) % 12) + 12) % 12]!,
  )
}

/** Identificador da faixa em um link ou URI do Spotify. Nulo quando não é uma faixa. */
export function spotifyTrackIdFrom(input: string): string | null {
  const match =
    /^(?:https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})(?:[?#/].*)?$/i.exec(
      input.trim(),
    )
  return match?.[1] ?? null
}
