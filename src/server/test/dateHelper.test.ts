import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDateIso, localTimeIso, weekStartIso, monthStartIso, yearStartIso } from '../src/utils/dateHelper.ts'

test('local date uses the local calendar day, not UTC', () => {
  assert.equal(localDateIso(new Date(2026, 11, 1, 0, 30)), '2026-12-01')   // 00:30 local
  assert.equal(localDateIso(new Date(2026, 11, 1, 23, 59)), '2026-12-01')
  assert.equal(localTimeIso(new Date(2026, 11, 1, 9, 5)), '09:05')
})

test('week starts on Monday, including on Monday and Sunday', () => {
  assert.equal(weekStartIso(new Date(2026, 10, 30)), '2026-11-30')  // Monday -> itself
  assert.equal(weekStartIso(new Date(2026, 11, 2)), '2026-11-30')   // Wednesday
  assert.equal(weekStartIso(new Date(2026, 11, 6)), '2026-11-30')   // Sunday
  assert.equal(weekStartIso(new Date(2026, 11, 7)), '2026-12-07')   // next Monday
})

test('month and year starts', () => {
  assert.equal(monthStartIso(new Date(2026, 11, 15)), '2026-12-01')
  assert.equal(yearStartIso(new Date(2026, 11, 15)), '2026-01-01')
})
