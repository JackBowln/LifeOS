import { expect, it } from 'vitest'
import { functionMessage } from './function-error'

it('tira só o código HTTP que o SDK põe no fim', () => {
  expect(functionMessage(new Error('Tente mais tarde. [429]'))).toBe('Tente mais tarde.')
  expect(functionMessage(new Error('Sala [101] ocupada.'))).toBe('Sala [101] ocupada.')
})

it('sem resposta do servidor, não mostra o texto interno do SDK', () => {
  for (const text of ['internal [0]', 'internal'])
    expect(functionMessage(new Error(text))).toMatch(/^Não houve resposta do servidor/)
})
