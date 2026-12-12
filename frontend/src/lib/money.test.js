import { describe, expect, it } from 'vitest'
import { formatRupees, toPaise, totalPaise } from './money'

describe('toPaise', () => {
  it('turns the API price string into whole paise without floating point', () => {
    expect(toPaise('199.99')).toBe(19999)
    expect(toPaise('0.10')).toBe(10)
    expect(toPaise('1500')).toBe(150000)
  })
})

describe('totalPaise', () => {
  it('multiplies exactly, matching the backend total', () => {
    expect(totalPaise('199.99', 3)).toBe(59997)
  })
})

describe('formatRupees', () => {
  it('uses the rupee sign and Indian digit grouping', () => {
    expect(formatRupees('150000.00')).toBe('₹1,50,000')
  })

  it('drops .00 but keeps real paise', () => {
    expect(formatRupees('1499.00')).toBe('₹1,499')
    expect(formatRupees('199.99')).toBe('₹199.99')
  })

  it('accepts a paise number too', () => {
    expect(formatRupees(59997)).toBe('₹599.97')
  })
})
