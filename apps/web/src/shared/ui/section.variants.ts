/**
 * Folha pautada (ADR-091): uma linha forte abre cada seção, sem caixa em volta.
 * Cartão com borda fica só para o que se move ou se seleciona.
 */
export const sectionClass = 'min-w-0 border-t-2 border-foreground pt-3'

/** Título de seção: ícone decorativo e rótulo visível, na fonte de títulos. Só recolore ícones do lucide: a marca do Spotify fica como é. */
export const sectionTitleClass =
  'flex min-h-8 min-w-0 pointer-coarse:min-h-11 items-center gap-2 font-display text-lg font-semibold tracking-tight [&_.lucide]:size-4 [&_.lucide]:shrink-0 [&_.lucide]:text-muted-foreground'

/** Barra de abas: sublinhado na aba ativa; no celular rola para o lado em vez de quebrar linha. */
export const tabListClass = 'flex overflow-x-auto border-b border-border'

/** Lista pautada: linhas separadas por um fio, sem um cartão por item. */
export const ruledListClass = 'divide-y divide-border border-y border-border'

/** Estado vazio: diz o que falta e, quando há, traz a ação que resolve. */
export const emptyClass =
  'flex flex-col items-start gap-3 rounded-lg bg-muted p-5 text-sm text-muted-foreground'
