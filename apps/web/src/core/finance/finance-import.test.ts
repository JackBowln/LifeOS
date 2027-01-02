import { describe, expect, it } from 'vitest'
import type { Transaction } from '@lifeos/contracts'
import { decodeText, parseCsv } from '@/core/organization/csv'
import {
  STATEMENT_ROWS_MAX,
  parseStatementAmount,
  parseStatementDate,
  planStatement,
  readStatement,
  unsignedKindOf,
  type Statement,
} from './finance-import'

const read = (table: string[][]) => readStatement(table) as Statement

describe('valores do extrato (LIFE-71)', () => {
  it.each([
    ['12,5', 1250],
    ['12.50', 1250],
    ['0,29', 29],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['1 234,56 €', 123456],
    ['R$ 1.234.567', 123456700],
    ['-19,99', -1999],
    ['−19,99', -1999],
    ['19,99-', -1999],
    ['(19,99)', -1999],
    ['+7', 700],
    ['1234.5', 123450],
    ['59.970000000000006', 5997],
    ['-0.30000000000000004', -30],
  ])('%s vira %i centavos', (text, cents) => {
    expect(parseStatementAmount(text)).toBe(cents)
  })

  it.each(['', 'abc', '1,2,3', '1.23.45', '12,345,6', '(5', '1e-7', '12,3456', '1.234.56'])(
    'recusa "%s"',
    (text) => expect(parseStatementAmount(text)).toBe('Valor não reconhecido'),
  )

  it('não adivinha valor ambíguo nem aceita zero', () => {
    expect(parseStatementAmount('1.234')).toBe('Valor ambíguo: escreva 1234,00')
    expect(parseStatementAmount('1,234')).toBe('Valor ambíguo: escreva 1234,00')
    expect(parseStatementAmount('0,00')).toBe('Valor zero')
  })
})

describe('datas do extrato', () => {
  it('lê dia/mês/ano e ano-mês-dia, com hora', () => {
    expect(
      ['5/1/2027', '05-01-27', '05.01.2027', '2027-01-05', '05/01/2027 13:40'].map(
        parseStatementDate,
      ),
    ).toEqual(Array(5).fill('2027-01-05'))
  })
  it('recusa data inexistente ou sem ano', () => {
    expect(['31/02/2027', '12/31/2027', '05/01', 'hoje', ''].map(parseStatementDate)).toEqual(
      Array(5).fill(null),
    )
  })
})

describe('leitura do extrato', () => {
  it('acha os títulos depois das linhas do banco e sugere as colunas', () => {
    const statement = read([
      ['Conta à ordem'],
      ['Período', '01/01/2027'],
      ['Data Mov.', 'Data Valor', 'Descrição', 'Montante'],
      ['05/01/2027', '05/01/2027', 'Café', '-1,20'],
    ])
    expect(statement.columns).toEqual({ date: 0, amount: 3, description: 2, category: -1 })
    expect(statement.rows).toEqual([
      { line: 4, cells: ['05/01/2027', '05/01/2027', 'Café', '-1,20'] },
    ])
  })

  it('sem títulos, a primeira linha também é lançamento', () => {
    const statement = read([['05/01/2027', 'Café', '1,20']])
    expect(statement.rows).toHaveLength(1)
    expect(statement.titles).toEqual([
      'Coluna 1 (05/01/2027)',
      'Coluna 2 (Café)',
      'Coluna 3 (1,20)',
    ])
  })

  it('recusa arquivo vazio ou grande demais', () => {
    expect(readStatement([])).toBe('Não há nenhuma linha para importar.')
    expect(readStatement([['Data', 'Valor']])).toBe('Não há nenhuma linha para importar.')
    const rows = Array.from({ length: STATEMENT_ROWS_MAX + 1 }, () => ['05/01/2027', '1'])
    expect(readStatement([['Data', 'Valor'], ...rows])).toContain('Importe até 500 linhas')
  })

  it('separa erros por linha, tipo pelo sinal e possíveis repetidos', () => {
    const statement = read([
      ['Data', 'Valor', 'Descrição', 'Categoria'],
      ['05/01/2027', '-20,00', 'COMPRA  MERCADO', 'Mercado'],
      ['05/01/2027', '-1,20', 'Café', ''],
      ['05/01/2027', '-1,20', 'cafe', ''],
      ['06/01/2027', '1500,00', 'Salário', ''],
      ['06/01/2027', '1.500', 'Freela', ''],
      ['99/01/2027', '1,00', 'Outro', ''],
      ['06/01/2027', '1,00', '', ''],
    ])
    expect(unsignedKindOf(statement, statement.columns.amount)).toBe('receita')
    const existing = [
      ['active', 'Feira', 2000],
      ['deleted', 'Apagado', 120],
    ].map(([state, description, amountCents]) => ({
      state,
      description,
      amountCents,
      kind: 'despesa',
      date: '2027-01-05',
    })) as Transaction[]
    const plan = planStatement(
      statement,
      statement.columns,
      { unsigned: 'receita', category: 'Outros' },
      existing,
    )
    expect(plan.entries).toEqual([
      {
        line: 2,
        draft: {
          kind: 'despesa',
          amountCents: 2000,
          date: '2027-01-05',
          category: 'Mercado',
          description: 'COMPRA MERCADO',
        },
        duplicate: 'Mesmo valor e data de "Feira", já registrado.',
      },
      expect.objectContaining({ line: 3, duplicate: null }),
      expect.objectContaining({ line: 4, duplicate: 'Igual à linha 3.' }),
      expect.objectContaining({
        line: 5,
        draft: expect.objectContaining({ kind: 'receita', category: 'Outros' }),
      }),
    ])
    expect(plan.errors.map(({ line, reason }) => `${line}: ${reason}`)).toEqual([
      '6: Valor ambíguo: escreva 1500,00',
      '7: Data não reconhecida: use dia/mês/ano',
      '8: Informe a descrição',
    ])
  })

  it('lista só de gastos conta como despesa', () => {
    const statement = read([
      ['Data', 'Valor'],
      ['05/01/2027', '3,00'],
    ])
    expect(unsignedKindOf(statement, 1)).toBe('despesa')
  })

  it('lê CSV na codificação antiga do Windows', () => {
    const bytes = new Uint8Array(
      [...'Descri'].map((char) => char.charCodeAt(0)).concat(0xe7, 0xe3, 0x6f),
    )
    expect(parseCsv(decodeText(bytes.buffer))).toEqual([['Descrição']])
    expect(decodeText(new TextEncoder().encode('Descrição').buffer as ArrayBuffer)).toBe(
      'Descrição',
    )
  })
})
