import test from 'node:test'
import assert from 'node:assert/strict'
import { formatCardSpecs } from './src/cardDisplay.mjs'

test('joins only the supplied values with spaces', () => {
  const price = '₩29,000'
  assert.equal(formatCardSpecs('1ea', '10mL', price), '1ea 10mL ₩29,000')
  assert.equal(formatCardSpecs('1ea', '', price), '1ea ₩29,000')
  assert.equal(formatCardSpecs(' ', '10mL', price), '10mL ₩29,000')
  assert.equal(formatCardSpecs('', '', price), price)
  assert.equal(formatCardSpecs(' 1ea ', ' 10mL ', ''), '1ea 10mL')
  assert.equal(formatCardSpecs(' ', '', ' '), '')
})
