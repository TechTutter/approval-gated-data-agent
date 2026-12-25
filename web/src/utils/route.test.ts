import { expect, it } from 'vitest'
import { parseHash } from './route'

it('parses chat and audit hashes', () => {
  expect(parseHash('')).toEqual({ view: 'chat', id: '' })
  expect(parseHash('#abc')).toEqual({ view: 'chat', id: 'abc' })
  expect(parseHash('#/audit/abc')).toEqual({ view: 'audit', id: 'abc' })
})
