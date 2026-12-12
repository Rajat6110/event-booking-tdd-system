import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, filterProblem, hasFilters, toSearchParams } from './filters'

const f = (overrides) => ({ ...EMPTY_FILTERS, ...overrides })

describe('search filters', () => {
  it('knows when any filter is set', () => {
    expect(hasFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasFilters(f({ category: 'sports' }))).toBe(true)
  })

  it.each([
    [f({ date_from: '2027-02-01', date_to: '2027-01-01' }), 'The “from” date must be on or before the “to” date.'],
    [f({ min_price: '-5' }), 'Prices must be zero or more.'],
    [f({ max_price: 'abc' }), 'Prices must be zero or more.'],
    [f({ min_price: '500', max_price: '100' }), 'The minimum price must not be above the maximum.'],
  ])('catches a range the backend would reject', (filters, message) => {
    expect(filterProblem(filters)).toBe(message)
  })

  it('accepts sensible ranges', () => {
    expect(filterProblem(f({ date_from: '2027-01-01', date_to: '2027-01-01', min_price: '0', max_price: '0' }))).toBeNull()
  })

  it('builds query parameters with trimmed text and whole local days', () => {
    const params = toSearchParams(f({ name: '  ragas ', venue: ' Mumbai', date_from: '2027-01-10', date_to: '2027-01-12' }))

    expect(params.name).toBe('ragas')
    expect(params.venue).toBe('Mumbai')
    expect(params.date_from).toMatch(/^2027-01-10T00:00:00[+-]\d{2}:\d{2}$/)
    expect(params.date_to).toMatch(/^2027-01-12T23:59:59[+-]\d{2}:\d{2}$/)
  })
})
