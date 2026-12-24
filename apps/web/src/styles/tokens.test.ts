import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(import.meta.dirname, 'tokens.css'), 'utf8')

/** Extrai os tokens de um bloco (":root" ou ".dark") como mapa nome -> valor hexadecimal. */
function readBlock(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`bloco ${selector} não encontrado`)
  const body = css.slice(start, css.indexOf('}', start))
  const tokens: Record<string, string> = {}
  for (const match of body.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[match[1] as string] = match[2] as string
  }
  return tokens
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * (r as number) + 0.7152 * (g as number) + 0.0722 * (b as number)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

// Pares de texto e fundo que precisam atingir WCAG 2.2 AA (4.5:1 para texto normal).
const TEXT_PAIRS: [string, string][] = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['foreground', 'muted'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'card'],
  ['primary', 'background'],
  ['primary', 'card'],
  ['destructive', 'background'],
  ['destructive', 'card'],
  ['destructive', 'muted'],
  ['success', 'background'],
  ['warning', 'background'],
  ['warning', 'muted'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['destructive-foreground', 'destructive'],
  ['success-foreground', 'success'],
  ['warning-foreground', 'warning'],
  ['info-foreground', 'info'],
  ['popover-foreground', 'popover'],
  // Etiquetas dos cartões (ADR-093).
  ['hue-teal', 'card'],
  ['hue-indigo', 'card'],
  ['hue-amber', 'card'],
  ['hue-rose', 'card'],
  ['hue-sky', 'card'],
  ['hue-violet', 'card'],
]

describe.each([
  ['claro', ':root'],
  ['escuro', '.dark'],
])('tokens de tema %s', (_name, selector) => {
  const tokens = readBlock(selector)

  it.each(TEXT_PAIRS)('%s sobre %s tem contraste AA (≥ 4.5:1)', (textToken, bgToken) => {
    const text = tokens[textToken]
    const bg = tokens[bgToken]
    expect(text, `token --${textToken}`).toBeDefined()
    expect(bg, `token --${bgToken}`).toBeDefined()
    expect(contrast(text as string, bg as string)).toBeGreaterThanOrEqual(4.5)
  })

  it.each([
    ['card', 'background', { claro: 1.1, escuro: 1.2 }],
    ['muted', 'card', { claro: 1.1, escuro: 1.2 }],
  ] as const)('camada %s se distingue de %s', (above, below, minimum) => {
    const measured = contrast(tokens[above] as string, tokens[below] as string)
    expect(measured).toBeGreaterThanOrEqual(minimum[_name as 'claro' | 'escuro'])
  })

  it('tem todos os tokens de estado e de módulos', () => {
    for (const name of ['destructive', 'success', 'warning', 'info', 'hue-teal', 'hue-violet']) {
      expect(tokens[name], `--${name}`).toBeDefined()
    }
  })

  it.each(['background', 'card', 'muted'])(
    'contorno de campo e de foco sobre %s tem contraste ≥ 3:1 (componentes de UI)',
    (surface) => {
      for (const line of ['input', 'ring'])
        expect(
          contrast(tokens[line] as string, tokens[surface] as string),
          `--${line}`,
        ).toBeGreaterThanOrEqual(3)
    },
  )
})
