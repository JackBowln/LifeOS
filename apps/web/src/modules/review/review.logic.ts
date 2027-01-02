import { isTaskDone, type Habit, type Task } from '@lifeos/contracts'
import { rateBetween, type CheckinsByDate } from '@/core/habits/habits.logic'
import { compareTasks, todayIn } from '@/core/work/work.logic'

/** Revisão semanal (ADR-165): contas sobre o que já está gravado. Nada é salvo. */

export interface Week {
  from: string
  to: string
}

const inWeek = (date: string, { from, to }: Week) => date >= from && date <= to

/** Tarefas concluídas na semana e as que tinham prazo nela e continuam abertas. */
export function tasksOfWeek(
  tasks: Task[],
  week: Week,
  timeZone: string,
): { done: Task[]; open: Task[] } {
  const active = tasks.filter((task) => task.state === 'active')
  return {
    done: active
      .filter(
        ({ completedAt }) =>
          completedAt !== null && inWeek(todayIn(timeZone, new Date(completedAt)), week),
      )
      .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
    open: active
      .filter((task) => !isTaskDone(task) && task.dueDate !== null && inWeek(task.dueDate, week))
      .sort(compareTasks),
  }
}

export interface HabitWeek {
  id: string
  name: string
  done: number
  scheduled: number
}

/** Dias cumpridos de cada hábito ativo. Quem não tinha dia a contar na semana fica de fora. */
export function habitsOfWeek(
  habits: Habit[],
  checkinsOf: (habitId: string) => CheckinsByDate,
  week: Week,
  today: string,
  timeZone: string,
): HabitWeek[] {
  return habits
    .filter((habit) => habit.state === 'active')
    .map((habit) => {
      const startDate = todayIn(timeZone, new Date(habit.createdAt))
      const { done, scheduled } = rateBetween(habit, checkinsOf(habit.id), {
        ...week,
        today,
        startDate,
      })
      return { id: habit.id, name: habit.name, done, scheduled }
    })
    .filter(({ scheduled }) => scheduled > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}
