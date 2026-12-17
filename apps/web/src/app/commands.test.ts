import { describe, expect, it } from 'vitest'
import { filterCommands, normalizeText, type Command } from './commands'

const commands: Command[] = [
  { id: 'a', label: 'Finanças', kind: 'Módulo', keywords: 'dinheiro gastos', run: () => {} },
  { id: 'b', label: 'Calendário', kind: 'Módulo', run: () => {} },
  { id: 'c', label: 'Usar tema escuro', kind: 'Ação', keywords: 'aparência', run: () => {} },
]

describe('normalizeText', () => {
  it('remove acentos e diferencia caixa apenas para comparação', () => {
    expect(normalizeText('  Finanças ')).toBe('financas')
  })
})

describe('filterCommands', () => {
  it('encontra módulos mesmo sem acentos', () => {
    expect(filterCommands(commands, 'financas').map((c) => c.id)).toEqual(['a'])
  })

  it('usa palavras-chave ocultas', () => {
    expect(filterCommands(commands, 'gastos').map((c) => c.id)).toEqual(['a'])
  })

  it('exige todos os termos digitados', () => {
    expect(filterCommands(commands, 'tema escuro').map((c) => c.id)).toEqual(['c'])
    expect(filterCommands(commands, 'tema calendario')).toEqual([])
  })

  it('sem texto devolve todos os comandos na ordem original', () => {
    expect(filterCommands(commands, '   ').map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })
})
