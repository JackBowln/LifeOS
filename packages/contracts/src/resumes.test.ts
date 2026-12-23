import { expect, it } from 'vitest'
import { ResumeDraftSchema } from './resumes'

it('currículo exige nome e só aceita link http(s)', () => {
  expect(ResumeDraftSchema.parse({ title: ' Frontend ' })).toEqual({
    title: 'Frontend',
    url: '',
    notes: '',
  })
  expect(ResumeDraftSchema.safeParse({ title: ' ' }).success).toBe(false)
  expect(ResumeDraftSchema.safeParse({ title: 'A', url: 'javascript:alert(1)' }).success).toBe(
    false,
  )
})
