/** Comando executável pela paleta (Ctrl/Cmd+K). Funções puras para facilitar o teste. */
export interface Command {
  id: string
  label: string
  /** Texto extra pesquisável (sinônimos), sem aparecer na tela. */
  keywords?: string
  /** Texto curto exibido à direita, ex.: "Módulo" ou "Ação". */
  kind: 'Módulo' | 'Ação'
  /** Módulo ainda não implementado: a paleta indica isso. */
  pending?: boolean
  run: () => void
}

/** Normaliza para comparação: minúsculas e sem acentos. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** Filtra comandos por todos os termos digitados, ignorando acentos e caixa. */
export function filterCommands(commands: readonly Command[], query: string): Command[] {
  const terms = normalizeText(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return [...commands]
  return commands.filter((command) => {
    const haystack = normalizeText(`${command.label} ${command.keywords ?? ''}`)
    return terms.every((term) => haystack.includes(term))
  })
}
