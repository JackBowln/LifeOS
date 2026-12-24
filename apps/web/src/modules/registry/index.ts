import type { Component } from 'vue'
import {
  BookOpen,
  Briefcase,
  CalendarDays,
  CalendarOff,
  CheckSquare,
  FileText,
  FolderKanban,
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
  'locations',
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
  group: ModuleGroup
  /** Fase do roteiro em que o módulo é entregue (docs/ROADMAP.md). */
  phase: number
  /** Carregamento preguiçoso da página. Ausente = módulo ainda não implementado. */
  loader?: () => Promise<Component>
  /** Aparece na barra inferior do celular. */
  mobilePrimary?: boolean
}

export const MODULES: readonly ModuleDefinition[] = [
  {
    id: 'today',
    label: 'Hoje',
    description: 'Seu painel do dia.',
    path: '/hoje',
    icon: Sun,
    group: 'principal',
    phase: 0,
    loader: () => import('@/modules/today/TodayPage.vue').then((m) => m.default),
    mobilePrimary: true,
  },
  {
    id: 'inbox',
    label: 'Caixa de entrada',
    description: 'Capture ideias, links e tarefas e processe depois.',
    path: '/caixa-de-entrada',
    icon: Inbox,
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/inbox/InboxPage.vue').then((m) => m.default),
    mobilePrimary: true,
  },
  {
    id: 'projects',
    label: 'Projetos',
    description: 'Objetivos, etapas e modelos.',
    path: '/projetos',
    icon: FolderKanban,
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
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/tasks/TasksPage.vue').then((m) => m.default),
    mobilePrimary: true,
  },
  {
    id: 'calendar',
    label: 'Calendário',
    description: 'Agenda, compromissos e blocos de tempo.',
    path: '/calendario',
    icon: CalendarDays,
    group: 'principal',
    phase: 2,
    loader: () => import('@/modules/calendar/CalendarPage.vue').then((m) => m.default),
    mobilePrimary: true,
  },
  {
    id: 'locations',
    label: 'Locais e mapas',
    description: 'Endereços salvos e tempo de deslocamento.',
    path: '/locais',
    icon: MapPin,
    group: 'principal',
    phase: 3,
  },
  {
    id: 'collections',
    label: 'Coleções',
    description: 'Inventário de LPs, livros, equipamentos e objetos.',
    path: '/colecoes',
    icon: Library,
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
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/schedule/SchedulePage.vue').then((m) => m.default),
  },
  {
    id: 'notes',
    label: 'Notas e diário',
    description: 'Notas em Markdown e diário privado.',
    path: '/notas',
    icon: NotebookPen,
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
    group: 'vida',
    phase: 6,
    loader: () => import('@/modules/casa/CasaPage.vue').then((m) => m.default),
  },
  {
    id: 'mindmaps',
    label: 'Mapas mentais',
    description: 'Ideias conectadas visualmente.',
    path: '/mapas-mentais',
    icon: Network,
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
    group: 'vida',
    phase: 5,
    loader: () => import('@/modules/music/MusicPage.vue').then((m) => m.default),
  },
  {
    id: 'assistant',
    label: 'Assistente de IA',
    description: 'Chat opcional, desativado até haver credencial e orçamento.',
    path: '/assistente',
    icon: Sparkles,
    group: 'sistema',
    phase: 7,
  },
  {
    id: 'automations',
    label: 'Automações',
    description: 'Avisos calculados a partir das suas tarefas e projetos.',
    path: '/automacoes',
    icon: Zap,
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
    group: 'sistema',
    phase: 1,
    loader: () => import('@/modules/spaces/SpacesPage.vue').then((m) => m.default),
  },
  {
    id: 'settings',
    label: 'Configurações',
    description: 'Aparência, região e atalhos.',
    path: '/configuracoes',
    icon: Settings,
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

export const MOBILE_PRIMARY_MODULES = MODULES.filter((m) => m.mobilePrimary)
