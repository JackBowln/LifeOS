import type { Component } from 'vue'
import {
  CalendarOff,
  CircleAlert,
  FolderKanban,
  GitPullRequest,
  Inbox,
  Music,
  Repeat,
  Settings2,
  Sun,
  TriangleAlert,
  Wallet,
} from 'lucide-vue-next'
import { env } from '@/core/config/env'
import type { TodayWidgetId } from '@/core/today/today-layout'
import type { ModuleHue } from '@/shared/ui/ModuleIcon.vue'

export interface TodayCardInfo {
  icon: Component
  hue: ModuleHue
  /** O que o cartão mostra, para a lista de Adicionar cartões. */
  description: string
  link: { to: string; label: string }
  /** Cartão de um número só: ele inteiro abre a tela. */
  figure?: boolean
}

export const TODAY_CARDS: Record<TodayWidgetId, TodayCardInfo> = {
  urgentes: {
    icon: CircleAlert,
    hue: 'rose',
    description: 'Faixa com até 5 tarefas atrasadas ou de hoje, com concluir em um toque.',
    link: { to: '/tarefas', label: 'Abrir Tarefas' },
  },
  atrasadas: {
    icon: TriangleAlert,
    hue: 'rose',
    description: 'Quantas tarefas passaram do prazo.',
    link: { to: '/tarefas', label: 'Ver tarefas' },
    figure: true,
  },
  hoje: {
    icon: Sun,
    hue: 'amber',
    description: 'Quantas tarefas vencem hoje.',
    link: { to: '/tarefas', label: 'Ver tarefas' },
    figure: true,
  },
  caixa: {
    icon: Inbox,
    hue: 'sky',
    description: 'Quantas capturas esperam por você.',
    link: { to: '/caixa-de-entrada', label: 'Processar' },
    figure: true,
  },
  projetos: {
    icon: FolderKanban,
    hue: 'indigo',
    description: 'Quantos projetos estão em andamento.',
    link: { to: '/projetos', label: 'Ver projetos' },
    figure: true,
  },
  musica: {
    icon: Music,
    hue: 'rose',
    description: 'O que está tocando no Spotify.',
    link: { to: '/musica', label: 'Abrir Música' },
  },
  habitos: {
    icon: Repeat,
    hue: 'violet',
    description: 'Os hábitos do dia, para marcar aqui mesmo.',
    link: { to: '/habitos', label: 'Abrir Hábitos' },
  },
  despesas: {
    icon: Wallet,
    hue: 'teal',
    description: 'O total gasto no mês e as maiores categorias.',
    link: { to: '/financas', label: 'Abrir Finanças' },
  },
  folgas: {
    icon: CalendarOff,
    hue: 'teal',
    description: 'Quem do espaço ativo está de folga hoje.',
    link: { to: '/folgas', label: 'Abrir Folgas' },
  },
  preferencias: {
    icon: Settings2,
    hue: 'sky',
    description: 'Fuso horário, moeda, início da semana e tema.',
    link: { to: '/configuracoes?grupo=regiao', label: 'Alterar' },
  },
  github: {
    icon: GitPullRequest,
    hue: 'indigo',
    description: 'Issues e PRs abertos que mudaram por último.',
    link: { to: '/github', label: 'Abrir GitHub' },
  },
}

/** Cartão de serviço ainda não configurado não aparece nem para adicionar. */
export const isCardAvailable = (id: TodayWidgetId) => id !== 'github' || env.github
