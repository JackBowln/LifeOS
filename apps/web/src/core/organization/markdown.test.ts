import { describe, expect, it } from 'vitest'
import { isSafeUrl, markdownBlocks } from './markdown'

describe('markdown seguro', () => {
  it('separa títulos, parágrafos e listas', () => {
    const blocks = markdownBlocks('# Ideias\n\nPrimeira linha\ncontinua aqui\n\n- um\n- dois')
    expect(blocks).toEqual([
      { kind: 'heading', level: 1, runs: [{ text: 'Ideias' }] },
      { kind: 'paragraph', runs: [{ text: 'Primeira linha continua aqui' }] },
      { kind: 'list', items: [[{ text: 'um' }], [{ text: 'dois' }]] },
    ])
  })

  it('negrito, itálico e código em linha', () => {
    const [block] = markdownBlocks('a **forte** e *leve* com `x+1`')
    expect(block).toEqual({
      kind: 'paragraph',
      runs: [
        { text: 'a ' },
        { text: 'forte', bold: true },
        { text: ' e ' },
        { text: 'leve', italic: true },
        { text: ' com ' },
        { text: 'x+1', code: true },
      ],
    })
  })

  it('texto com marcação de HTML continua texto, sem virar elemento', () => {
    const [block] = markdownBlocks('<img src=x onerror=alert(1)> **ok**')
    expect(block).toEqual({
      kind: 'paragraph',
      runs: [{ text: '<img src=x onerror=alert(1)> ' }, { text: 'ok', bold: true }],
    })
  })

  it('links só para http e https; outros esquemas viram texto', () => {
    const [safe] = markdownBlocks('[site](https://exemplo.com/a)')
    expect(safe).toEqual({
      kind: 'paragraph',
      runs: [{ text: 'site', href: 'https://exemplo.com/a' }],
    })
    const [unsafe] = markdownBlocks('[clique](javascript:alert(1))')
    expect(unsafe?.kind === 'paragraph' && unsafe.runs.every((run) => !run.href)).toBe(true)
    expect(unsafe?.kind === 'paragraph' && unsafe.runs.map((run) => run.text).join('')).toBe(
      '[clique](javascript:alert(1))',
    )
    expect(isSafeUrl('ftp://x.com')).toBe(false)
  })

  it('cerca de código é literal, sem interpretar marcação', () => {
    const blocks = markdownBlocks('```\n**não** # título\n```')
    expect(blocks).toEqual([{ kind: 'code', text: '**não** # título' }])
  })
})
