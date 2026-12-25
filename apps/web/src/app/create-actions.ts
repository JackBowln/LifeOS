import type { Component } from 'vue'
import {
  Camera,
  CheckSquare,
  Inbox,
  Music,
  NotebookPen,
  ShoppingCart,
  Wallet,
} from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

/** O que o botão + e a busca criam (ADR-133). A tela de destino lê o endereço e foca o campo. */
export interface CreateAction {
  id: string
  /** No menu do +. */
  label: string
  /** Na busca, sem o + por perto. */
  command: string
  keywords: string
  icon: Component
  to: RouteLocationRaw
  /** Grava no espaço ativo: quem é leitor não pode. */
  inSpace: boolean
}

const novo = { novo: '1' }

export const CREATE_ACTIONS: readonly CreateAction[] = [
  {
    id: 'task',
    label: 'Tarefa',
    command: 'Nova tarefa',
    keywords: 'criar adicionar afazer',
    icon: CheckSquare,
    to: { path: '/tarefas', query: novo },
    inSpace: true,
  },
  {
    id: 'note',
    label: 'Nota',
    command: 'Nova nota',
    keywords: 'criar escrever anotar',
    icon: NotebookPen,
    to: { path: '/notas', query: novo },
    inSpace: true,
  },
  {
    id: 'capture',
    label: 'Captura',
    command: 'Nova captura',
    keywords: 'criar capturar ideia link caixa de entrada',
    icon: Inbox,
    to: { path: '/caixa-de-entrada', query: novo },
    inSpace: true,
  },
  {
    id: 'transaction',
    label: 'Lançamento',
    command: 'Novo lançamento',
    keywords: 'criar registrar gasto despesa receita finanças',
    icon: Wallet,
    to: { path: '/financas', query: novo },
    inSpace: false,
  },
  {
    id: 'purchase',
    label: 'Compra',
    command: 'Nova compra',
    keywords: 'criar registrar mercado dividir casa',
    icon: ShoppingCart,
    to: { path: '/casa', query: novo },
    inSpace: true,
  },
  {
    id: 'song',
    label: 'Música',
    command: 'Nova música',
    keywords: 'criar adicionar cifra letra',
    icon: Music,
    to: { path: '/musica', query: novo },
    inSpace: false,
  },
  {
    id: 'photo',
    label: 'Cadastrar por foto',
    command: 'Cadastrar por foto',
    keywords: 'foto câmera imagem arquivo capturar cadastro item coleção',
    icon: Camera,
    to: { path: '/colecoes', query: { foto: '1' } },
    inSpace: true,
  },
]

export function createActionsFor(role: string | undefined): CreateAction[] {
  return CREATE_ACTIONS.filter((action) => !action.inSpace || role !== 'viewer')
}
