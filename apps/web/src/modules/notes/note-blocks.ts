import type { Component } from 'vue'
import type { ChainedCommands } from '@tiptap/core'
import { searchKeyOf } from '@lifeos/contracts'
import {
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  SquareCode,
  Table,
} from 'lucide-vue-next'

/** Blocos do menu `/` e da barra do editor visual (ADR-095). */
export interface NoteBlock {
  label: string
  icon: Component
  /** Outras palavras que encontram o bloco no menu. */
  words: string
  /** Nome do bloco no editor, para marcar o botão como ativo. */
  active: [name: string, attrs?: Record<string, unknown>]
  /** Nulo: abre a escolha de arquivo. */
  run: ((chain: ChainedCommands) => ChainedCommands) | null
}

export const NOTE_BLOCKS: NoteBlock[] = [
  {
    label: 'Texto',
    icon: Pilcrow,
    words: 'paragrafo normal',
    active: ['paragraph'],
    run: (chain) => chain.clearNodes(),
  },
  ...([Heading1, Heading2, Heading3] as const).map((icon, index): NoteBlock => {
    const level = (index + 1) as 1 | 2 | 3
    return {
      label: `Título ${level}`,
      icon,
      words: `cabecalho h${level}`,
      active: ['heading', { level }],
      run: (chain) => chain.toggleHeading({ level }),
    }
  }),
  {
    label: 'Lista',
    icon: List,
    words: 'topicos marcadores',
    active: ['bulletList'],
    run: (chain) => chain.toggleBulletList(),
  },
  {
    label: 'Lista numerada',
    icon: ListOrdered,
    words: 'numeros ordem',
    active: ['orderedList'],
    run: (chain) => chain.toggleOrderedList(),
  },
  {
    label: 'Checklist',
    icon: ListChecks,
    words: 'tarefas caixas fazer',
    active: ['taskList'],
    run: (chain) => chain.toggleTaskList(),
  },
  {
    label: 'Citação',
    icon: Quote,
    words: 'quote',
    active: ['blockquote'],
    run: (chain) => chain.toggleBlockquote(),
  },
  {
    label: 'Bloco de código',
    icon: SquareCode,
    words: 'code programa',
    active: ['codeBlock'],
    run: (chain) => chain.toggleCodeBlock(),
  },
  {
    label: 'Tabela',
    icon: Table,
    words: 'linhas colunas',
    active: ['table'],
    run: (chain) => chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  },
  {
    label: 'Imagem',
    icon: ImageIcon,
    words: 'foto figura',
    active: ['image'],
    run: null,
  },
  {
    label: 'Linha divisória',
    icon: Minus,
    words: 'separador',
    active: ['horizontalRule'],
    run: (chain) => chain.setHorizontalRule(),
  },
]

/** Blocos que combinam com o que foi digitado depois da barra. */
export function findBlocks(query: string): NoteBlock[] {
  const wanted = searchKeyOf(query)
  return NOTE_BLOCKS.filter((block) =>
    searchKeyOf(`${block.label} ${block.words}`)
      .split(' ')
      .some((word) => word.startsWith(wanted)),
  )
}
