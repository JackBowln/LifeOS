import { defineStore } from 'pinia'
import { ref } from 'vue'
import { MindMapDraftSchema, MindMapSchema, searchKeyOf, type MindMap } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrg, subscribeOrg, updateOrg } from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { newRecordId, type Subscription } from '@/core/work/work.repo'
import type { MapContent } from './mindmap.logic'

/** Mapas mentais do espaço (ADR-128), em workspaces/{id}/mindMaps. Quem chama trata os erros. */
export const useMindMapsStore = defineStore('mindmaps', () => {
  const maps = ref<MindMap[]>([])
  const error = ref<string | null>(null)
  /** Verdadeiro quando a primeira lista já chegou. */
  const loaded = ref(false)
  let workspaceId: string | null = null
  let subscription: Subscription | undefined

  function start(id: string): void {
    if (id === workspaceId) return
    stop()
    workspaceId = id
    subscription = subscribeOrg({ workspaceId: id }, 'mindMaps', MindMapSchema, {
      onData(list) {
        maps.value = list
        loaded.value = true
        error.value = null
      },
      onError(message) {
        error.value = message
      },
    })
  }

  function stop(): void {
    subscription?.()
    subscription = undefined
    workspaceId = null
    maps.value = []
    loaded.value = false
    error.value = null
  }

  function currentUid(): string {
    const uid = useAuthStore().user?.uid
    if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
    return uid
  }

  function fieldsOf(content: MapContent): Record<string, unknown> {
    const result = MindMapDraftSchema.safeParse(content)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    const { title, nodes, edges } = result.data
    return { title, nodes, edges, searchKey: searchKeyOf(title, ...nodes.map(({ text }) => text)) }
  }

  /** Cria um mapa e devolve o id dele. */
  async function create(content: MapContent): Promise<string> {
    const by = currentUid()
    if (!workspaceId) throw new ValidationError('Escolha um espaço para continuar.')
    const owner = { workspaceId }
    const id = newRecordId()
    await createOrg(owner, 'mindMaps', id, {
      ...controlFieldsFor(owner, id, by, new Date().toISOString()),
      ...fieldsOf(content),
    })
    return id
  }

  /** Grava o mapa inteiro sobre a versão `version` e devolve a nova. Vale o espaço do próprio mapa. */
  function save(
    map: Pick<MindMap, 'id' | 'workspaceId'>,
    version: number,
    content: MapContent,
  ): Promise<number> {
    const { id, workspaceId: space } = map
    const now = new Date().toISOString()
    const fields = fieldsOf(content)
    return updateOrg({ workspaceId: space }, 'mindMaps', id, version, fields, currentUid(), now)
  }

  async function setState(map: MindMap, state: 'active' | 'deleted'): Promise<void> {
    const now = new Date().toISOString()
    const changes = { state, deletedAt: state === 'deleted' ? now : null }
    const owner = { workspaceId: map.workspaceId }
    await updateOrg(owner, 'mindMaps', map.id, map.version, changes, currentUid(), now)
  }

  return { maps, error, loaded, start, stop, create, save, setState }
})
