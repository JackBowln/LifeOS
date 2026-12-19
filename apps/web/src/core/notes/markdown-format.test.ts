import { describe, expect, it } from 'vitest'
import { applyEdit, continueList, insertLink, toggleBlock, toggleInline } from './markdown-format'

/** Aplica a troca e devolve o texto e a seleção, para os testes lerem como a tela veria. */
function run(value: string, edit: ReturnType<typeof toggleInline>) {
  const text = applyEdit(value, edit)
  return { text, selected: text.slice(edit.selectStart, edit.selectEnd) }
}

describe('negrito, itálico, riscado e código (ADR-080)', () => {
  it('marca a seleção com negrito e mantém a seleção no texto marcado', () => {
    const value = 'compre pão hoje'
    const result = run(value, toggleInline(value, 7, 10, 'bold'))
    expect(result.text).toBe('compre **pão** hoje')
    expect(result.selected).toBe('pão')
  })

  it('sem seleção, insere o par de marcadores com o cursor no meio', () => {
    const edit = toggleInline('abc', 3, 3, 'italic')
    expect(applyEdit('abc', edit)).toBe('abc**')
    expect(edit.selectStart).toBe(4)
  })

  it('aplicar de novo com o texto marcado por dentro tira a marcação', () => {
    const value = '**pão**'
    const result = run(value, toggleInline(value, 0, value.length, 'bold'))
    expect(result.text).toBe('pão')
  })

  it('aplicar de novo com a marcação por fora também tira a marcação', () => {
    const value = 'um **pão** dois'
    const result = run(value, toggleInline(value, 5, 8, 'bold'))
    expect(result.text).toBe('um pão dois')
    expect(result.selected).toBe('pão')
  })

  it('itálico dentro de negrito não desfaz o negrito', () => {
    const value = '**pão**'
    const result = run(value, toggleInline(value, 2, 5, 'italic'))
    expect(result.text).toBe('***pão***')
  })

  it('itálico sobre negrito aplica o itálico, não desfaz o negrito', () => {
    const value = '**abc**'
    expect(run(value, toggleInline(value, 0, value.length, 'italic')).text).toBe('***abc***')
    expect(run('*abc*', toggleInline('*abc*', 0, 5, 'bold')).text).toBe('***abc***')
  })

  it('riscado e código usam os marcadores certos', () => {
    expect(run('x', toggleInline('x', 0, 1, 'strike')).text).toBe('~~x~~')
    expect(run('x', toggleInline('x', 0, 1, 'code')).text).toBe('`x`')
  })
})

describe('título, lista, checklist, citação (ADR-080)', () => {
  it('transforma as linhas selecionadas em lista com marcador', () => {
    const value = 'leite\novos\npão'
    const result = run(value, toggleBlock(value, 0, value.length, 'bullet'))
    expect(result.text).toBe('- leite\n- ovos\n- pão')
  })

  it('lista numerada conta a partir de 1', () => {
    const value = 'a\nb'
    expect(run(value, toggleBlock(value, 0, 3, 'numbered')).text).toBe('1. a\n2. b')
  })

  it('aplicar a mesma lista de novo tira a lista', () => {
    const value = '- a\n- b'
    expect(run(value, toggleBlock(value, 0, value.length, 'bullet')).text).toBe('a\nb')
  })

  it('trocar lista numerada por checklist substitui o prefixo', () => {
    const value = '1. a\n2. b'
    expect(run(value, toggleBlock(value, 0, value.length, 'check')).text).toBe('- [ ] a\n- [ ] b')
  })

  it('título e citação', () => {
    expect(run('Compras', toggleBlock('Compras', 0, 7, 'heading')).text).toBe('## Compras')
    expect(run('frase', toggleBlock('frase', 0, 5, 'quote')).text).toBe('> frase')
  })

  it('só mexe nas linhas tocadas pela seleção', () => {
    const value = 'um\ndois\ntrês'
    const result = run(value, toggleBlock(value, 4, 7, 'bullet'))
    expect(result.text).toBe('um\n- dois\ntrês')
  })
})

describe('Enter continua a lista (ADR-080)', () => {
  it('continua lista com marcador, numerada e checklist', () => {
    const bullet = '- leite'
    expect(applyEdit(bullet, continueList(bullet, bullet.length)!)).toBe('- leite\n- ')
    const numbered = '2. ovos'
    expect(applyEdit(numbered, continueList(numbered, numbered.length)!)).toBe('2. ovos\n3. ')
    const check = '- [x] pão'
    expect(applyEdit(check, continueList(check, check.length)!)).toBe('- [x] pão\n- [ ] ')
  })

  it('mantém a indentação do item', () => {
    const value = '  - sub'
    expect(applyEdit(value, continueList(value, value.length)!)).toBe('  - sub\n  - ')
  })

  it('Enter num item vazio sai da lista', () => {
    const value = '- leite\n- '
    expect(applyEdit(value, continueList(value, value.length)!)).toBe('- leite\n')
  })

  it('linha que não é lista não muda', () => {
    expect(continueList('texto comum', 11)).toBeNull()
  })
})

describe('link (ADR-080)', () => {
  it('usa o texto selecionado como rótulo e deixa a URL marcada', () => {
    const value = 'veja aqui'
    const result = run(value, insertLink(value, 5, 9))
    expect(result.text).toBe('veja [aqui](https://)')
    expect(result.selected).toBe('https://')
  })
})
