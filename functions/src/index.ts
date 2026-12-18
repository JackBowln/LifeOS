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
export {
  completeIntegrationAuth,
  connectListenBrainz,
  listenBrainzRecent,
  startIntegrationAuth,
} from './endpoints/integrations'
