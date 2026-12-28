import { expect, it, vi } from 'vitest'
import { setDoc } from 'firebase/firestore'
import { DEFAULT_PREFERENCES, parsePreferencesSafely } from '@lifeos/contracts'
import { saveRemotePreferences } from './preferences.remote'

vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn() }))
vi.mock('@/core/firebase/firebase', () => ({ getFirebase: () => ({ db: {} }) }))

it('o cartão do GitHub só vai para a conta quando está à mostra, e a leitura o completa', async () => {
  const sent = () => vi.mocked(setDoc).mock.lastCall![1] as { todayLayout: { id: string }[] }

  await saveRemotePreferences('u1', DEFAULT_PREFERENCES)
  expect(sent().todayLayout).toHaveLength(10)
  expect(parsePreferencesSafely(sent())).toEqual(DEFAULT_PREFERENCES)

  const shown = DEFAULT_PREFERENCES.todayLayout.map((item) => ({ ...item, visible: true }))
  await saveRemotePreferences('u1', { ...DEFAULT_PREFERENCES, todayLayout: shown })
  expect(sent().todayLayout).toHaveLength(11)
})
