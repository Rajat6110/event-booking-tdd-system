import { fromLocalInput, toLocalInput } from './dates'

export const BLANK_EVENT = {
  event_code: '',
  name: '',
  venue: '',
  category: 'concert',
  starts_at: '',
  ticket_price: '',
  seats_available: '',
}

// An event from the API as form values (all strings, local date-time).
export const formFromEvent = (e) => ({
  event_code: e.event_code,
  name: e.name,
  venue: e.venue,
  category: e.category,
  starts_at: toLocalInput(e.starts_at),
  ticket_price: String(e.ticket_price),
  seats_available: String(e.seats_available),
})

// The same rules as the backend's EventCreate schema, checked before sending.
export function validateEvent(f, now = new Date()) {
  const errors = {}
  if (!f.event_code.trim()) errors.event_code = 'Enter an event code'
  else if (f.event_code.trim().length > 20) errors.event_code = 'Use 20 characters or fewer'
  if (!f.name.trim()) errors.name = 'Enter the event name'
  if (!f.venue.trim()) errors.venue = 'Enter the venue'
  if (!f.starts_at) errors.starts_at = 'Choose a start date and time'
  else if (new Date(f.starts_at) <= now) errors.starts_at = 'Event must start in the future'
  if (!/^\d+(\.\d{1,2})?$/.test(f.ticket_price.trim())) errors.ticket_price = 'Enter a price of zero or more, up to 2 decimals'
  if (!/^\d+$/.test(f.seats_available.trim())) errors.seats_available = 'Enter a whole number of seats, zero or more'
  return errors
}

export const eventPayload = (f) => ({
  event_code: f.event_code.trim(),
  name: f.name.trim(),
  venue: f.venue.trim(),
  category: f.category,
  starts_at: fromLocalInput(f.starts_at),
  ticket_price: f.ticket_price.trim(),
  seats_available: Number(f.seats_available),
})
