import { expect, it } from 'vitest'
import { functionMessage } from './function-error'

it('tira só o código HTTP que o SDK põe no fim', () => {
  expect(functionMessage(new Error('Tente mais tarde. [429]'))).toBe('Tente mais tarde.')
  expect(functionMessage(new Error('Sala [101] ocupada.'))).toBe('Sala [101] ocupada.')
})
