import { describe, expect, it } from 'vitest'
import { TASK_STATUSES, TaskDraftSchema, TITLE_MAX } from '@lifeos/contracts'
import { PROJECT_TEMPLATES, findProjectTemplate } from './project-templates'

describe('modelos de projeto', () => {
  it('ids são únicos e cada modelo tem tarefas', () => {
    const ids = PROJECT_TEMPLATES.map((template) => template.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const template of PROJECT_TEMPLATES) expect(template.tasks.length).toBeGreaterThan(0)
  })

  it('todas as tarefas de cada modelo passam pelo contrato de tarefa', () => {
    expect(TASK_STATUSES).toContain('todo')
    for (const template of PROJECT_TEMPLATES) {
      for (const title of template.tasks) {
        expect(title.length).toBeLessThanOrEqual(TITLE_MAX)
        expect(TaskDraftSchema.safeParse({ title, projectId: 'p1' }).success).toBe(true)
      }
    }
  })

  it('localiza um modelo pelo id', () => {
    expect(findProjectTemplate('viagem')?.name).toBe('Viagem')
    expect(findProjectTemplate('nao-existe')).toBeUndefined()
  })
})
