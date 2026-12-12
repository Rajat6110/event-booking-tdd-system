import { describe, expect, it } from 'vitest'
import { BLANK_EVENT, eventPayload, formFromEvent, validateEvent } from './eventForm'

const now = new Date('2027-01-10T12:00:00Z')
const valid = {
  event_code: ' dawn27 ',
  name: ' Carnatic Dawn ',
  venue: 'Music Academy, Chennai',
  category: 'concert',
  starts_at: '2027-02-14T06:30',
  ticket_price: '999.50',
  seats_available: '150',
}

describe('event form', () => {
  it('accepts a complete event', () => {
    expect(validateEvent(valid, now)).toEqual({})
  })

  it('names every missing field', () => {
    expect(Object.keys(validateEvent(BLANK_EVENT, now)).sort()).toEqual(
      ['event_code', 'name', 'seats_available', 'starts_at', 'ticket_price', 'venue'].sort(),
    )
  })

  it.each([
    [{ event_code: 'X'.repeat(21) }, 'event_code', 'Use 20 characters or fewer'],
    [{ starts_at: '2027-01-01T10:00' }, 'starts_at', 'Event must start in the future'],
    [{ ticket_price: '10.999' }, 'ticket_price', 'Enter a price of zero or more, up to 2 decimals'],
    [{ ticket_price: '-1' }, 'ticket_price', 'Enter a price of zero or more, up to 2 decimals'],
    [{ seats_available: '2.5' }, 'seats_available', 'Enter a whole number of seats, zero or more'],
  ])('rejects %j', (change, field, message) => {
    expect(validateEvent({ ...valid, ...change }, now)[field]).toBe(message)
  })

  it('sends trimmed text, an offset date-time and numeric seats', () => {
    const payload = eventPayload(valid)

    expect(payload.event_code).toBe('dawn27')
    expect(payload.name).toBe('Carnatic Dawn')
    expect(payload.starts_at).toMatch(/^2027-02-14T06:30:00[+-]\d{2}:\d{2}$/)
    expect(payload.ticket_price).toBe('999.50')
    expect(payload.seats_available).toBe(150)
  })

  it('fills the form from an event for editing', () => {
    const form = formFromEvent({ ...valid, starts_at: '2027-02-14T01:00:00Z', ticket_price: '999.50', seats_available: 150 })

    expect(form.seats_available).toBe('150')
    expect(form.starts_at).toMatch(/^2027-02-14T\d{2}:\d{2}$/)
  })
})
