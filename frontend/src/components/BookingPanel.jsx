import { useId, useState } from 'react'
import { bookingBlockReason, validateTickets } from '../lib/eventStatus'
import { formatRupees, totalPaise } from '../lib/money'

const ticketWord = (n) => (n === 1 ? 'ticket' : 'tickets')

// Choose a quantity, see the total, book. Every rule is checked here first so
// the Book button is never live for a request the backend would refuse.
export default function BookingPanel({ event, now, onBook }) {
  const [value, setValue] = useState('1')
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState(null)
  // The total rolls up when tickets go up and down when they go down.
  const [direction, setDirection] = useState('roll-up')
  const inputId = useId()
  const messageId = useId()

  const blocked = bookingBlockReason(event, now)
  const seats = event.seats_available
  const error = validateTickets(value, seats)
  const tickets = error ? null : Number(value)
  const current = Number.parseInt(value, 10)

  const change = (next) => {
    setDirection(Number(next) < current ? 'roll-down' : 'roll-up')
    setValue(String(next))
    setServerError(null)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (error || blocked || submitting) return
    setSubmitting(true)
    setServerError(null)
    try {
      await onBook(tickets)
      setValue('1')
    } catch (err) {
      setServerError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="booking-panel" aria-label="Book tickets" noValidate>
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-muted">Price per ticket</p>
        <p className="tabular text-lg font-semibold">{formatRupees(event.ticket_price)}</p>
      </div>

      {blocked ? (
        <button type="submit" disabled className="btn-primary btn-lg mt-6 w-full">
          {blocked}
        </button>
      ) : (
        <>
          <label htmlFor={inputId} className="mt-6 block text-sm font-medium">
            Tickets
          </label>
          <div className="stepper mt-2">
            <button
              type="button"
              aria-label="Remove a ticket"
              disabled={!(current > 1)}
              onClick={() => change(Math.min(current - 1, seats))}
            >
              −
            </button>
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={value}
              aria-invalid={Boolean(error)}
              aria-describedby={messageId}
              onChange={(e) => change(e.target.value)}
            />
            <button
              type="button"
              aria-label="Add a ticket"
              disabled={Number.isInteger(current) && current >= seats}
              onClick={() => change(Number.isInteger(current) && current > 0 ? current + 1 : 1)}
            >
              +
            </button>
          </div>
          <p id={messageId} className="mt-2 min-h-5 text-sm text-velvet" aria-live="polite">
            {error}
          </p>

          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
            <p className="text-sm text-muted">Total</p>
            <p data-testid="booking-total" className="tabular text-2xl font-semibold" aria-live="polite">
              <span key={tickets ?? 'none'} className={`${direction} inline-block`}>
                {tickets ? formatRupees(totalPaise(event.ticket_price, tickets)) : '—'}
              </span>
            </p>
          </div>

          <button type="submit" disabled={Boolean(error) || submitting} className="btn-primary btn-lg mt-5 w-full">
            {submitting ? 'Booking…' : tickets ? `Book ${tickets} ${ticketWord(tickets)}` : 'Book tickets'}
          </button>
          <p className="mt-3 text-center text-xs text-muted">
            {seats} {seats === 1 ? 'seat' : 'seats'} left. You can cancel until the event starts.
          </p>
        </>
      )}

      {serverError && (
        <p role="alert" className="alert-error mt-4">
          {serverError}
        </p>
      )}
    </form>
  )
}
