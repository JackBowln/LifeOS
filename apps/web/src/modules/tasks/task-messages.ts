import type { Task } from '@lifeos/contracts'
import { nextDueDate } from '@/core/work/work.logic'
import { dateText } from '@/shared/lib/format'

/** Mensagem ao concluir: tarefa repetida volta a "A fazer" com o próximo prazo. */
export function completionMessage(task: Task): string {
  if (!task.recurrence || !task.dueDate) return 'Tarefa concluída.'
  const next = dateText(nextDueDate(task.dueDate, task.recurrence))
  return `Concluída. Próxima ocorrência em ${next}.`
}
