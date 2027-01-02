import { getApps, initializeApp } from 'firebase-admin/app'

if (getApps().length === 0) {
  initializeApp()
}

export {
  acceptInvite,
  changeMemberRole,
  createInvite,
  createSharedSpace,
  deleteSpace,
  ensurePersonalSpace,
  leaveSpace,
  linkOwnCasaPerson,
  listSpaceAudit,
  listSpaceInvites,
  removeMember,
  revokeInvite,
  revokeMySessions,
  transferSpace,
  unlinkCasaPerson,
} from './endpoints/callables'
export { deleteMyAccount, exportMyData } from './endpoints/account'
export { attachmentStorageUsage, cleanupOrphanAttachments } from './endpoints/attachments'
export { readReceipt } from './endpoints/receipts'
export {
  chooseCasaMenuEmail,
  deleteCasaPurchase,
  manageCasaMenuGuests,
  saveCasaPurchase,
  saveCasaSettlement,
  sendCasaMenu,
} from './endpoints/casa'
export {
  createCasaListLink,
  getCasaListLink,
  markSharedItem,
  readSharedList,
  revokeCasaListLink,
} from './endpoints/casa-link'
export { sendDailyDigests, sendInviteEmail } from './endpoints/emails'
export { cspReport } from './endpoints/csp-report'
export { songChords } from './endpoints/song-chords'
export {
  askAssistant,
  assistantConversation,
  assistantOverview,
  authorizeAssistantSpace,
  deleteAssistantConversation,
  resolveAssistantCapture,
  saveAssistantSettings,
  searchByMeaning,
} from './endpoints/assistant'
export { createMcpAccess, listMcpAccess, mcp, revokeMcpAccess } from './endpoints/mcp'
export {
  completeGitHubAuth,
  completeGmailAuth,
  completeGoogleCalendarAuth,
  completeIntegrationAuth,
  connectListenBrainz,
  createGmailDraft,
  discogsSearch,
  disconnectGitHub,
  disconnectGmail,
  disconnectIntegration,
  githubOverview,
  githubRepositories,
  gmailMessage,
  gmailMessages,
  listenBrainzRecent,
  saveGitHubRepositories,
  searchPlaces,
  spotifyControl,
  spotifyPlayback,
  spotifyRecent,
  startGitHubAuth,
  startGmailAuth,
  startGoogleCalendarAuth,
  startIntegrationAuth,
  syncGoogleCalendar,
  connectICloud,
  syncICloudCalendar,
  travelTime,
} from './endpoints/integrations'
