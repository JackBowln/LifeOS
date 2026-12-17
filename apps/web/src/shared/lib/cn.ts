import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Combina classes CSS resolvendo conflitos do Tailwind (padrão shadcn-vue). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
