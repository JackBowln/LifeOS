import { PRIORITY_LABEL, PROJECT_STATUS_LABEL, STATUS_LABEL } from '@/core/work/work.logic'
import type { PendingWrite } from './outbox'
import { dateText } from '@/shared/lib/format'

/** Textos da tela de conflitos: o que a pessoa editou e o que está na conta. */

type Fields = Record<string, unknown>

const KIND: Record<string, string> = {
  tasks: 'Tarefa',
  projects: 'Projeto',
  inboxItems: 'Caixa de entrada',
  projectTemplates: 'Modelo de projeto',
  notes: 'Nota',
  casaShopping: 'Item da lista',
  casaShoppingLists: 'Lista de compras',
}

/** Campos que a pessoa reconhece. Os calculados (busca, conclusão) seguem os outros e não aparecem. */
const FIELD: Record<string, string> = {
  title: 'Título',
  name: 'Nome',
  qty: 'Quantidade',
  text: 'Texto',
  body: 'Texto',
  description: 'Descrição',
  url: 'Endereço',
  kind: 'Tipo',
  tags: 'Etiquetas',
  labels: 'Etiquetas',
  status: 'Situação',
  priority: 'Prioridade',
  projectId: 'Projeto',
  startDate: 'Início',
  dueDate: 'Prazo',
  estimateMinutes: 'Estimativa (min)',
  recurrence: 'Repetição',
  blockedBy: 'Dependências',
  checklist: 'Checklist',
  progress: 'Progresso (%)',
  cover: 'Capa',
  order: 'Posição no quadro',
  tasks: 'Tarefas',
  state: 'Lixeira',
}

const LABELS: Record<string, string> = {
  ...PROJECT_STATUS_LABEL,
  ...STATUS_LABEL,
  ...PRIORITY_LABEL,
}

const LIST_STATE: Record<string, string> = {
  to_buy: 'a comprar',
  bought: 'comprado',
  active: 'em uso',
  removed: 'removido',
}

function textOf(field: string, value: unknown, projectName: (id: string) => string): string {
  if (field === 'state') return value === 'deleted' ? 'na lixeira' : 'fora da lixeira'
  if (value === null || value === undefined || value === '') return 'vazio'
  if (field === 'projectId') return projectName(String(value))
  if (field === 'status' || field === 'priority') return LABELS[String(value)] ?? String(value)
  if (field === 'checklist' && Array.isArray(value))
    return `${value.filter((step: { done?: boolean }) => step.done).length} de ${value.length} feitos`
  if (field === 'blockedBy' && Array.isArray(value)) return `${value.length} tarefa(s)`
  if (Array.isArray(value) && value.every((entry) => typeof entry === 'string'))
    return value.length ? value.join(', ') : 'vazio'
  if (typeof value === 'object' || field === 'order') return 'alterado'
  return field === 'date' || field.endsWith('Date') ? dateText(String(value)) : String(value)
}

export function describeWrite(
  write: PendingWrite,
  stored: Fields | null,
): { kind: string; name: string } {
  const source = { ...stored, ...write.changes }
  const name = source.title || source.name || source.text || source.body || 'Sem título'
  return {
    kind: KIND[write.path.split('/').at(-1) ?? ''] ?? 'Registro',
    name: String(name).split('\n')[0]!.slice(0, 80),
  }
}

/** Campos em que a edição e a conta diferem. */
export function differences(
  write: PendingWrite,
  stored: Fields,
  projectName: (id: string) => string,
): { label: string; mine: string; theirs: string }[] {
  return [...Object.keys(write.changes), ...write.removed].flatMap((field) => {
    // As listas de compras não têm lixeira, e o estado delas diz outra coisa.
    const listState = field === 'state' && write.lastWins
    const label = listState ? 'Situação' : FIELD[field]
    const show = (value: unknown) =>
      listState ? (LIST_STATE[String(value)] ?? '') : textOf(field, value, projectName)
    if (!label || JSON.stringify(write.changes[field]) === JSON.stringify(stored[field])) return []
    return [
      {
        label,
        mine: show(write.changes[field]),
        theirs: show(stored[field]),
      },
    ]
  })
}
