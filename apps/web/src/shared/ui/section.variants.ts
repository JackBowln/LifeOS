/**
 * Cartão (ADR-130): cada assunto da tela em uma superfície arredondada sobre o fundo.
 * Dentro de um cartão não vai outro: use `subsectionClass`.
 */
export const sectionClass =
  'min-w-0 rounded-2xl border border-transparent bg-card p-4 text-card-foreground md:p-5 dark:border-border'

/** Parte de um cartão: separada por um fio, sem fundo próprio. */
export const subsectionClass = 'min-w-0 border-t border-border pt-4'

/** Título de seção: ícone decorativo e rótulo visível. Só recolore ícones do lucide: a marca do Spotify fica como é. */
export const sectionTitleClass =
  'flex min-h-8 min-w-0 pointer-coarse:min-h-11 items-center gap-2 text-lg font-semibold tracking-tight [&_.lucide]:size-4 [&_.lucide]:shrink-0 [&_.lucide]:text-muted-foreground'

/** Barra de abas em trilho: a aba ativa sobe do fundo; no celular rola para o lado em vez de quebrar linha. */
export const tabListClass = 'flex scroll-px-12 gap-1 overflow-x-auto rounded-xl bg-muted p-1'

/** Lista dentro de um cartão: linhas separadas por um fio, sem um cartão por item. */
export const ruledListClass = 'divide-y divide-border'

/** Estado vazio: ícone (em main.css), o que falta e, quando há, a ação que resolve. */
export const emptyClass =
  'empty-state flex flex-col items-start gap-2 text-sm text-muted-foreground'
