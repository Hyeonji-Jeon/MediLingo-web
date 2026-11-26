/**
 * @param {string} quantity
 * @param {string} capacity
 * @param {string} price
 */
export function formatCardSpecs(quantity, capacity, price) {
  return [quantity, capacity, price].map(value => value.trim()).filter(Boolean).join(' ')
}
