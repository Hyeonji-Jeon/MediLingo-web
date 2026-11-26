export const A4 = { width: 210, height: 297, margin: 10, gap: 4 }

/** @param {number} width @param {number} height */
export function validSize(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) &&
    width > 0 && height > 0 &&
    width <= A4.width - 2 * A4.margin && height <= A4.height - 2 * A4.margin
}

/** @param {number} value */
export function validQuantity(value) {
  return Number.isSafeInteger(value) && value >= 1
}

/**
 * @template {{width: number, height: number, quantity: number}} T
 * @param {T[]} items
 */
export function packSheets(items) {
  /** @type {{item: T, x: number, y: number, backX: number}[][]} */
  const sheets = []
  let x = A4.margin
  let y = A4.margin
  let rowHeight = 0

  for (const item of items) {
    if (!validSize(item.width, item.height) || !validQuantity(item.quantity)) {
      throw new RangeError('Invalid size or quantity')
    }
    for (let copy = 0; copy < item.quantity; copy++) {
      if (x + item.width > A4.width - A4.margin + 1e-8) {
        x = A4.margin
        y += rowHeight + A4.gap
        rowHeight = 0
      }
      if (!sheets.length || y + item.height > A4.height - A4.margin + 1e-8) {
        sheets.push([])
        x = A4.margin
        y = A4.margin
        rowHeight = 0
      }
      sheets.at(-1)?.push({item, x, y, backX: A4.width - x - item.width})
      x += item.width + A4.gap
      rowHeight = Math.max(rowHeight, item.height)
    }
  }
  return sheets
}

/** @param {string} translation */
export function validTranslation(translation) {
  return translation.trim() !== '' && [...translation].length <= 500
}
