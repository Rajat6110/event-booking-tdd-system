// Prices arrive from the API as strings such as "1499.00". Doing arithmetic on
// them as floats gives answers like 199.99 * 3 = 599.9699999, so everything is
// converted to whole paise (1 rupee = 100 paise) first.

export function toPaise(price) {
  const [rupees, fraction = ''] = String(price).trim().split('.')
  return Number(rupees) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2))
}

export function totalPaise(price, tickets) {
  return toPaise(price) * tickets
}

// Indian grouping: the last three digits, then groups of two (1,50,000).
function groupIndian(digits) {
  if (digits.length <= 3) return digits
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `${head},${digits.slice(-3)}`
}

// Accepts an API price string or a number of paise.
export function formatRupees(value) {
  const paise = typeof value === 'number' ? value : toPaise(value)
  const rupees = groupIndian(String(Math.floor(paise / 100)))
  const rest = paise % 100
  return rest === 0 ? `₹${rupees}` : `₹${rupees}.${String(rest).padStart(2, '0')}`
}
