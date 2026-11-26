import test from 'node:test'
import assert from 'node:assert/strict'
import { packSheets, validTranslation } from './src/print.mjs'

test('allocates a new sheet and mirrors back positions for long-edge duplex', () => {
  const sheets = packSheets([{ width: 90, height: 130, quantity: 5 }])
  assert.deepEqual(sheets.map(sheet => sheet.length), [4, 1])
  assert.deepEqual(sheets[0].map(({x, y, backX}) => [x, y, backX]),
    [[10,10,110], [104,10,16], [10,144,110], [104,144,16]])
})

test('shelf height includes the tallest card in a mixed row', () => {
  const [sheet] = packSheets([
    { width: 90, height: 100, quantity: 1 },
    { width: 90, height: 20, quantity: 2 },
  ])
  assert.equal(sheet[2].y, 114)
})

test('keeps exact fits and rejects overlarge cards and invalid quantities', () => {
  assert.equal(packSheets([{ width: 190, height: 277, quantity: 2 }]).length, 2)
  for (const values of [[191, 1, 1], [1, 278, 1], [1, 1, 0], [1, 1, 1.5]]) {
    assert.throws(() => packSheets([{ width: values[0], height: values[1], quantity: values[2] }]), RangeError)
  }
})

test('requires a non-empty translation within the character limit', () => {
  assert.equal(validTranslation('약'.repeat(500)), true)
  assert.equal(validTranslation(' '), false)
  assert.equal(validTranslation('x'.repeat(501)), false)
})
