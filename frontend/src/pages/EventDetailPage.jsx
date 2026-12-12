import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { bookEvent, getEvent } from '../api/events'
import BookingPanel from '../components/BookingPanel'
import { EmptyState, ErrorState } from '../components/States'
import { useAsync } from '../hooks/useAsync'
import { useNow } from '../hooks/useNow'
import { formatLongDate, formatTime } from '../lib/dates'
import { bookingBlockReason } from '../lib/eventStatus'
import { CATEGORY_LABELS, imageForEvent } from '../lib/images'
import { formatRupees } from '../lib/money'

function Confirmation({ booking, onAgain }) {
  return (
    <section aria-labelledby="confirmed" className="print-in booking-panel">
      <p className="status status-confirmed">Confirmed</p>
      <h2 id="confirmed" className="mt-3 font-display text-4xl font-extrabold" tabIndex={-1} ref={(el) => el?.focus()}>
        You’re going.
      </h2>
      <p className="mt-2 text-muted">
        {booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`} for {booking.event.name}.
      </p>
      <div className="perforation my-5" style={{ marginInline: -10 }} aria-hidden="true" />
      <dl className="grid grid-cols-2 gap-y-2 text-sm">
        <dt className="text-muted">Booking number</dt>
        <dd className="tabular text-right font-semibold">#{booking.id}</dd>
        <dt className="text-muted">Total paid</dt>
        <dd className="tabular text-right font-semibold">{formatRupees(booking.total_price)}</dd>
      </dl>
      <div className="mt-6 grid gap-2">
        <Link to="/bookings" className="btn-primary">
          View my bookings
        </Link>
        <button type="button" className="btn-ghost" onClick={onAgain}>
          Book more tickets
        </button>
      </div>
    </section>
  )
}

function Detail({ label, children }) {
  return (
    <div className="border-t border-line py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-medium">{children}</dd>
    </div>
  )
}

export default function EventDetailPage() {
  const { id } = useParams()
  const event = useAsync(() => getEvent(id), id)
  const now = useNow()
  const [booking, setBooking] = useState(null)
  const { setData } = event

  const book = useCallback(
    async (tickets) => {
      try {
        const result = await bookEvent(id, tickets)
        setData(result.event)
        setBooking(result)
      } catch (err) {
        // Seats or start time may have changed since the page loaded: refresh quietly.
        if (err.status === 409) getEvent(id).then(setData, () => {})
        throw err
      }
    },
    [id, setData],
  )

  if (event.status === 'loading' && !event.data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6" role="status" aria-label="Loading event">
        <div className="skeleton aspect-[21/9] w-full" />
        <div className="mt-8 skeleton h-14 w-2/3" />
      </main>
    )
  }
  if (event.status === 'error') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        {event.error.status === 404 ? (
          <EmptyState title="Event not found" action={<Link to="/" className="btn-primary">Browse events</Link>}>
            It may have been removed by the organiser.
          </EmptyState>
        ) : (
          <ErrorState error={event.error} onRetry={event.reload} />
        )}
      </main>
    )
  }

  const e = event.data
  const blocked = bookingBlockReason(e, now)

  return (
    <main className="pb-28 lg:pb-16">
      <div className="mx-auto max-w-7xl px-0 sm:px-6 sm:pt-6">
        <div className="relative aspect-[16/10] overflow-hidden bg-ink sm:aspect-[21/8] sm:rounded-[6px]">
          <img
            src={imageForEvent(e)}
            alt=""
            fetchPriority="high"
            className="h-full w-full object-cover"
            style={{ viewTransitionName: `event-${e.id}` }}
          />
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-8 sm:px-6 lg:grid-cols-[1fr_380px]">
        <div>
          <Link to="/" viewTransition className="text-sm font-medium text-muted hover:text-ink">
            ← All events
          </Link>
          <h1 className="mt-3 font-display text-5xl leading-[0.95] font-black sm:text-6xl">{e.name}</h1>
          <dl className="mt-8 grid sm:grid-cols-2 sm:gap-x-8">
            <Detail label="When">
              {formatLongDate(e.starts_at)}, {formatTime(e.starts_at)}
            </Detail>
            <Detail label="Where">{e.venue}</Detail>
            <Detail label="Category">{CATEGORY_LABELS[e.category] ?? e.category}</Detail>
            <Detail label="Seats left">
              <span className={`tabular ${e.seats_available === 0 ? 'text-velvet' : ''}`}>{e.seats_available}</span>
            </Detail>
            <Detail label="Event code">
              <span className="tabular">{e.event_code}</span>
            </Detail>
            <Detail label="Ticket price">
              <span className="tabular">{formatRupees(e.ticket_price)}</span>
            </Detail>
          </dl>
          <p className="mt-6 max-w-prose text-sm text-muted">
            Tickets are general admission. You can cancel a booking from My bookings any time before the event starts.
          </p>
        </div>

        <aside id="book" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
          {booking ? (
            <Confirmation booking={booking} onAgain={() => setBooking(null)} />
          ) : (
            <BookingPanel event={e} now={now} onBook={book} />
          )}
        </aside>
      </div>

      {!booking && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-4 border-t border-line bg-card/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mr-auto">
            <p className="text-xs text-muted">Per ticket</p>
            <p className="tabular font-semibold">{formatRupees(e.ticket_price)}</p>
          </div>
          {blocked ? (
            <button type="button" disabled className="btn-primary">
              {blocked}
            </button>
          ) : (
            <a href="#book" className="btn-primary">
              Choose tickets
            </a>
          )}
        </div>
      )}
    </main>
  )
}
