import type { Firestore } from 'firebase-admin/firestore'
import { IntegrationStatusSchema, type IntegrationStatus } from '@lifeos/contracts'
import type { IntegrationStore, PendingAuth } from '../integrations/service'

/**
 * Armazenamento das conexões (ADR-047). Três lugares, todos fora do alcance do cliente pelas regras:
 * - integrationPending/{id}: autorizações em andamento (estado ou token de requisição), com validade.
 * - users/{uid}/integrations/{provider}: só o status público, que o cliente pode ler.
 * - integrationSecrets/{uid}_{provider}: tokens. Só o backend lê ou escreve.
 */
export function createFirestoreIntegrationStore(db: Firestore): IntegrationStore {
  return {
    async savePending(id: string, pending: PendingAuth): Promise<void> {
      await db.collection('integrationPending').doc(id).set(pending)
    },

    async takePending(id: string): Promise<PendingAuth | null> {
      const ref = db.collection('integrationPending').doc(id)
      return db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref)
        if (!snapshot.exists) return null
        transaction.delete(ref)
        return snapshot.data() as PendingAuth
      })
    },

    async getConnection(uid: string, provider: string): Promise<IntegrationStatus | null> {
      const snapshot = await db.doc(`users/${uid}/integrations/${provider}`).get()
      if (!snapshot.exists) return null
      const parsed = IntegrationStatusSchema.safeParse(snapshot.data())
      return parsed.success ? parsed.data : null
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
