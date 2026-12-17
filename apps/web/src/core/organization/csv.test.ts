import { describe, expect, it } from 'vitest'
import { detectDelimiter, parseCsv, spreadsheetSafe, writeCsv } from './csv'

describe('csv', () => {
  it('lê aspas, aspas escapadas e quebra de linha dentro do campo', () => {
    const rows = parseCsv('nome,obs\r\n"Silva, J.","disse ""oi""\nagora"\r\n')
    expect(rows).toEqual([
      ['nome', 'obs'],
      ['Silva, J.', 'disse "oi"\nagora'],
    ])
  })

  it('detecta ponto e vírgula quando é o separador mais usado', () => {
    expect(detectDelimiter('nome;valor;nota\n1;2;3')).toBe(';')
    expect(detectDelimiter('nome,valor\n1,2')).toBe(',')
    const rows = parseCsv('a;b\n1;"2;3"')
    expect(rows).toEqual([
      ['a', 'b'],
      ['1', '2;3'],
    ])
  })

  it('ignora BOM e linhas totalmente vazias', () => {
    expect(parseCsv('\uFEFFtitulo\n\n\nabc\n')).toEqual([['titulo'], ['abc']])
  })

  it('protege células que começam com fórmula', () => {
    expect(spreadsheetSafe('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`)
    expect(spreadsheetSafe('+1')).toBe(`'+1`)
    expect(spreadsheetSafe('-soma')).toBe(`'-soma`)
    expect(spreadsheetSafe('@x')).toBe(`'@x`)
    expect(spreadsheetSafe('normal')).toBe('normal')
  })

  it('escreve com BOM e volta igual ao ler (round-trip)', () => {
    const rows = [
      ['Título', 'Obs'],
      ['Álbum, "raro"', 'linha 1\nlinha 2'],
    ]
    const text = writeCsv(rows)
    expect(text.startsWith('\uFEFF')).toBe(true)
    expect(parseCsv(text)).toEqual(rows)
  })
})
