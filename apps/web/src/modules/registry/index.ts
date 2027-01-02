import type { Component } from 'vue'
import {
  BookOpen,
  Briefcase,
  CalendarDays,
  CalendarOff,
  CheckSquare,
  ClipboardCheck,
  FileText,
  FolderKanban,
  GitPullRequest,
  Mail,
  GraduationCap,
  House,
  Inbox,
  Library,
  MapPin,
  Music,
  Network,
  NotebookPen,
  Plane,
  Repeat,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Users,
  Wallet,
  Zap,
} from 'lucide-vue-next'
import { env } from '@/core/config/env'
import type { ModuleHue } from '@/shared/ui/ModuleIcon.vue'

/**
 * Registro central de módulos. Navegação, rotas, busca (Ctrl/Cmd+K) e o menu "Mais"
 * são derivados daqui. Para adicionar um módulo: crie a pasta em modules/, registre
 * a entrada abaixo e os testes em registry.test.ts validam a consistência.
 */

export const MODULE_IDS = [
  'today',
  'inbox',
  'projects',
  'tasks',
  'calendar',
  'review',
  'locations',
  'github',
  'gmail',
  'collections',
  'studies',
  'career',
  'habits',
  'focus',
  'practice',
  'schedule',
  'notes',
  'documents',
  'travel',
  'finance',
  'casa',
  'mindmaps',
  'music',
  'assistant',
  'automations',
  'spaces',
  'settings',
] as const

export type ModuleId = (typeof MODULE_IDS)[number]

export type ModuleGroup = 'principal' | 'vida' | 'sistema'

export interface ModuleDefinition {
  id: ModuleId
  label: string
  description: string
  path: string
  icon: Component
  /** Cor do fundo do ícone, para reconhecer o módulo no menu. */
  hue: ModuleHue
  group: ModuleGroup
  /** Fase do roteiro em que o módulo é entregue (docs/ROADMAP.md). */
  phase: number
  /** Carregamento preguiçoso da página. Ausente = módulo ainda não implementado. */
  loader?: () => Promise<Component>
  /** Nome na barra do celular, quando o inteiro não cabe em 72 px. */
  shortLabel?: string
}

export const MODULES: readonly ModuleDefinition[] = [
  {
    id: 'today',
    label: 'Hoje',
    description: 'Seu painel do dia.',
    path: '/hoje',
    icon: Sun,
    hue: 'amber',
    group: 'principal',
    phase: 0,
    loader: () => import('@/modules/today/TodayPage.vue').then((m) => m.default),
  },
  {
    id: 'inbox',
    label: 'Caixa de entrada',
    shortLabel: 'Entrada',
    description: 'Capture ideias, links e tarefas e processe depois.',
    path: '/caixa-de-entrada',
    icon: Inbox,
    hue: 'sky',
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/inbox/InboxPage.vue').then((m) => m.default),
  },
  {
    id: 'projects',
    label: 'Projetos',
    description: 'Objetivos, etapas e modelos.',
    path: '/projetos',
    icon: FolderKanban,
    hue: 'indigo',
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/projects/ProjectsPage.vue').then((m) => m.default),
  },
  {
    id: 'tasks',
    label: 'Tarefas',
    description: 'Kanban, listas e prazos.',
    path: '/tarefas',
    icon: CheckSquare,
    hue: 'teal',
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/tasks/TasksPage.vue').then((m) => m.default),
  },
  {
    id: 'calendar',
    label: 'Calendário',
    description: 'Agenda, compromissos e blocos de tempo.',
    path: '/calendario',
    icon: CalendarDays,
    hue: 'rose',
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/calendar/CalendarPage.vue').then((m) => m.default),
  },
  {
    id: 'review',
    label: 'Revisão semanal',
    shortLabel: 'Revisão',
    description: 'Tarefas, hábitos, foco e finanças da semana.',
    path: '/revisao',
    icon: ClipboardCheck,
    hue: 'violet',
    group: 'principal',
    phase: 6,
    loader: () => import('@/modules/review/ReviewPage.vue').then((m) => m.default),
  },
  {
    id: 'locations',
    label: 'Locais e mapas',
    description: 'Endereços salvos e tempo de deslocamento.',
    path: '/locais',
    icon: MapPin,
    hue: 'teal',
    group: 'principal',
    phase: 3,
    // Sem a chave do serviço de mapas não dá para achar nenhum endereço (ADR-144).
    ...(env.maps && {
      loader: () => import('@/modules/locations/LocationsPage.vue').then((m) => m.default),
    }),
  },
  {
    id: 'github',
    label: 'GitHub',
    description: 'Issues e PRs abertos dos seus repositórios.',
    path: '/github',
    icon: GitPullRequest,
    hue: 'indigo',
    group: 'principal',
    phase: 7,
    // Sem o OAuth App configurado, não dá para conectar nenhuma conta (ADR-146).
    ...(env.github && {
      loader: () => import('@/modules/github/GitHubPage.vue').then((m) => m.default),
    }),
  },
  {
    id: 'gmail',
    label: 'E-mails',
    description: 'Mensagens do Gmail e novos rascunhos.',
    path: '/emails',
    icon: Mail,
    hue: 'rose',
    group: 'principal',
    phase: 7,
    // Sem o cliente OAuth configurado, não dá para conectar nenhuma conta (ADR-147).
    ...(env.gmail && {
      loader: () => import('@/modules/gmail/GmailPage.vue').then((m) => m.default),
    }),
  },
  {
    id: 'collections',
    label: 'Coleções',
    description: 'Inventário de LPs, livros, equipamentos e objetos.',
    path: '/colecoes',
    icon: Library,
    hue: 'amber',
    group: 'vida',
    phase: 4,
    loader: () => import('@/modules/collections/CollectionsPage.vue').then((m) => m.default),
  },
  {
    id: 'studies',
    label: 'Estudos',
    description: 'Cursos, faculdade e carta de condução.',
    path: '/estudos',
    icon: GraduationCap,
    hue: 'indigo',
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/studies/StudiesPage.vue').then((m) => m.default),
  },
  {
    id: 'career',
    label: 'Carreira',
    description: 'Candidaturas e follow-ups.',
    path: '/carreira',
    icon: Briefcase,
    hue: 'sky',
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/career/CareerPage.vue').then((m) => m.default),
  },
  {
    id: 'habits',
    label: 'Hábitos',
    description: 'Hábitos, rotinas e revisões.',
    path: '/habitos',
    icon: Repeat,
    hue: 'violet',
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/habits/HabitsPage.vue').then((m) => m.default),
  },
  {
    id: 'practice',
    label: 'Prática',
    description: 'Leitura e violão: sessões e progresso.',
    path: '/pratica',
    icon: BookOpen,
    hue: 'amber',
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/practice/PracticePage.vue').then((m) => m.default),
  },
  {
    id: 'focus',
    label: 'Foco',
    description: 'Pomodoro e sessões de foco.',
    path: '/foco',
    icon: Timer,
    hue: 'rose',
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/focus/FocusPage.vue').then((m) => m.default),
  },
  {
    id: 'schedule',
    label: 'Folgas',
    description: 'Folgas e dias de trabalho das pessoas do espaço.',
    path: '/folgas',
    icon: CalendarOff,
    hue: 'teal',
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/schedule/SchedulePage.vue').then((m) => m.default),
  },
  {
    id: 'notes',
    label: 'Notas e diário',
    shortLabel: 'Notas',
    description: 'Notas em Markdown e diário privado.',
    path: '/notas',
    icon: NotebookPen,
    hue: 'amber',
    group: 'vida',
    phase: 4,
    loader: () => import('@/modules/notes/NotesPage.vue').then((m) => m.default),
  },
  {
    id: 'documents',
    label: 'Documentos',
    description: 'Documentos com vencimento e lembretes.',
    path: '/documentos',
    icon: FileText,
    hue: 'sky',
    group: 'vida',
    phase: 4,
    loader: () => import('@/modules/documents/DocumentsPage.vue').then((m) => m.default),
  },
  {
    id: 'travel',
    label: 'Viagens',
    description: 'Roteiro por dia, locais e orçamento.',
    path: '/viagens',
    icon: Plane,
    hue: 'sky',
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/travel/TravelPage.vue').then((m) => m.default),
  },
  {
    id: 'finance',
    label: 'Finanças',
    description: 'Lançamentos e resumo do mês, em centavos.',
    path: '/financas',
    icon: Wallet,
    hue: 'teal',
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/finance/FinancePage.vue').then((m) => m.default),
  },
  {
    id: 'casa',
    label: 'Casa',
    description: 'Pessoas, lista de compras e divisão de despesas do espaço.',
    path: '/casa',
    icon: House,
    hue: 'indigo',
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/casa/CasaPage.vue').then((m) => m.default),
  },
  {
    id: 'mindmaps',
    label: 'Mapas mentais',
    shortLabel: 'Mapas',
    description: 'Ideias conectadas visualmente.',
    path: '/mapas-mentais',
    icon: Network,
    hue: 'violet',
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/mindmaps/MindMapsPage.vue').then((m) => m.default),
  },
  {
    id: 'music',
    label: 'Música',
    description: 'Cifras, letras e histórico de escuta.',
    path: '/musica',
    icon: Music,
    hue: 'rose',
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/music/MusicPage.vue').then((m) => m.default),
  },
  {
    id: 'assistant',
    label: 'Assistente de IA',
    description: 'Perguntas e busca por significado nos seus registros.',
    path: '/assistente',
    icon: Sparkles,
    hue: 'violet',
    group: 'sistema',
    phase: 7,
    // Sem a API ativa e o orçamento no servidor, toda pergunta falharia (ADR-150).
    ...(env.assistant && {
      loader: () => import('@/modules/assistant/AssistantPage.vue').then((m) => m.default),
    }),
  },
  {
    id: 'automations',
    label: 'Automações',
    description: 'Avisos calculados a partir das suas tarefas e projetos.',
    path: '/automacoes',
    icon: Zap,
    hue: 'amber',
    group: 'sistema',
    phase: 3,
    loader: () => import('@/modules/automations/AutomationsPage.vue').then((m) => m.default),
  },
  {
    id: 'spaces',
    label: 'Espaços',
    description: 'Espaço pessoal e compartilhado, membros e convites.',
    path: '/espacos',
    icon: Users,
    hue: 'indigo',
    group: 'sistema',
    phase: 1,
    loader: () => import('@/modules/spaces/SpacesPage.vue').then((m) => m.default),
  },
  {
    id: 'settings',
    label: 'Configurações',
    shortLabel: 'Ajustes',
    description: 'Aparência, região e atalhos.',
    path: '/configuracoes',
    icon: Settings,
    hue: 'sky',
    group: 'sistema',
    phase: 0,
    loader: () => import('@/modules/settings/SettingsPage.vue').then((m) => m.default),
  },
]

export const MODULE_GROUPS: readonly { id: ModuleGroup; label: string }[] = [
  { id: 'principal', label: 'Principal' },
  { id: 'vida', label: 'Vida pessoal' },
  { id: 'sistema', label: 'Sistema' },
]

export function isAvailable(module: ModuleDefinition): boolean {
  return module.loader !== undefined
}

export function getModule(id: string): ModuleDefinition | undefined {
  return MODULES.find((m) => m.id === id)
}
