import {
  isTaskDone,
  type Application,
  type Document,
  type Habit,
  type InboxItem,
  type Item,
  type Project,
  type RecurringExpense,
  type Task,
} from '@lifeos/contracts'
import type { FinanceBudgetUsage } from '@/core/finance/finance.logic'
import { addDaysTo } from '@/core/work/work.logic'
import { documentStatus, itemLink } from '@/core/organization/organization.logic'
import { daysWithoutContact, isFollowUpDue } from '@/core/career/applications.logic'
import { dateText } from '@/shared/lib/format'

/**
 * Regras de aviso determinísticas (ADR-039). Cada regra é uma função pura sobre os dados do
 * espaço: não grava nada, não envia nada e não depende de IA. A central mostra o resultado
 * na hora; sem persistência, não há lembrete repetido nem envio para registrar.
 */

export interface AlertContext {
  /** Instante atual (para regras de "há N dias"). */
  now: Date
  /** Data civil de hoje no fuso do usuário. */
  today: string
  tasks: Task[]
  projects: Project[]
  inboxItems: InboxItem[]
  /** Documentos privados do usuário. Ausente = sem documentos para avisar. */
  documents?: Document[]
  /** Itens do espaço com garantia. Ausente = nada para avisar. */
  warrantyItems?: Item[]
  /** Candidaturas de emprego do usuário. Ausente = nada para avisar. */
  applications?: Application[]
  /** Hábitos com o horário do lembrete já passado (`dueReminders`). Ausente = nada para avisar. */
  habitReminders?: Habit[]
  /** Uso dos orçamentos pessoais no mês atual. Ausente = nada para avisar. */
  budgets?: FinanceBudgetUsage[]
  /** Despesas recorrentes da conta. Ausente = sem dados para avaliar. */
  recurring?: RecurringExpense[]
}

export interface AlertItem {
  /** Estável: regra + registro. Serve de chave na tela. */
  key: string
  title: string
  detail: string
  href: string
}

export interface AlertRuleDefinition {
  id: string
  title: string
  description: string
  href: string
  evaluate: (context: AlertContext) => AlertItem[]
}

/** Desligar esta regra desliga todos os lembretes de hábitos, em qualquer tela. */
export const HABIT_REMINDER_RULE = 'habito-lembrete'

const DAY_MS = 86_400_000
const WAITING_DAYS = 7
const INBOX_DAYS = 7
const PROJECT_DAYS = 14

/** Dias inteiros entre um instante ISO e agora. Instante inválido conta como zero. */
export function daysSince(iso: string, now: Date): number {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return 0
  return Math.floor((now.getTime() - time) / DAY_MS)
}

function openTasks(tasks: Task[]): Task[] {
  return tasks.filter((task) => task.state === 'active' && !isTaskDone(task))
}

/** Texto do vencimento quando já passou ou está dentro do prazo de aviso; nulo fora disso. */
function dueDetail(
  record: Pick<Document, 'expiryDate' | 'reminderDays'>,
  today: string,
): string | null {
  const status = documentStatus(record, today)
  if (status.kind !== 'vencido' && status.kind !== 'vence-em-breve') return null
  if (status.days === 0) return 'Vence hoje'
  const days = `${status.days} ${status.days === 1 ? 'dia' : 'dias'}`
  return status.kind === 'vencido' ? `Venceu há ${days}` : `Vence em ${days}`
}

export const ALERT_RULES: readonly AlertRuleDefinition[] = [
  {
    id: 'tarefa-atrasada',
    title: 'Tarefas atrasadas',
    description: 'Tarefas abertas com prazo vencido.',
    href: '/tarefas',
    evaluate: ({ tasks, today }) =>
      openTasks(tasks)
        .filter((task) => task.dueDate !== null && task.dueDate < today)
        .map((task) => ({
          key: `tarefa-atrasada:${task.id}`,
          title: task.title,
          detail: `Venceu em ${dateText(task.dueDate!)}`,
          href: '/tarefas',
        })),
  },
  {
    id: 'prazo-amanha',
    title: 'Prazo amanhã',
    description: 'Tarefas abertas que vencem amanhã.',
    href: '/tarefas',
    evaluate: ({ tasks, today }) => {
      const tomorrow = addDaysTo(today, 1)
      return openTasks(tasks)
        .filter((task) => task.dueDate === tomorrow)
        .map((task) => ({
          key: `prazo-amanha:${task.id}`,
          title: task.title,
          detail: `Vence em ${tomorrow}`,
          href: '/tarefas',
        }))
    },
  },
  {
    id: 'aguardando-parado',
    title: 'Aguardando sem movimento',
    description: `Tarefas em "Aguardando" sem alteração há ${WAITING_DAYS} dias.`,
    href: '/tarefas',
    evaluate: ({ tasks, now }) =>
      openTasks(tasks)
        .filter(
          (task) => task.status === 'waiting' && daysSince(task.updatedAt, now) >= WAITING_DAYS,
        )
        .map((task) => ({
          key: `aguardando-parado:${task.id}`,
          title: task.title,
          detail: `Sem alteração há ${daysSince(task.updatedAt, now)} dias`,
          href: '/tarefas',
        })),
  },
  {
    id: 'caixa-parada',
    title: 'Caixa de entrada parada',
    description: `Itens pendentes há ${INBOX_DAYS} dias ou mais.`,
    href: '/caixa-de-entrada',
    evaluate: ({ inboxItems, now }) =>
      inboxItems
        .filter((item) => item.state === 'active' && daysSince(item.createdAt, now) >= INBOX_DAYS)
        .map((item) => ({
          key: `caixa-parada:${item.id}`,
          title: item.text.length > 60 ? `${item.text.slice(0, 57)}…` : item.text,
          detail: `Pendente há ${daysSince(item.createdAt, now)} dias`,
          href: '/caixa-de-entrada',
        })),
  },
  {
    id: HABIT_REMINDER_RULE,
    title: 'Lembretes de hábitos',
    description: 'Hábitos de hoje ainda não feitos, depois do horário que você escolheu.',
    href: '/habitos',
    evaluate: ({ habitReminders = [] }) =>
      habitReminders.map((habit) => ({
        key: `${HABIT_REMINDER_RULE}:${habit.id}`,
        title: habit.name,
        detail: `Lembrete das ${habit.reminderTime}`,
        href: '/habitos',
      })),
  },
  {
    id: 'candidatura-sem-retorno',
    title: 'Candidaturas sem retorno',
    description: 'Candidaturas enviadas há uma semana ou mais sem resposta nem contato registrado.',
    href: '/carreira',
    evaluate: ({ applications = [], today }) =>
      applications
        .filter((application) => isFollowUpDue(application, today))
        .map((application) => ({
          key: `candidatura-sem-retorno:${application.id}`,
          title: `${application.company}: ${application.role}`,
          detail: `Sem retorno há ${daysWithoutContact(application, today) ?? 0} dias`,
          href: '/carreira',
        })),
  },
  {
    id: 'documento-vencendo',
    title: 'Documentos vencidos ou perto do vencimento',
    description: 'Documentos vencidos, ou que vencem dentro do prazo de lembrete escolhido.',
    href: '/documentos',
    evaluate: ({ documents = [], today }) =>
      documents
        .filter((document) => document.state === 'active')
        .flatMap((document) => {
          const detail = dueDetail(document, today)
          if (!detail) return []
          const key = `documento-vencendo:${document.id}`
          return [{ key, title: document.title, detail, href: '/documentos' }]
        }),
  },
  {
    id: 'garantia-vencendo',
    title: 'Garantias perto do vencimento',
    description: 'Itens de coleção cuja garantia vence dentro do prazo de aviso escolhido.',
    href: '/colecoes',
    // Só antes de vencer: depois disso não há o que fazer, e o aviso ficaria para sempre.
    evaluate: ({ warrantyItems = [], today }) =>
      warrantyItems.flatMap((item) => {
        const { warranty } = item
        if (item.state !== 'active' || !warranty || warranty.expiryDate < today) return []
        const detail = dueDetail(warranty, today)
        if (!detail) return []
        const { path, query } = itemLink(item)
        const key = `garantia-vencendo:${item.id}`
        return [{ key, title: item.title, detail, href: `${path}?${new URLSearchParams(query)}` }]
      }),
  },
  {
    id: 'despesa-recorrente',
    title: 'Despesas recorrentes perto do vencimento',
    description:
      'Contas e assinaturas vencidas ou dentro do prazo de aviso escolhido. O app não paga nada.',
    href: '/financas',
    // Sem valores, como nos orçamentos.
    evaluate: ({ recurring = [], today }) =>
      recurring
        .filter(({ status }) => status === 'active')
        .flatMap(({ id, description, nextDue, reminderDays }) => {
          const detail = dueDetail({ expiryDate: nextDue, reminderDays }, today)
          if (!detail) return []
          const key = `despesa-recorrente:${id}`
          return [{ key, title: description, detail, href: '/financas' }]
        }),
  },
  {
    id: 'orcamento-limite',
    title: 'Orçamento no limite',
    description:
      'Categorias das suas finanças que chegaram a 80% do limite do mês ou passaram dele.',
    href: '/financas',
    // Só a porcentagem: a central pode estar aberta num espaço compartilhado, e valores não aparecem.
    evaluate: ({ budgets = [] }) =>
      budgets
        .filter(({ state }) => state !== 'ok')
        .map(({ budget, percent, state }) => ({
          key: `orcamento-limite:${budget.id}`,
          title: budget.category,
          detail: `${state === 'over' ? 'Passou do limite do mês' : 'Perto do limite do mês'} (${percent}%)`,
          href: '/financas',
        })),
  },
  {
    id: 'projeto-inativo',
    title: 'Projeto inativo',
    description: `Projeto em andamento sem tarefa alterada há ${PROJECT_DAYS} dias.`,
    href: '/projetos',
    evaluate: ({ projects, tasks, now }) =>
      projects
        .filter((project) => project.state === 'active' && project.status === 'active')
        .filter((project) => {
          const linked = tasks.filter(
            (task) => task.state === 'active' && task.projectId === project.id,
          )
          const latest = [project.updatedAt, ...linked.map((task) => task.updatedAt)]
            .map((iso) => Date.parse(iso))
            .filter((time) => !Number.isNaN(time))
            .reduce((a, b) => Math.max(a, b), 0)
          return latest === 0 || daysSince(new Date(latest).toISOString(), now) >= PROJECT_DAYS
        })
        .map((project) => ({
          key: `projeto-inativo:${project.id}`,
          title: project.title,
          detail: 'Sem tarefa alterada recentemente',
          href: '/projetos',
        })),
  },
]

export interface RuleReport {
  id: string
  title: string
  description: string
  href: string
  enabled: boolean
  items: AlertItem[]
}

/** Resultado de todas as regras. Regras desativadas aparecem, mas não entram na central. */
export function evaluateRules(
  context: AlertContext,
  disabledRuleIds: readonly string[],
  rules: readonly AlertRuleDefinition[] = ALERT_RULES,
): RuleReport[] {
  return rules.map((rule) => ({
    id: rule.id,
    title: rule.title,
    description: rule.description,
    href: rule.href,
    enabled: !disabledRuleIds.includes(rule.id),
    items: rule.evaluate(context),
  }))
}
