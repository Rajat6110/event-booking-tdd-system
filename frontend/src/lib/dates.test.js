import { describe, expect, it } from 'vitest'
import { endOfLocalDay, startOfLocalDay } from './dates'

describe('search date bounds', () => {
  it('sends the start of the chosen local day with a time zone offset', () => {
    const value = startOfLocalDay('2027-01-10')

    expect(value).toMatch(/^2027-01-10T00:00:00[+-]\d{2}:\d{2}$/)
    expect(new Date(value).getTime()).toBe(new Date(2027, 0, 10, 0, 0, 0).getTime())
  })

  it('sends the last second of the chosen local day', () => {
    const value = endOfLocalDay('2027-01-10')

    expect(value).toMatch(/^2027-01-10T23:59:59[+-]\d{2}:\d{2}$/)
    expect(new Date(value).getTime()).toBe(new Date(2027, 0, 10, 23, 59, 59).getTime())
  })
})
