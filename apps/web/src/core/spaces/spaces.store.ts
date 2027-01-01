import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  onSnapshot,
  type DocumentSnapshot,
} from 'firebase/firestore'
import {
  MemberSchema,
  MembershipSchema,
  WorkspaceSchema,
  type Member,
  type Membership,
  type WorkspaceRole,
  type WorkspaceType,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'
import { deviceCopyOwner } from '@/core/offline/device-copy'

/** Espaço ativo escolhido pelo usuário neste dispositivo (visível na sidebar). */
export const ACTIVE_SPACE_KEY = 'lifeos.activeSpace.v1'

export interface SpaceSummary {
  id: string
  name: string
  type: WorkspaceType
  role: WorkspaceRole
  /** Desde quando o dono deixa o assistente de IA ler este espaço (ADR-150). */
  assistantAt: string | null
}

function readActiveId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_SPACE_KEY)
  } catch {
    return null
  }
}

function writeActiveId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_SPACE_KEY, id)
  } catch {
    // Sem armazenamento: a escolha vale só nesta sessão.
  }
}

/**
 * Espaços do usuário autenticado. A lista vem de users/{uid}/memberships (índice mantido pelo servidor),
 * em tempo real. Nomes vêm de workspaces/{id}, que só membros conseguem ler.
 */
export const useSpacesStore = defineStore('spaces', () => {
  const memberships = ref<Membership[]>([])
  const names = ref<Record<string, Pick<SpaceSummary, 'name' | 'type' | 'assistantAt'>>>({})
  const activeId = ref<string | null>(readActiveId())
  const error = ref<string | null>(null)
  let unsubscribe: (() => void) | undefined

  const spaces = computed<SpaceSummary[]>(() =>
    memberships.value
      .map((m) => {
        const info = names.value[m.workspaceId]
        return {
          id: m.workspaceId,
          name: info?.name ?? 'Espaço',
          type: info?.type ?? 'shared',
          role: m.role,
          assistantAt: info?.assistantAt ?? null,
        }
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'personal' ? -1 : 1
        return a.name.localeCompare(b.name, 'pt-BR')
      }),
  )

  /** Espaço ativo: o escolhido, se ainda existir; senão o pessoal; senão o primeiro. */
  const activeSpace = computed<SpaceSummary | null>(
    () =>
      spaces.value.find((s) => s.id === activeId.value) ??
      spaces.value.find((s) => s.type === 'personal') ??
      spaces.value[0] ??
      null,
  )

  function setActive(id: string): void {
    activeId.value = id
    writeActiveId(id)
  }

  /** Depois de o servidor gravar: os dados do espaço só são lidos ao abrir o app. */
  function setAssistantAt(id: string, assistantAt: string | null): void {
    const info = names.value[id]
    if (info) names.value = { ...names.value, [id]: { ...info, assistantAt } }
  }

  async function loadNames(list: Membership[]): Promise<void> {
    const { db } = getFirebase()
    const missing = list.filter((m) => !names.value[m.workspaceId])
    await Promise.all(
      missing.map(async (m) => {
        const show = (snap: DocumentSnapshot) => {
          const parsed = snap.exists() ? WorkspaceSchema.safeParse(snap.data()) : null
          if (parsed?.success) {
            names.value = {
              ...names.value,
              [m.workspaceId]: {
                name: parsed.data.name,
                type: parsed.data.type,
                assistantAt: parsed.data.assistantAt ?? null,
              },
            }
          }
        }
        const ref = doc(db, 'workspaces', m.workspaceId)
        // Com a cópia no aparelho, o nome guardado aparece já: sem ele, o espaço pessoal não é reconhecido.
        if (deviceCopyOwner()) await getDocFromCache(ref).then(show, () => undefined)
        try {
          show(await getDoc(ref))
        } catch {
          error.value = 'Não foi possível carregar o nome de alguns espaços.'
        }
      }),
    )
  }

  /** Começa a escutar os vínculos do usuário. Deve ser encerrado com stop() no logout. */
  function start(uid: string): void {
    stop()
    const { db } = getFirebase()
    unsubscribe = onSnapshot(
      collection(db, 'users', uid, 'memberships'),
      (snap) => {
        const parsed = snap.docs
          .map((d) => MembershipSchema.safeParse(d.data()))
          .filter((r): r is { success: true; data: Membership } => r.success)
          .map((r) => r.data)
        memberships.value = parsed
        error.value = null
        void loadNames(parsed)
      },
      () => {
        error.value = 'Não foi possível atualizar seus espaços agora.'
      },
    )
  }

  function stop(): void {
    unsubscribe?.()
    unsubscribe = undefined
    memberships.value = []
    names.value = {}
    error.value = null
  }

  /** Membros de um espaço. Só retorna dados se o usuário for membro (regras do Firestore). */
  async function loadMembers(workspaceId: string): Promise<Member[]> {
    const { db } = getFirebase()
    const snap = await getDocs(collection(db, 'workspaces', workspaceId, 'members'))
    return snap.docs
      .map((d) => MemberSchema.safeParse(d.data()))
      .filter((r): r is { success: true; data: Member } => r.success)
      .map((r) => r.data)
  }

  return { spaces, activeSpace, error, setActive, setAssistantAt, start, stop, loadMembers }
})
