import { getApps, initializeApp } from 'firebase-admin/app'

if (getApps().length === 0) {
  initializeApp()
}

export {
  acceptInvite,
  changeMemberRole,
  createInvite,
  createSharedSpace,
  ensurePersonalSpace,
  leaveSpace,
  removeMember,
  revokeInvite,
  revokeMySessions,
} from './endpoints/callables'
export { attachmentStorageUsage, cleanupOrphanAttachments } from './endpoints/attachments'
export { readReceipt } from './endpoints/receipts'
export { saveCasaPurchase, saveCasaSettlement } from './endpoints/casa'
export {
  completeIntegrationAuth,
  connectListenBrainz,
  disconnectIntegration,
  listenBrainzRecent,
  spotifyControl,
  spotifyPlayback,
  spotifyRecent,
  startIntegrationAuth,
} from './endpoints/integrations'
