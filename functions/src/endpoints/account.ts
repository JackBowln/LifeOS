import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { onCall } from 'firebase-functions/v2/https'
import { DeleteMyAccountInputSchema, ExportMyDataInputSchema } from '@lifeos/contracts'
import { createAccountService, type AccountService } from '../application/account.service'
import { createAccountStore } from '../infrastructure/account-store'
import { createFirestoreStore } from '../infrastructure/firestore-store'
import { parseInput, REGION, requireCaller, run, spaces } from './callables'

let service: AccountService | undefined

/** Serviço criado sob demanda, para que importar o módulo não toque no banco. */
function account(): AccountService {
  const db = getFirestore()
  const bucket = () => getStorage().bucket()
  service ??= createAccountService(
    createAccountStore(db, bucket, getAuth, createFirestoreStore(db, bucket)),
    spaces,
    () => new Date(),
  )
  return service
}

/** O tempo depende do que há na conta. */
const callableOptions = { region: REGION, timeoutSeconds: 300, memory: '512MiB' } as const

/** Uma parte dos dados por chamada: a pessoal, ou a de um espaço (ADR-166). */
export const exportMyData = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(ExportMyDataInputSchema, request.data)
  return run('exportMyData', () => account().export({ uid: caller.uid, ...input }))
})

/** Apaga a conta de quem chama, que precisa ter entrado há pouco. O uid nunca vem do pedido. */
export const deleteMyAccount = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(DeleteMyAccountInputSchema, request.data)
  const signedInAt = new Date(request.auth!.token.auth_time * 1000)
  return run('deleteMyAccount', () =>
    account().delete({ uid: caller.uid, authEmail: caller.email, signedInAt, ...input }),
  )
})
