import { describe, expect, it } from 'vitest'
import { bookingBlockReason, canCancel, validateTickets } from './eventStatus'

const now = new Date('2027-01-10T12:00:00Z')
const event = (overrides = {}) => ({
  id: 1,
  starts_at: '2027-01-20T14:00:00Z',
  seats_available: 10,
  ...overrides,
})

describe('bookingBlockReason', () => {
  it('is null for an upcoming event with seats', () => {
    expect(bookingBlockReason(event(), now)).toBeNull()
  })

  it('blocks a sold-out event', () => {
    expect(bookingBlockReason(event({ seats_available: 0 }), now)).toBe('Sold out')
  })

  it('blocks an event that has started, including at the exact start time', () => {
    expect(bookingBlockReason(event({ starts_at: '2027-01-10T11:00:00Z' }), now)).toBe('Event has started')
    expect(bookingBlockReason(event({ starts_at: '2027-01-10T12:00:00Z' }), now)).toBe('Event has started')
  })
})

describe('canCancel', () => {
  const booking = (overrides = {}) => ({ status: 'confirmed', event: event(), ...overrides })

  it('allows a confirmed booking for an upcoming event', () => {
    expect(canCancel(booking(), now)).toBe(true)
  })

  it('refuses a cancelled booking', () => {
    expect(canCancel(booking({ status: 'cancelled' }), now)).toBe(false)
  })

  it('refuses when the event has started', () => {
    expect(canCancel(booking({ event: event({ starts_at: '2027-01-10T09:00:00Z' }) }), now)).toBe(false)
  })
})

describe('validateTickets', () => {
  it('accepts a whole number from 1 up to the seats left', () => {
    expect(validateTickets('1', 5)).toBeNull()
    expect(validateTickets('5', 5)).toBeNull()
  })

  it.each([
    ['', 'Enter how many tickets you want'],
    ['0', 'Choose at least 1 ticket'],
    ['-2', 'Choose at least 1 ticket'],
    ['2.5', 'Tickets must be a whole number'],
    ['abc', 'Tickets must be a whole number'],
    ['6', 'Only 5 seats left'],
  ])('rejects %j', (value, message) => {
    expect(validateTickets(value, 5)).toBe(message)
  })
})
