// The booking rules the backend enforces, mirrored so the UI can disable
// actions before the user tries them. The backend still has the final say.

export function hasStarted(event, now = new Date()) {
  return new Date(event.starts_at) <= now
}

// Why this event cannot be booked right now, or null if it can.
export function bookingBlockReason(event, now = new Date()) {
  if (hasStarted(event, now)) return 'Event has started'
  if (event.seats_available <= 0) return 'Sold out'
  return null
}

export function canCancel(booking, now = new Date()) {
  return booking.status === 'confirmed' && !hasStarted(booking.event, now)
}

// Checks the text in the tickets box. Returns an error message, or null if valid.
export function validateTickets(value, seatsLeft) {
  const text = String(value).trim()
  if (text === '') return 'Enter how many tickets you want'
  if (!/^-?\d+$/.test(text)) return 'Tickets must be a whole number'
  const tickets = Number(text)
  if (tickets < 1) return 'Choose at least 1 ticket'
  if (tickets > seatsLeft) return `Only ${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left`
  return null
}
