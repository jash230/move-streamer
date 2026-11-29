import { expect, test } from 'vitest'
import { newCode } from './sync-code.js'

test('sync codes are 8 unambiguous characters', () => {
  for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
})
