/**
 * O que esta versão oferece (docs/INTEGRATIONS.md). Não diz se a pessoa conectou uma conta: isso vem
 * do status de cada conexão. Sem credencial ou implementação, fica "aguardando configuração".
 */

import { env } from '@/core/config/env'

export type IntegrationState = 'disponivel' | 'aguardando-configuracao'

export interface IntegrationEntry {
  id: string
  label: string
  /** Fase do roteiro em que a integração entra (docs/ROADMAP.md). */
  phase: number
  state: IntegrationState
  /** O que falta para ligar. Vazio só quando o estado é "disponivel". */
  requirement: string
}

const MAPS_REQUIREMENT =
  'Chave do openrouteservice guardada no servidor. Os passos estão em docs/INTEGRATIONS.md.'

export const INTEGRATIONS: readonly IntegrationEntry[] = [
  {
    id: 'ics',
    label: 'Arquivo ICS (exportar e importar)',
    phase: 3,
    state: 'disponivel',
    requirement: '',
  },
  {
    id: 'open-library',
    label: 'Catálogo de livros (Open Library)',
    phase: 4,
    state: 'disponivel',
    requirement: '',
  },
  {
    id: 'lrclib',
    label: 'Letras de música (LRCLIB)',
    phase: 5,
    state: 'disponivel',
    requirement: '',
  },
  {
    id: 'discogs',
    label: 'Catálogo de discos (Discogs)',
    phase: 4,
    state: 'disponivel',
    requirement: '',
  },
  {
    id: 'spotify',
    label: 'Reprodução e faixas recentes (Spotify)',
    phase: 5,
    state: 'disponivel',
    requirement: '',
  },
  {
    id: 'listenbrainz',
    label: 'Histórico de escuta (ListenBrainz)',
    phase: 5,
    state: 'disponivel',
    requirement: '',
  },
  {
    id: 'google-calendar',
    label: 'Eventos no Calendário (Google Calendar)',
    phase: 3,
    state: env.googleCalendar ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.googleCalendar
      ? ''
      : 'Cliente OAuth criado no console do Google e guardado no servidor. Os passos estão em docs/INTEGRATIONS.md.',
  },
  {
    id: 'icloud',
    label: 'Eventos no Calendário (iCloud)',
    phase: 3,
    state: env.icloudCalendar ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.icloudCalendar
      ? ''
      : 'Chave de cifra criada e guardada no servidor. Os passos estão em docs/INTEGRATIONS.md. Enquanto isso, use o arquivo ICS.',
  },
  {
    id: 'github',
    label: 'Issues e PRs (GitHub)',
    phase: 7,
    state: env.github ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.github
      ? ''
      : 'OAuth App criado no GitHub e guardado no servidor. Os passos estão em docs/INTEGRATIONS.md.',
  },
  {
    id: 'gmail',
    label: 'Leitura de e-mails e rascunhos (Gmail)',
    phase: 7,
    state: env.gmail ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.gmail
      ? ''
      : 'Cliente OAuth criado no console do Google e guardado no servidor. Os passos estão em docs/INTEGRATIONS.md.',
  },
  {
    id: 'mapas',
    label: 'Mapas e locais',
    phase: 3,
    state: env.maps ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.maps ? '' : MAPS_REQUIREMENT,
  },
  {
    id: 'eta',
    label: 'Rotas e tempo de deslocamento',
    phase: 3,
    state: env.maps ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.maps ? '' : MAPS_REQUIREMENT,
  },
  {
    id: 'email',
    label: 'Convites e resumo diário por e-mail',
    phase: 3,
    state: env.email ? 'disponivel' : 'aguardando-configuracao',
    requirement: env.email
      ? ''
      : 'Domínio verificado no Resend. Os passos estão em docs/INTEGRATIONS.md.',
  },
  {
    id: 'push',
    label: 'Notificações push (FCM)',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement:
      'Ainda não implementado. No iPhone e iPad, o app precisa estar instalado na tela inicial.',
  },
]
