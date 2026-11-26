import test from 'node:test'
import assert from 'node:assert/strict'
import { formatCardSpecs } from './src/cardDisplay.mjs'

test('formats only the supplied values and separates prices as configured', () => {
  const price = '₩29,000'
  assert.equal(formatCardSpecs('1ea', '10mL', price, 'slash'), '1ea 10mL / ₩29,000')
  assert.equal(formatCardSpecs('1ea', '', price, 'space'), '1ea ₩29,000')
  assert.equal(formatCardSpecs(' ', '10mL', price, 'slash'), '10mL / ₩29,000')
  assert.equal(formatCardSpecs('', '', price, 'slash'), price)
  assert.equal(formatCardSpecs(' 1ea ', ' 10mL ', '', 'slash'), '1ea 10mL')
  assert.equal(formatCardSpecs(' ', '', ' ', 'space'), '')
})
