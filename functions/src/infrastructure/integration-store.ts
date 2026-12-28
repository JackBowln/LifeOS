import { isDeepStrictEqual } from 'node:util'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import {
  CALENDAR_COLLECTIONS,
  IntegrationStatusSchema,
  type IntegrationStatus,
} from '@lifeos/contracts'
import type { IntegrationStore, PendingAuth } from '../integrations/service'

/**
 * Armazenamento das conexões (ADR-047). O cliente não grava em nenhum destes lugares:
 * - integrationPending/{id}: autorizações em andamento (estado ou token de requisição), com validade.
 * - users/{uid}/integrations/{provider}: só o status público, que o cliente pode ler.
 * - integrationSecrets/{uid}_{provider}: tokens. Só o backend lê ou escreve.
 * - users/{uid}/googleEvents e icloudEvents: eventos copiados, que o cliente pode ler (ADR-142 e 143).
 * - integrationPauses/{provider}: até quando o serviço pediu para não ser chamado (ADR-110).
 */
/**
 * A validade é gravada como data-hora: a política de expiração (TTL) do Firestore só apaga registros
 * com esse tipo de campo. O domínio continua usando texto ISO.
 */
interface StoredPending extends Omit<PendingAuth, 'expiresAt'> {
  /** Registros gravados antes desta versão guardam texto; valem até expirar (10 minutos). */
  expiresAt: Timestamp | string
}

/** Campos de controle gravados junto com os tokens; não são segredos. */
const METADATA_FIELDS = new Set(['uid', 'provider', 'updatedAt'])

/** Gravações por transação, para nenhuma ficar grande demais. */
const EVENTS_PER_WRITE = 400

/** O id do Google só tem letras, números e "_"; codificar garante que nenhum outro quebre o caminho. */
const eventDocId = (id: string) => encodeURIComponent(id)

export function createFirestoreIntegrationStore(db: Firestore): IntegrationStore {
  return {
    async savePending(id: string, pending: PendingAuth): Promise<void> {
      const stored: StoredPending = {
        ...pending,
        expiresAt: Timestamp.fromDate(new Date(pending.expiresAt)),
      }
      await db.collection('integrationPending').doc(id).set(stored)
    },

    async takePending(id, uid, provider): Promise<PendingAuth | null> {
      const ref = db.collection('integrationPending').doc(id)
      return db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref)
        if (!snapshot.exists) return null
        const stored = snapshot.data() as StoredPending
        if (stored.uid !== uid || stored.provider !== provider) return null
        transaction.delete(ref)
        const expiresAt =
          stored.expiresAt instanceof Timestamp
            ? stored.expiresAt.toDate().toISOString()
            : stored.expiresAt
        return { ...stored, expiresAt }
      })
    },

    async getConnection(uid: string, provider: string): Promise<IntegrationStatus | null> {
      const snapshot = await db.doc(`users/${uid}/integrations/${provider}`).get()
      if (!snapshot.exists) return null
      const parsed = IntegrationStatusSchema.safeParse(snapshot.data())
      return parsed.success ? parsed.data : null
    },

    async getSecret(uid: string, provider: string): Promise<Record<string, string> | null> {
      const snapshot = await db.doc(`integrationSecrets/${uid}_${provider}`).get()
      if (!snapshot.exists) return null
      const secret: Record<string, string> = {}
      for (const [key, value] of Object.entries(snapshot.data() ?? {})) {
        if (typeof value === 'string' && !METADATA_FIELDS.has(key)) secret[key] = value
      }
      return secret
    },

    async getPause(provider: string): Promise<string | null> {
      const until: unknown = (await db.doc(`integrationPauses/${provider}`).get()).get('until')
      return typeof until === 'string' ? until : null
    },

    async savePause(provider: string, until: string): Promise<void> {
      const ref = db.doc(`integrationPauses/${provider}`)
      await db.runTransaction(async (transaction) => {
        const current: unknown = (await transaction.get(ref)).get('until')
        // Texto ISO em UTC: a ordem alfabética é a ordem no tempo.
        if (typeof current === 'string' && current >= until) return
        transaction.set(ref, { until })
      })
    },

    async deleteConnection(uid: string, provider: string): Promise<void> {
      const batch = db.batch()
      batch.delete(db.doc(`users/${uid}/integrations/${provider}`))
      batch.delete(db.doc(`integrationSecrets/${uid}_${provider}`))
      await batch.commit()
    },

    async writeEvents(uid, current, change): Promise<void> {
      const statusRef = db.doc(`users/${uid}/integrations/${current.provider}`)
      const events = db.collection(`users/${uid}/${CALENDAR_COLLECTIONS[current.provider]}`)
      const kept = new Set(change.events.map((event) => eventDocId(event.id)))
      const stored = new Map(
        change.replace ? (await events.get()).docs.map((entry) => [entry.id, entry.data()]) : [],
      )
      const gone = change.replace
        ? [...stored.keys()].filter((id) => !kept.has(id))
        : change.removed.map(eventDocId)
      const writes = [
        // Numa leitura completa, quase tudo já está igual: grava só o que mudou.
        ...change.events
          .map((event) => ({ id: eventDocId(event.id), event }))
          .filter(({ id, event }) => !isDeepStrictEqual(stored.get(id), event)),
        ...gone.map((id) => ({ id, event: null })),
      ]
      for (let index = 0; index < writes.length; index += EVENTS_PER_WRITE) {
        await db.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(statusRef)
          if (!snapshot.exists || snapshot.get('connectedAt') !== current.connectedAt) return
          for (const { id, event } of writes.slice(index, index + EVENTS_PER_WRITE)) {
            if (event) transaction.set(events.doc(id), event)
            else transaction.delete(events.doc(id))
          }
        })
      }
    },

    async clearEvents(uid, provider): Promise<void> {
      await db.recursiveDelete(db.collection(`users/${uid}/${CALENDAR_COLLECTIONS[provider]}`))
    },

    async updateConnection(uid, current, patch, secret): Promise<void> {
      const statusRef = db.doc(`users/${uid}/integrations/${current.provider}`)
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(statusRef)
        if (!snapshot.exists || snapshot.get('connectedAt') !== current.connectedAt) return
        // O Firestore recusa atualização sem campos: renovar o token só muda o segredo.
        if (Object.keys(patch).length > 0) transaction.update(statusRef, patch)
        if (secret) {
          transaction.set(db.doc(`integrationSecrets/${uid}_${current.provider}`), secret, {
            merge: true,
          })
        }
      })
    },

    async saveConnection(
      uid: string,
      status: IntegrationStatus,
      secret: Record<string, string>,
    ): Promise<void> {
      const batch = db.batch()
      batch.set(db.doc(`users/${uid}/integrations/${status.provider}`), status)
      batch.set(db.doc(`integrationSecrets/${uid}_${status.provider}`), {
        uid,
        provider: status.provider,
        ...secret,
        updatedAt: status.connectedAt,
      })
      await batch.commit()
    },
  }
}
