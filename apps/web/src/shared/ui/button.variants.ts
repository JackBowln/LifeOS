import { cva, type VariantProps } from 'class-variance-authority'

/** Variantes do botão (estilo shadcn-vue). Use sempre tokens semânticos. */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[color,background-color,border-color,scale] duration-150 motion-safe:active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80 active:bg-secondary/70',
        outline:
          'border border-border bg-card dark:bg-muted hover:bg-accent hover:text-accent-foreground active:border-input',
        ghost: 'hover:bg-muted hover:text-foreground active:bg-border',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 active:bg-destructive/80',
        /** Aba (role="tab"): o estado vem de aria-selected. Contorno de foco para dentro, pois a barra rola. */
        tab: 'rounded-lg text-muted-foreground hover:text-foreground focus-visible:-outline-offset-2 active:bg-border aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm dark:aria-selected:bg-secondary',
      },
      size: {
        sm: 'h-8 px-3 pointer-coarse:h-11',
        md: 'h-10 px-4 pointer-coarse:h-11',
        lg: 'h-11 px-6',
        icon: 'size-10 pointer-coarse:size-11',
        'icon-sm': 'size-8 pointer-coarse:size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
