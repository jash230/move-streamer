import { expect, test } from 'vitest'
import { orderServers } from './vidrock'

test('orderServers puts the remembered server first and keeps the rest in order', () => {
  const s = [{ name: 'a' }, { name: 'b' }, { name: 'c' }]
  expect(orderServers(s, 'c').map((x) => x.name)).toEqual(['c', 'a', 'b'])
  expect(orderServers(s, 'a')).toBe(s)
  expect(orderServers(s, 'gone')).toBe(s)
  expect(orderServers(s, undefined)).toBe(s)
})
