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
  linkOwnCasaPerson,
  removeMember,
  revokeInvite,
  revokeMySessions,
  unlinkCasaPerson,
} from './endpoints/callables'
export { attachmentStorageUsage, cleanupOrphanAttachments } from './endpoints/attachments'
export { readReceipt } from './endpoints/receipts'
export {
  deleteCasaPurchase,
  saveCasaPurchase,
  saveCasaSettlement,
  sendCasaMenu,
} from './endpoints/casa'
export { sendDailyDigests, sendInviteEmail } from './endpoints/emails'
export {
  completeGitHubAuth,
  completeGoogleCalendarAuth,
  completeIntegrationAuth,
  connectListenBrainz,
  discogsSearch,
  disconnectGitHub,
  disconnectIntegration,
  githubOverview,
  githubRepositories,
  listenBrainzRecent,
  saveGitHubRepositories,
  searchPlaces,
  spotifyControl,
  spotifyPlayback,
  spotifyRecent,
  startGitHubAuth,
  startGoogleCalendarAuth,
  startIntegrationAuth,
  syncGoogleCalendar,
  connectICloud,
  syncICloudCalendar,
  travelTime,
} from './endpoints/integrations'
