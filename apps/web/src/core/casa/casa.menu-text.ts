import { CASA_WEEKDAYS, searchKeyOf } from '@lifeos/contracts'
import { mondayOf } from './casa.menu'

export interface MenuText {
  /** Segunda-feira da semana citada no texto; nula se ele não diz a semana. */
  week: string | null
  /** De segunda a domingo; nulo no dia que o texto não traz. */
  days: ({ dish: string; note: string } | null)[]
  ingredients: string
  prep: string
}

const DAY = /^(segunda|terca|quarta|quinta|sexta|sabado|domingo)/
const DAY_LINE =
  /^(?:segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)(?:-feira)?(?:\s*\(?\d{1,2}\/\d{1,2}(?:\/\d{4})?\)?)?\s*(?:[:|\t–—-]\s*(.*))?$/i
/** Títulos de grupo da lista de compras do e-mail. */
const GROUP =
  /^(carnes|peixes?|legumes|verduras|frutas?|lacticinios|laticinios|padaria|pao|massas|mercearia|bebidas|congelados|snacks|limpeza|higiene)(?:(?:,| e) [a-z, ]+)?$/
const MONTHS = [
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** Data da segunda-feira. Sem ano no texto, vale o ano que deixa a data mais perto de hoje. */
function weekOf(text: string, today: string): string | null {
  const key = searchKeyOf(text)
  const short = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*(?:a|ate|-|–)\s*\d{1,2}\/\d{1,2}/.exec(key)
  const long =
    /(\d{1,2})(?: de ([a-z]+))? (?:a|ate) \d{1,2} de ([a-z]+)(?: de (\d{4}))?/.exec(key) ?? []
  const day = Number(short?.[1] ?? long[1])
  const month = short ? Number(short[2]) : MONTHS.indexOf(long[2] ?? long[3] ?? '') + 1
  if (!day || !month) return null
  const endMonth = short ? month : MONTHS.indexOf(long[3] ?? '') + 1
  // "29 de dezembro a 2 de janeiro de 2027": o ano escrito é o do fim.
  const written = short ? short[3] : long[4] && String(Number(long[4]) - (month > endMonth ? 1 : 0))
  const thisYear = Number(today.slice(0, 4))
  const distance = (date: string) => Math.abs(Date.parse(date) - Date.parse(today))
  const [nearest] = (written ? [Number(written)] : [thisYear - 1, thisYear, thisYear + 1])
    .map((year) => new Date(Date.UTC(year, month - 1, day)))
    .filter((date) => date.getUTCMonth() === month - 1 && date.getUTCDate() === day)
    .map((date) => date.toISOString().slice(0, 10))
    .sort((a, b) => distance(a) - distance(b))
  return nearest ? mondayOf(nearest) : null
}

/** O nome do prato tem limite; o que passa vai para a observação, em vez de sumir. */
function dayFields(text: string): { dish: string; note: string } {
  if (text.length <= 120) return { dish: text, note: '' }
  const cut = text.lastIndexOf(' ', 120)
  const end = cut > 0 ? cut : 120
  return { dish: text.slice(0, end).trim(), note: text.slice(end).trim().slice(0, 200) }
}

/**
 * Lê o e-mail semanal do cardápio: "Segunda-feira" com "Jantar: prato" embaixo, "Segunda: prato" ou
 * tabela; depois a lista de compras e as preparações. É rascunho para revisão.
 */
export function parseMenuText(text: string, today: string): MenuText {
  const days: MenuText['days'] = CASA_WEEKDAYS.map(() => null)
  const ingredients: string[] = []
  const prep: string[] = []
  let section: 'days' | 'shopping' | 'prep' | 'skip' = 'days'
  let waiting = -1

  for (const raw of text.split('\n')) {
    const plain = raw.replace(/[*_`]{2,}|^[\s>#|]+/g, '').trim()
    const bullet = /^(?:[-*•]|\d+[.)])\s+/.test(plain)
    const line = plain
      .replace(/^(?:[-*•]|\d+[.)])\s+/, '')
      .replaceAll('*', '')
      .trim()
    if (!/[\p{L}\d]/u.test(line)) continue
    const title = line.replace(/:+$/, '').trim()
    const key = searchKeyOf(title)

    if (!bullet) {
      if (/^prepara(?:coes|cao)\b/.test(key)) {
        section = 'prep'
        continue
      }
      if (/^(?:lista de compras|compras|comprar|ingredientes)$/.test(key) || GROUP.test(key)) {
        section = 'shopping'
        continue
      }
      // "Verificar se já temos em casa" e outros títulos: o que vem abaixo não é para comprar.
      const caps = /\p{Lu}{2}/u.test(title) && title === title.toUpperCase()
      if (section !== 'days' && (caps || /^(?:verificar|comparac|avis|total|nota)/.test(key))) {
        section = 'skip'
        continue
      }
    }

    if (section === 'days') {
      const day = DAY_LINE.exec(line)
      if (day) {
        waiting = CASA_WEEKDAYS.findIndex((name) =>
          searchKeyOf(name).startsWith(DAY.exec(searchKeyOf(line))![1]!),
        )
      }
      if (waiting < 0) continue
      // Na tabela, a terceira coluna é o almoço do dia seguinte, feito com o mesmo prato.
      const dish = (day ? (day[1] ?? '') : line)
        .split(/[|\t]/)[0]!
        .replace(/^\s*jantar\s*:/i, '')
        .trim()
      if (!dish) continue
      days[waiting] ??= dayFields(dish)
      waiting = -1
    } else if (section === 'prep') prep.push(line)
    else if (section === 'shopping' && !/^\(|^nenhum\b/i.test(line))
      ingredients.push(line.includes(':') ? line : line.replace(/\s+[–—-]\s+/, ': '))
  }
  return {
    week: weekOf(text, today),
    days,
    ingredients: ingredients.join('\n'),
    prep: prep.join('\n'),
  }
}
