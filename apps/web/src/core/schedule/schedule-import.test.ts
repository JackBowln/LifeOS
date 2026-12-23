import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/core/organization/csv'
import { IMPORT_ROWS_MAX, planSchedule, type SchedulePlan } from './schedule-import'

const TODAY = '2026-12-23'
function plan(table: string[][], existing: Parameters<typeof planSchedule>[3] = []): SchedulePlan {
  const result = planSchedule(table, TODAY, 'Ana', existing)
  if (typeof result === 'string') throw new Error(result)
  return result
}
const lines = (...text: string[]) => plan(text.map((line) => [line]))
const read = (text: string) => {
  const { periods, unread } = lines(text)
  const found = periods[0]
  return found ? `${found.kind} ${found.startDate} ${found.endDate}` : unread[0]?.reason
}

describe('ler folgas de um texto', () => {
  it.each([
    ['24/12/2026', 'folga 2026-12-24 2026-12-24'],
    ['Folga de 24/12 a 26/12', 'folga 2026-12-24 2026-12-26'],
    ['Folga 24 a 26/12', 'folga 2026-12-24 2026-12-26'],
    ['Férias: 24 a 26 de dezembro de 2027', 'folga 2027-12-24 2027-12-26'],
    ['trabalho 2026-12-28 até 2026-12-30', 'trabalho 2026-12-28 2026-12-30'],
    ['Plantão 24-12-2026', 'trabalho 2026-12-24 2026-12-24'],
    ['24.12.26 – 26.12.26 folga', 'folga 2026-12-24 2026-12-26'],
    ['Não trabalho dia 24/12', 'folga 2026-12-24 2026-12-24'],
    ['quinta-feira, 24/12: folga', 'folga 2026-12-24 2026-12-24'],
    ['de 1º de março até dia 3 de março', 'folga 2027-03-01 2027-03-03'],
  ])('entende "%s"', (text, expected) => expect(read(text)).toBe(expected))

  it('sem ano, usa o mais perto de hoje e atravessa a virada', () => {
    expect(read('Folga 02/01')).toBe('folga 2027-01-02 2027-01-02')
    expect(read('Folga 01/12')).toBe('folga 2026-12-01 2026-12-01')
    expect(read('30/12 a 02/01')).toBe('folga 2026-12-30 2027-01-02')
    expect(read('30/12 a 02/01/2027')).toBe('folga 2026-12-30 2027-01-02')
  })

  it.each([
    ['Folgas de dezembro:', 'Não encontrei uma data'],
    ['24/12 e 26/12', 'Duas datas sem "a" ou "até" entre elas: escreva um período por linha'],
    ['24/12, 26/12 e 28/12', 'Mais de duas datas: escreva um período por linha'],
    ['24, 25 e 26/12', 'Vários dias soltos: escreva um período por linha'],
    ['31/02/2027', 'Data inexistente'],
    ['12/24/2026', 'Data inexistente'],
    ['26/12/2026 a 24/12/2026', 'O último dia vem antes do primeiro'],
    ['28 a 26/12', 'O último dia vem antes do primeiro'],
    ['Folga ou trabalho 24/12', 'Fala de folga e de trabalho na mesma linha'],
  ])('não adivinha "%s"', (text, reason) => expect(read(text)).toBe(reason))

  it('separa o nome de quem é e a nota', () => {
    const [ana, natal, lista] = lines(
      'Ána 🎄: folga 24/12',
      '- Folga de 24/12 a 26/12 (Natal)',
      '2) Folga 27/12',
    ).periods
    expect(ana).toMatchObject({ person: 'Ána 🎄', note: '' })
    expect(natal).toMatchObject({ person: '', note: 'Natal' })
    expect(lista).toMatchObject({ person: '', startDate: '2026-12-27' })
  })

  it('mantém o número da linha, marca repetidos e pula linhas vazias', () => {
    const { periods } = plan(
      [['24/12'], [''], ['25/12'], ['25/12']],
      [{ kind: 'folga', startDate: '2026-12-24', endDate: '2026-12-24' }],
    )
    expect(periods.map((item) => [item.line, item.duplicate])).toEqual([
      [1, true],
      [3, false],
      [4, true],
    ])
  })
})

it('o próprio nome escrito conta como repetido; o de outra pessoa é apontado', () => {
  const { periods } = plan(
    [['ana: folga 24/12'], ['Bruno: folga 24/12']],
    [{ kind: 'folga', startDate: '2026-12-24', endDate: '2026-12-24' }],
  )
  expect(periods).toMatchObject([
    { other: false, duplicate: true },
    { other: true, duplicate: false },
  ])
})

describe('ler folgas de uma planilha', () => {
  it('usa o cabeçalho, em qualquer ordem', () => {
    const table = parseCsv(
      'Nome;Tipo;Início;Fim;Observação\nBruno;Folga;24/12/2026;26/12/2026;trabalho só dia 27\nAna;Trabalho;2026-12-28;;\nAna;Folga;;;',
    )
    const { periods, unread } = plan(table)
    expect(periods).toMatchObject([
      {
        line: 2,
        person: 'Bruno',
        kind: 'folga',
        endDate: '2026-12-26',
        note: 'trabalho só dia 27',
      },
      { line: 3, person: 'Ana', kind: 'trabalho', startDate: '2026-12-28', endDate: '2026-12-28' },
    ])
    expect(unread).toMatchObject([{ line: 4, reason: 'Sem data inicial' }])
  })

  it('sem cabeçalho, lê cada linha como texto', () => {
    expect(plan([['Folga', '2026-12-24', 'Natal']]).periods).toMatchObject([
      { startDate: '2026-12-24', note: 'Natal' },
    ])
  })
})

it('recusa vazio e excesso de linhas', () => {
  expect(planSchedule([], TODAY, 'Ana', [])).toBe('Não há nenhuma linha para ler.')
  expect(
    planSchedule(
      Array.from({ length: IMPORT_ROWS_MAX + 1 }, () => ['24/12']),
      TODAY,
      'Ana',
      [],
    ),
  ).toContain('200')
})
