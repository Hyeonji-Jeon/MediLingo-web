/**
 * @param {string} quantity
 * @param {string} capacity
 * @param {string} price
 * @param {'slash' | 'space'} separator
 */
export function formatCardSpecs(quantity, capacity, price, separator) {
  const specs = [quantity.trim(), capacity.trim()].filter(Boolean).join(' ')
  return [specs, price.trim()].filter(Boolean).join(separator === 'slash' ? ' / ' : ' ')
}
