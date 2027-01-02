import type { UserPreferences } from '@lifeos/contracts'

/** Data por extenso em PT-BR, no fuso do usuário. Ex.: "quarta-feira, 17 de dezembro de 2026". */
export function formatLongDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(date)
}

/** Hora (0–23) de um instante no fuso indicado. */
export function hourInTimeZone(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(date)
  return Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
}

/** Saudação conforme a hora local do usuário. */
export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia'
  if (hour >= 12 && hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

/** Valor monetário formatado para o locale do usuário (centavos -> texto). */
export function formatMoney(
  amountMinor: number,
  currency: string,
  locale: UserPreferences['locale'],
): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amountMinor / 100)
}

/** Data e hora curtas (ex.: 17/12/26, 10:30) de um instante ISO, no fuso informado. */
export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso))
}

/** Data civil AAAA-MM-DD como DD/MM/AAAA. Só troca o texto: nenhum fuso muda o dia. */
export function dateText(date: string): string {
  return date.split('-').reverse().join('/')
}
