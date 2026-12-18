/**
 * Estado real das integrações externas nesta versão (docs/INTEGRATIONS.md). Nada aqui se conecta
 * a um serviço: o que não tem credencial ou implementação fica "aguardando configuração".
 */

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
    id: 'discogs',
    label: 'Catálogo de discos (Discogs)',
    phase: 4,
    state: 'aguardando-configuracao',
    requirement:
      'Token pessoal do Discogs, guardado no backend, e atribuição. Ainda não implementado.',
  },
  {
    id: 'listenbrainz',
    label: 'Histórico de escuta (ListenBrainz)',
    phase: 5,
    state: 'aguardando-configuracao',
    requirement:
      'Código pronto; as funções ainda não foram implantadas no projeto real. Não exige chave: só o nome de usuário público.',
  },
  {
    id: 'lastfm',
    label: 'Histórico de escuta (Last.fm)',
    phase: 5,
    state: 'aguardando-configuracao',
    requirement:
      'A API do Last.fm exige assinatura Pro para criar a chave. Fora desta versão; a conexão não aparece até haver plano.',
  },
  {
    id: 'google-calendar',
    label: 'Google Calendar',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement:
      'Cliente OAuth no console do Google, escopos mínimos e consentimento. A sincronização ainda não foi implementada.',
  },
  {
    id: 'icloud',
    label: 'iCloud Calendar (CalDAV)',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement:
      'Senha específica de app fornecida por você e guardada cifrada no backend. Enquanto isso, use o arquivo ICS.',
  },
  {
    id: 'mapas',
    label: 'Mapas e locais',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement: 'Provedor de mapas escolhido por você, com atribuição. Ainda não implementado.',
  },
  {
    id: 'eta',
    label: 'Rotas e tempo de deslocamento',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement:
      'Provedor de roteamento escolhido por você (pode ter custo). Só mostra tempo quando o provedor responder.',
  },
  {
    id: 'email',
    label: 'E-mail transacional',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement: 'Chave de um provedor de e-mail e domínio verificado. Ainda não implementado.',
  },
  {
    id: 'push',
    label: 'Notificações push (FCM)',
    phase: 3,
    state: 'aguardando-configuracao',
    requirement:
      'Chave VAPID e permissão do navegador. No iPhone e iPad, o app precisa estar instalado na tela inicial.',
  },
]
