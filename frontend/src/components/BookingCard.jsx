import { useState } from 'react'
import { dateParts, formatLongDate, formatTime } from '../lib/dates'
import { canCancel, hasStarted } from '../lib/eventStatus'
import { imageForEvent } from '../lib/images'
import { formatRupees } from '../lib/money'

// One booking drawn as a ticket stub. Cancel asks for a second click first.
export default function BookingCard({ booking, now = new Date(), onCancel }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const { event } = booking
  const when = dateParts(event.starts_at)
  const cancelled = booking.status === 'cancelled'
  const started = hasStarted(event, now)

  const cancel = async () => {
    setBusy(true)
    setError(null)
    try {
      await onCancel(booking)
    } catch (err) {
      setError(err.message)
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <article className={`booking-stub ${cancelled ? 'is-cancelled' : ''}`}>
      <img src={imageForEvent(event)} alt="" loading="lazy" decoding="async" className="booking-thumb" />

      <div className="min-w-0 flex-1 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`status ${cancelled ? 'status-cancelled' : 'status-confirmed'}`}>
            {cancelled ? 'Cancelled' : 'Confirmed'}
          </span>
          {started && !cancelled && <span className="status status-muted">Event has started</span>}
        </div>
        <h3 className="mt-2 text-lg leading-snug font-semibold">
          {event.name}
        </h3>
        <p className="text-sm text-muted">
          {formatLongDate(event.starts_at)}, {formatTime(event.starts_at)}
        </p>
        <p className="text-sm text-muted">{event.venue}</p>
        <p className="mt-3 text-xs text-muted">
          Booked on {formatLongDate(booking.booked_at)}
          {booking.cancelled_at && `. Cancelled on ${formatLongDate(booking.cancelled_at)}`}
        </p>
        {error && (
          <p role="alert" className="alert-error mt-3">
            {error}
          </p>
        )}
      </div>

      <div className="booking-stub-tail">
        <p className="stub-date" aria-hidden="true">
          <span className="stub-day">{when.day}</span>
          <span className="stub-month">{when.month}</span>
        </p>
        <div className="text-right sm:text-left">
          <p className="text-sm text-muted">{booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`}</p>
          <p className="tabular text-lg font-semibold">{formatRupees(booking.total_price)}</p>
        </div>
        {canCancel(booking, now) &&
          (confirming ? (
            <div className="flex flex-col gap-2">
              <button type="button" className="btn-danger" disabled={busy} onClick={cancel}>
                {busy ? 'Cancelling…' : 'Yes, cancel'}
              </button>
              <button type="button" className="btn-ghost text-sm" disabled={busy} onClick={() => setConfirming(false)}>
                Keep booking
              </button>
            </div>
          ) : (
            <button type="button" className="btn-outline" onClick={() => setConfirming(true)}>
              Cancel booking
            </button>
          ))}
      </div>
    </article>
  )
}
